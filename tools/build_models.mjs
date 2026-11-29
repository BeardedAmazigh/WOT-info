/**
 * Turns downloaded Sketchfab GLBs into small, game-ready models for the mini game.
 *
 *   cd tools && npm i && node build_models.mjs <folder with <uid>.glb files>
 *
 * For each entry below: optionally keep/drop nodes, centre it on X/Z, rest it on y = 0, scale it so its
 * longest horizontal side matches `size` metres, then compress (WebP textures, meshopt geometry).
 * Writes site/models/<name>.glb and site/models/manifest.json (sizes used for collisions + credits).
 */
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, weld, textureCompress, flatten, join, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

// group: which maps use it; kind: house | ruin | wreck | prop. Licences: all CC BY 4.0 (credited in the manifest).
const MODELS = [
  // Ironvale Valley
  { uid: 'ea82ea891829493aadeea889cd473e89', name: 'brick_house', size: 11, kind: 'house', maps: ['valley'] },
  { uid: '4708a315b2ff42d08c55c6f5d5ca7c21', name: 'farm_house', size: 13, kind: 'house', maps: ['valley'] },
  { uid: '2563eceda94a4ff8b429c82ffda23fae', name: 'wooden_house', size: 11, kind: 'house', maps: ['valley', 'snow'] },
  { uid: '1d0b768a8e2449de990b3f69f94c5db6', name: 'old_barn', size: 15, kind: 'house', maps: ['valley'] },
  { uid: '9fdc8d1f23a249768c377db0dfcaf42c', name: 'ruin_brick', size: 11, kind: 'ruin', maps: ['valley', 'snow'] },
  { uid: '18d1d4af0d654fcda2dc8deb2bd82d67', name: 'ruin_plaster', size: 12, kind: 'ruin', maps: ['valley'] },
  // Sandstorm Basin
  { uid: '2f7b88bbcf1b454cad2c3e9dbc9dd18e', name: 'desert_compound', size: 14, kind: 'house', maps: ['desert'], drop: /^GROUND/ },
  { uid: 'bd4917fa72c84e41aa1e5299871f1b2e', name: 'adobe_a', size: 9, kind: 'house', maps: ['desert'], keep: /^Desert House_001/ },
  { uid: 'bd4917fa72c84e41aa1e5299871f1b2e', name: 'adobe_b', size: 9, kind: 'house', maps: ['desert'], keep: /^Desert House_006/ },
  { uid: 'bd4917fa72c84e41aa1e5299871f1b2e', name: 'concrete_a', size: 9, kind: 'house', maps: ['desert'], keep: /^Concrete House_001/ },
  { uid: 'bd4917fa72c84e41aa1e5299871f1b2e', name: 'concrete_b', size: 9, kind: 'house', maps: ['desert'], keep: /^Concrete House_003/ },
  { uid: 'b3179b5b68264806b85441eec1dd8da4', name: 'desert_block', size: 18, kind: 'house', maps: ['desert'] },
  { uid: 'c50babb583374543b34f9cc2a122c243', name: 'desert_tower_house', size: 10, kind: 'house', maps: ['desert'] },
  { uid: 'fc35efd1d0ea423e816931fc1b2a4600', name: 'adobe_ruin', size: 10, kind: 'ruin', maps: ['desert'] },
  // Frostbite Pass
  { uid: '857c02ab61834df8a8d125ccce6fec2a', name: 'snowy_hut', size: 6.5, kind: 'house', maps: ['snow'] },
  { uid: '44ed4093f2904361898b9cbc3dcc1aa9', name: 'snowy_chalet', size: 11, kind: 'house', maps: ['snow'] },
  { uid: '2ac40506a2d74e60be6e9df6657a6367', name: 'alpine_chalet', size: 13, kind: 'house', maps: ['snow'] },
  { uid: '21bf3df011b147598cdb43fea839cef7', name: 'log_cabin', size: 10, kind: 'house', maps: ['snow'] },
  { uid: 'c90674a377864ac1b8fd141ad1917ee3', name: 'wooden_cabin', size: 8, kind: 'house', maps: ['snow', 'valley'] },
  // Battlefield props
  { uid: '1e9afcb999814bcfa2ea27b22df14059', name: 'wreck_truck', size: 6.5, kind: 'wreck', maps: ['valley', 'desert', 'snow'] },
  { uid: '66ef51a84c9843dda53bf0b4b9020011', name: 'wreck_car', size: 4.7, kind: 'wreck', maps: ['valley', 'desert', 'snow'] },
  { uid: '701066df6b914fd08318524c7ccd96a7', name: 'burned_cars', size: 9, kind: 'wreck', maps: ['valley', 'desert', 'snow'] },
  { uid: 'fbeafdb305114e4eb331d1b69d5fe094', name: 'military_ambulance', size: 5.2, kind: 'wreck', maps: ['valley', 'desert', 'snow'] },
  { uid: 'd6e087f9a2a9416c94918f0503943c17', name: 'hay_bales', size: 3, kind: 'prop', maps: ['valley'] },
  { uid: '3f4205a30a7d4adda50c775fb8cce06c', name: 'log_pile', size: 3.2, kind: 'prop', maps: ['valley', 'snow'] },
];

const src = process.argv[2];
const OUT = path.resolve(import.meta.dirname, '..', 'site', 'models');
const credits = fs.existsSync(path.join(src, 'credits.json')) ? JSON.parse(fs.readFileSync(path.join(src, 'credits.json'), 'utf8')) : {};
fs.mkdirSync(OUT, { recursive: true });
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const manifest = { generated: new Date().toISOString().slice(0, 10), models: {} };

for (const M of MODELS) {
  const file = path.join(src, `${M.uid}.glb`);
  if (!fs.existsSync(file)) { console.warn('missing', M.name, M.uid); continue; }
  const doc = await io.read(file);
  const root = doc.getRoot(), scene = root.listScenes()[0];
  // keep / drop parts by node name
  if (M.keep || M.drop) {
    scene.traverse((n) => {
      if (!n.getMesh()) return;
      const nm = n.getName();
      if ((M.keep && !M.keep.test(nm)) || (M.drop && M.drop.test(nm))) n.setMesh(null);
    });
  }
  await doc.transform(prune(), flatten(), dedup(), weld());
  // normalise: centre on x/z, ground at y = 0, real-world size
  let b = getBounds(scene);
  const w = b.max[0] - b.min[0], d = b.max[2] - b.min[2];
  const k = M.size / Math.max(w, d);
  const wrap = doc.createNode('root').setScale([k, k, k]).setTranslation([-(b.min[0] + w / 2) * k, -b.min[1] * k, -(b.min[2] + d / 2) * k]);
  for (const n of scene.listChildren()) { scene.removeChild(n); wrap.addChild(n); }
  scene.addChild(wrap);
  await doc.transform(
    flatten(), join(), dedup(), prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 78 }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  b = getBounds(scene);
  const dst = path.join(OUT, `${M.name}.glb`);
  await io.write(dst, doc);
  let tris = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
  const size = [0, 1, 2].map((i) => +(b.max[i] - b.min[i]).toFixed(2));
  const c = credits[M.uid] || {};
  manifest.models[M.name] = { kind: M.kind, maps: M.maps, size, tris: Math.round(tris), kb: Math.round(fs.statSync(dst).size / 1024),
    credit: { title: c.name, author: c.user, license: c.license, url: c.url } };
  console.log(M.name.padEnd(20), size.join(' x ').padEnd(22), String(Math.round(tris)).padStart(6), 'tris', String(manifest.models[M.name].kb).padStart(5), 'KB');
}
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
// same data as an ES module, so the game can lay out collisions synchronously while the meshes stream in
fs.writeFileSync(path.join(OUT, 'manifest.js'), `// Generated by tools/build_models.mjs\nexport default ${JSON.stringify(manifest, null, 1)};\n`);
