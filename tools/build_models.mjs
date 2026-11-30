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
import { dedup, prune, weld, textureCompress, flatten, join, meshopt, simplify, metalRough } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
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

  // Vegetation. Trees are fitted by height and fill one of the map's two tree "slots" (slot 0 = conifers / palms,
  // slot 1 = broadleaf / dead / cactus); bushes are fitted by width. Instanced hundreds of times, so all low poly.
  { uid: 'dc3fbd9205cf4027a4455d1f415e0478', name: 'pine_tall', size: 10, fit: 'h', kind: 'tree', slot: 0, maps: ['valley'] },
  { uid: '5ff5a51e74324845a4e4905f182dfb2b', name: 'conifer_a', size: 10, fit: 'h', kind: 'tree', slot: 0, maps: ['valley'], keep: /^Background_Tree_Atlas_Background/ },
  { uid: '5ff5a51e74324845a4e4905f182dfb2b', name: 'conifer_b', size: 11, fit: 'h', kind: 'tree', slot: 0, maps: ['valley'], keep: /^Background_Tree_Atlas\.001_/ },
  { uid: '5ff5a51e74324845a4e4905f182dfb2b', name: 'conifer_c', size: 9, fit: 'h', kind: 'tree', slot: 0, maps: ['valley'], keep: /^Background_Tree_Atlas\.004_/ },
  { uid: '5ff5a51e74324845a4e4905f182dfb2b', name: 'conifer_d', size: 12, fit: 'h', kind: 'tree', slot: 0, maps: ['valley'], keep: /^Background_Tree_Atlas\.005_/ },
  { uid: 'c122f53cdc39492f8d5280aedba42892', name: 'oak', size: 8, fit: 'h', kind: 'tree', slot: 1, maps: ['valley'] },
  { uid: '7afc4ca23dd84adea90dc0ba8506c500', name: 'snow_pine_a', size: 9, fit: 'h', kind: 'tree', slot: 0, maps: ['snow'], keep: /^SnowTree1_/ },
  { uid: '7afc4ca23dd84adea90dc0ba8506c500', name: 'snow_pine_b', size: 11, fit: 'h', kind: 'tree', slot: 0, maps: ['snow'], keep: /^SnowTree2_/ },
  { uid: 'addc2aef9e534a93a8798320fea440ef', name: 'dead_tree_a', simplify: 0.6, size: 8, fit: 'h', kind: 'tree', slot: 1, maps: ['snow'] },
  { uid: '33ccce6111604656a4b5709483670ec3', name: 'dead_tree_b', simplify: 0.4, size: 9, fit: 'h', kind: 'tree', slot: 1, maps: ['snow'] },
  { uid: '55690379305145488e20afb05fc687e6', name: 'palm_a', size: 8, fit: 'h', kind: 'tree', slot: 0, maps: ['desert'], keep: /^(Bark_1|Leaf_1)_/ },
  { uid: '55690379305145488e20afb05fc687e6', name: 'palm_b', size: 9, fit: 'h', kind: 'tree', slot: 0, maps: ['desert'], keep: /^(Bark_3|Leaf_3)_/ },
  { uid: '55690379305145488e20afb05fc687e6', name: 'palm_c', size: 10, fit: 'h', kind: 'tree', slot: 0, maps: ['desert'], keep: /^(Bark_4|Leaf_4)_/ },
  { uid: '588596f1601d48e6ad4cb24b31c3f33c', name: 'cactus_a', size: 3.4, fit: 'h', kind: 'tree', slot: 1, maps: ['desert'], keep: /^cactus_4_/ },
  { uid: '588596f1601d48e6ad4cb24b31c3f33c', name: 'cactus_b', size: 4.2, fit: 'h', kind: 'tree', slot: 1, maps: ['desert'], keep: /^cactus_8_/ },
  { uid: '588596f1601d48e6ad4cb24b31c3f33c', name: 'cactus_c', size: 4, fit: 'h', kind: 'tree', slot: 1, maps: ['desert'], keep: /^cactus_6_/ },
  { uid: '9d9ce79d3ae040619e96d5b22c7de1a6', name: 'bush_leafy', size: 2.6, kind: 'bush', maps: ['valley'] },
  { uid: '0237b39ed63741c1a802d33811fdaaa8', name: 'bush_fern', simplify: 0.5, size: 2.4, kind: 'bush', maps: ['valley'] },
  { uid: 'd3383bb111bc49d6a9d6cfe810e3058b', name: 'bush_box', size: 2.2, kind: 'bush', maps: ['valley'] },
  { uid: '7afc4ca23dd84adea90dc0ba8506c500', name: 'bush_snow', size: 2.8, kind: 'bush', maps: ['snow'], keep: /^BushBare1/ },
  { uid: 'e9fa341c64fe4626b5d5b0052b0c0b64', name: 'tumbleweed', simplify: 0.25, simplifyError: 0.3, size: 1.6, kind: 'bush', maps: ['desert'] },
];

const SRCS = process.argv.slice(2);
const OUT = path.resolve(import.meta.dirname, '..', 'site', 'models');
const credits = {};
for (const d of SRCS) if (fs.existsSync(path.join(d, 'credits.json'))) Object.assign(credits, JSON.parse(fs.readFileSync(path.join(d, 'credits.json'), 'utf8')));
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
const old = fs.existsSync(path.join(OUT, 'manifest.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'manifest.json'), 'utf8')).models : {};
fs.mkdirSync(OUT, { recursive: true });
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const manifest = { generated: new Date().toISOString().slice(0, 10), models: {} };

for (const M of MODELS) {
  if (ONLY && !ONLY.has(M.name)) { if (old[M.name]) manifest.models[M.name] = old[M.name]; continue; }
  const file = SRCS.map((d) => path.join(d, `${M.uid}.glb`)).find((f) => fs.existsSync(f));
  if (!file) { console.warn('missing', M.name, M.uid); if (old[M.name]) manifest.models[M.name] = old[M.name]; continue; }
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
  // convert legacy specular-glossiness materials (no longer supported by three.js) to metal/rough
  await doc.transform(metalRough(), prune(), flatten(), dedup(), weld());
  // normalise: centre on x/z, ground at y = 0, real-world size
  let b = getBounds(scene);
  const w = b.max[0] - b.min[0], d = b.max[2] - b.min[2];
  const k = M.size / (M.fit === 'h' ? b.max[1] - b.min[1] : Math.max(w, d));
  const wrap = doc.createNode('root').setScale([k, k, k]).setTranslation([-(b.min[0] + w / 2) * k, -b.min[1] * k, -(b.min[2] + d / 2) * k]);
  for (const n of scene.listChildren()) { scene.removeChild(n); wrap.addChild(n); }
  scene.addChild(wrap);
  if (M.simplify) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: M.simplify, error: M.simplifyError ?? 0.02 }));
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
  manifest.models[M.name] = { kind: M.kind, maps: M.maps, ...(M.slot !== undefined ? { slot: M.slot } : {}), size, tris: Math.round(tris), kb: Math.round(fs.statSync(dst).size / 1024),
    credit: { title: c.name, author: c.user, license: c.license, url: c.url } };
  console.log(M.name.padEnd(20), size.join(' x ').padEnd(22), String(Math.round(tris)).padStart(6), 'tris', String(manifest.models[M.name].kb).padStart(5), 'KB');
}
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
// same data as an ES module, so the game can lay out collisions synchronously while the meshes stream in
fs.writeFileSync(path.join(OUT, 'manifest.js'), `// Generated by tools/build_models.mjs\nexport default ${JSON.stringify(manifest, null, 1)};\n`);
