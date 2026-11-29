import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';

// ---------------------------------------------------------------- helpers
function boxUV(geo, scale = 0.5) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ax >= ay && ax >= az ? [p.getZ(i), p.getY(i)] : ay >= az ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u * scale; uv[i * 2 + 1] = v * scale;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
/** Collects transformed geometries per material and merges them into a few meshes. */
class Batch {
  constructor() { this.map = new Map(); }
  add(geo, mat, matrix, uvScale = 0.5, worldUV = true) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(matrix);
    if (worldUV) g = boxUV(g, uvScale);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!this.map.has(mat)) this.map.set(mat, []);
    this.map.get(mat).push(g);
  }
  build(scene, { shadow = true, blockers = null } = {}) {
    const out = [];
    for (const [mat, geos] of this.map) {
      const m = new THREE.Mesh(mergeGeometries(geos, false), mat);
      m.castShadow = shadow; m.receiveShadow = true;
      scene.add(m);
      if (blockers) blockers.push(m);
      out.push(m);
      geos.forEach((g) => g.dispose());
    }
    return out;
  }
}
const M4 = (x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

let MATS = null;
export function propMaterials() {
  if (MATS) return MATS;
  MATS = {
    plaster: new THREE.MeshStandardMaterial({ map: TX.plaster(), roughness: 0.95 }),
    brick: new THREE.MeshStandardMaterial({ map: TX.brick(), roughness: 0.92 }),
    roof: new THREE.MeshStandardMaterial({ map: TX.roofTiles(), roughness: 0.82 }),
    wood: new THREE.MeshStandardMaterial({ map: TX.wood(), roughness: 0.9 }),
    stone: new THREE.MeshStandardMaterial({ map: TX.stone(), roughness: 0.95 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x14120f, roughness: 1 }),
    rock: new THREE.MeshStandardMaterial({ vertexColors: true, map: TX.rockDetail(), roughness: 0.93 }),
    sand: new THREE.MeshStandardMaterial({ color: 0x8c7d5c, roughness: 1 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x3b3a36, roughness: 0.6, metalness: 0.7 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x6a5642, roughness: 1, vertexColors: true }),
    pine: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }),
    leaf: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
    grass: new THREE.MeshStandardMaterial({ map: TX.grassBlades(), alphaTest: 0.45, roughness: 1 }),
    wire: new THREE.LineBasicMaterial({ color: 0x1a1a18 }),
  };
  return MATS;
}

// ---------------------------------------------------------------- rocks
function rockGeometry(noise, k) {
  let g = new THREE.IcosahedronGeometry(1, 3);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position, v = new THREE.Vector3(), o = k * 17.3;
  const radius = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = noise(v.x * 1.6 + o, v.y * 1.6) + 0.6 * noise(v.y * 2.3, v.z * 2.3 + o) + 0.3 * noise(v.z * 4.1 + o, v.x * 4.1);
    const r = 1 + n * 0.32;
    radius[i] = r;
    v.multiplyScalar(r);
    v.y *= 0.72;
    if (v.y < -0.3) v.y = -0.3 + (v.y + 0.3) * 0.25; // flat base
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  const nrm = g.attributes.normal, col = new Float32Array(p.count * 3), uv = new Float32Array(p.count * 2);
  const base = new THREE.Color(), moss = new THREE.Color(0x4f5a2c);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const tone = 0.42 + 0.1 * noise(v.x * 3 + o, v.z * 3);
    const crev = Math.min(1, Math.max(0.55, 0.55 + (radius[i] - 0.82) * 1.6));
    base.setRGB(tone * 1.04 * crev, tone * crev, tone * 0.92 * crev, THREE.SRGBColorSpace);
    const up = nrm.getY(i);
    if (up > 0.5) base.lerp(moss, Math.min(1, (up - 0.5) * 2.2) * (0.5 + 0.5 * noise(v.x * 2.2, v.z * 2.2 + o)));
    col.set([base.r, base.g, base.b], i * 3);
    uv[i * 2] = Math.atan2(v.z, v.x) * 0.6; uv[i * 2 + 1] = v.y * 0.9;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

export function addRocks(world, okSpot, count) {
  const M = propMaterials(), rng = world.rng;
  const variants = [0, 1, 2].map((k) => ({ geo: rockGeometry((x, y) => world.noise(x, y), k), list: [] }));
  for (let tries = 0, clusters = 0; clusters < count && tries < 3000; tries++) {
    const x = (rng() - 0.5) * world.size * 0.9, z = (rng() - 0.5) * world.size * 0.9;
    if (!okSpot(x, z)) continue;
    clusters++;
    const big = 1.6 + rng() * rng() * 4;
    const pieces = [[x, z, big]];
    for (let j = 0, n = 1 + Math.floor(rng() * 4); j < n; j++) {
      const a = rng() * 6.283, d = big * (0.9 + rng() * 0.8);
      pieces.push([x + Math.cos(a) * d, z + Math.sin(a) * d, big * (0.2 + rng() * 0.35)]);
    }
    for (const [px, pz, sc] of pieces) {
      const vv = variants[Math.floor(rng() * 3)];
      const s = new THREE.Vector3(sc * (0.8 + rng() * 0.5), sc * (0.7 + rng() * 0.6), sc * (0.8 + rng() * 0.5));
      const y = world.heightAt(px, pz) + s.y * 0.12;
      vv.list.push(M4(px, y, pz, rng() * 6.283, (rng() - 0.5) * 0.25, (rng() - 0.5) * 0.25, s.x, s.y, s.z));
      if (sc > 0.8) world.colliders.push({ x: px, z: pz, r: Math.max(s.x, s.z) * 0.95, kind: 'rock' });
    }
  }
  for (const vv of variants) {
    const im = new THREE.InstancedMesh(vv.geo, M.rock, vv.list.length);
    vv.list.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = im.receiveShadow = true;
    world.scene.add(im);
    world.blockers.push(im);
  }
}

// ---------------------------------------------------------------- vegetation
function tint(geo, fn) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(col, p.getX(i), p.getY(i), p.getZ(i)); col.convertSRGBToLinear(); c.set([col.r, col.g, col.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
function jitter(geo, amt, rng) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + (rng() - 0.5) * amt, p.getY(i) + (rng() - 0.5) * amt * 0.6, p.getZ(i) + (rng() - 0.5) * amt);
  geo.computeVertexNormals();
  return geo;
}
export function treeSpecies(rng) {
  const trunkPine = tint(new THREE.CylinderGeometry(0.13, 0.24, 3.4, 7).translate(0, 1.7, 0), (c, x, y) => c.setRGB(0.9 + y * 0.02, 0.85, 0.8));
  const tiers = [[2.1, 3.0, 2.6], [1.65, 2.7, 4.1], [1.15, 2.3, 5.5], [0.6, 1.6, 6.6]].map(([r, h, y]) =>
    jitter(new THREE.ConeGeometry(r, h, 9, 2).translate(0, y, 0).toNonIndexed(), 0.25, rng));
  const pine = tint(mergeGeometries(tiers), (c, x, y) => { const k = 0.6 + ((y % 1.5) / 1.5) * 0.5; c.setRGB(0.13 * k, 0.24 * k, 0.12 * k); });
  const trunkLeaf = tint(mergeGeometries([
    new THREE.CylinderGeometry(0.2, 0.34, 4.2, 7).translate(0, 2.1, 0).toNonIndexed(),
    new THREE.CylinderGeometry(0.08, 0.14, 2.2, 5).rotateZ(0.8).translate(0.8, 3.6, 0).toNonIndexed(),
  ]), (c, x, y) => c.setRGB(0.95, 0.92 - y * 0.01, 0.88));
  const blobs = [[0, 5.6, 0, 2.3], [1.4, 5.0, 0.6, 1.6], [-1.2, 5.2, -0.6, 1.7], [0.3, 6.8, -0.4, 1.6], [-0.5, 4.6, 1.2, 1.4]].map(([x, y, z, r]) =>
    jitter(new THREE.IcosahedronGeometry(r, 1).translate(x, y, z).toNonIndexed(), 0.35, rng));
  const leaf = tint(mergeGeometries(blobs), (c, x, y) => { const k = 0.7 + (y - 4) * 0.12; c.setRGB(0.2 * k, 0.32 * k, 0.12 * k); });
  return [{ trunk: trunkPine, crown: pine, crownMat: 'pine' }, { trunk: trunkLeaf, crown: leaf, crownMat: 'leaf' }];
}

export function addGrassAndBushes(world, quality, avoid, okSpot) {
  const M = propMaterials(), rng = world.rng;
  // grass tufts: two crossed cards, normals up so they light like the ground
  const a = new THREE.PlaneGeometry(1.3, 0.9).translate(0, 0.42, 0);
  const tuft = mergeGeometries([0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((r) => a.clone().rotateY(r)));
  const nrm = tuft.attributes.normal;
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);
  const n = Math.round(16000 * quality);
  const grass = new THREE.InstancedMesh(tuft, M.grass, n);
  const col = new THREE.Color();
  let k = 0;
  for (let tries = 0; k < n && tries < n * 6; tries++) {
    const x = (rng() - 0.5) * world.size * 0.92, z = (rng() - 0.5) * world.size * 0.92;
    const t = world.groundAt(x, z);
    if ((t !== 0 && t !== 4) || world.noise(x * 0.05, z * 0.05) < -0.15 || avoid(x, z)) continue;
    const s = 0.7 + rng() * 0.7;
    grass.setMatrixAt(k, M4(x, world.heightAt(x, z) - 0.05, z, rng() * 6.283, 0, 0, s, s * (0.8 + rng() * 0.5), s));
    col.setHSL(t === 4 ? 0.15 : 0.22 + rng() * 0.04, 0.45, 0.55 + rng() * 0.2, THREE.SRGBColorSpace);
    grass.setColorAt(k++, col);
  }
  grass.count = k;
  grass.receiveShadow = true;
  world.scene.add(grass);

  const bushGeo = tint(mergeGeometries([[0, 0.5, 0, 0.9], [0.7, 0.4, 0.2, 0.6], [-0.6, 0.35, -0.3, 0.65]].map(([x, y, z, r]) =>
    jitter(new THREE.IcosahedronGeometry(r, 1).translate(x, y, z).toNonIndexed(), 0.2, rng))), (c, x, y) => c.setRGB(0.16 + y * 0.05, 0.25 + y * 0.06, 0.1));
  // Bushes give camouflage: scattered singles plus bush lines along forest edges and slopes
  const spots = [];
  for (let tries = 0; spots.length < 380 && tries < 20000; tries++) {
    const x = (rng() - 0.5) * world.size * 0.9, z = (rng() - 0.5) * world.size * 0.9;
    if (!okSpot(x, z, 30) || avoid(x, z)) continue;
    const t = world.groundAt(x, z);
    if (t === 2 || t === 5) continue;
    const line = rng() < 0.55, n = line ? 3 + Math.floor(rng() * 5) : 1, a = rng() * Math.PI;
    for (let k = 0; k < n; k++) {
      const bx = x + Math.cos(a) * k * 3.6, bz = z + Math.sin(a) * k * 3.6;
      if (world.groundAt(bx, bz) === 2 || avoid(bx, bz)) continue;
      spots.push([bx, bz, 1.5 + rng() * 1.1]);
    }
  }
  const nb = spots.length;
  const bushes = new THREE.InstancedMesh(bushGeo, M.leaf, Math.max(1, nb));
  const out = [];
  let j = 0;
  for (const [x, z, s] of spots) {
    bushes.setMatrixAt(j++, M4(x, world.heightAt(x, z) - 0.25, z, rng() * 6.283, 0, 0, s * 1.15, s * 1.05, s * 1.15));
    out.push({ x, z, r: s * 1.25 });
  }
  bushes.count = j;
  bushes.castShadow = bushes.receiveShadow = true;
  world.scene.add(bushes);
  return out;
}

// ---------------------------------------------------------------- houses
export function addHouse(world, x, z, yaw, ruined) {
  const M = propMaterials(), rng = world.rng, B = new Batch();
  const W = 7 + rng() * 3, D = 6 + rng() * 2.2, H = 3 + rng() * 0.5, t = 0.38;
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const local = (lx, lz) => [x + lx * cos + lz * sin, z - lx * sin + lz * cos];
  const ys = [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]].map(([a, b]) => world.heightAt(...local(a, b)));
  const y0 = Math.max(...ys) + 0.35, yMin = Math.min(...ys) - 0.5;
  const wallMat = rng() < 0.35 ? M.brick : M.plaster;
  const root = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(1, 1, 1));
  const put = (geo, mat, m, uv) => B.add(geo, mat, root.clone().multiply(m), uv);
  // stone plinth
  put(new THREE.BoxGeometry(W + 0.2, y0 - yMin, D + 0.2), M.stone, M4(0, (y0 + yMin) / 2, 0), 0.6);
  // walls with openings; each wall runs along local x after rotation
  const walls = [
    { len: W, m: M4(0, 0, D / 2 - t / 2), open: ['w', 'd', 'w'] },
    { len: W, m: M4(0, 0, -D / 2 + t / 2), open: ['w', 'w'] },
    { len: D - 2 * t, m: M4(W / 2 - t / 2, 0, 0, Math.PI / 2), open: ['w'] },
    { len: D - 2 * t, m: M4(-W / 2 + t / 2, 0, 0, Math.PI / 2), open: rng() < 0.5 ? ['w'] : [] },
  ];
  const collapsed = ruined ? Math.floor(rng() * 4) : -1;
  walls.forEach((wl, wi) => {
    const n = wl.open.length, seg = wl.len / (n * 2 + 1);
    for (let i = 0; i < n * 2 + 1; i++) {
      const cx = -wl.len / 2 + seg * (i + 0.5);
      let top = H;
      if (ruined) top = wi === collapsed ? H * (0.15 + rng() * 0.3) : rng() < 0.45 ? H * (0.45 + rng() * 0.5) : H;
      const piece = (yA, yB) => { if (yB - yA > 0.05) put(new THREE.BoxGeometry(seg + 0.01, yB - yA, t), wallMat, wl.m.clone().multiply(M4(cx, y0 + (yA + yB) / 2, 0)), 0.45); };
      if (i % 2 === 0) piece(0, top);
      else {
        const kind = wl.open[(i - 1) / 2];
        const sill = kind === 'd' ? 0 : 0.9, lintel = kind === 'd' ? 2.15 : 2.05;
        piece(0, Math.min(sill, top));
        if (top > lintel) piece(lintel, top);
        if (top > 1.2) { // dark interior / frame
          put(new THREE.BoxGeometry(seg, Math.min(lintel, top) - sill, 0.05), M.dark, wl.m.clone().multiply(M4(cx, y0 + (sill + Math.min(lintel, top)) / 2, -t * 0.2)), 0.5);
          if (kind !== 'd') put(new THREE.BoxGeometry(seg + 0.15, 0.08, t + 0.12), M.wood, wl.m.clone().multiply(M4(cx, y0 + sill, 0)), 0.5);
        }
      }
    }
  });
  // gable roof (ridge along x), partly collapsed when ruined
  const pitch = 0.62, half = D / 2 + 0.45, slope = half / Math.cos(pitch), rise = half * Math.tan(pitch);
  const roofOn = !ruined || rng() < 0.75;
  if (roofOn) {
    for (const s of [-1, 1]) {
      // gable triangles
      const tri = new THREE.Shape([new THREE.Vector2(-D / 2, 0), new THREE.Vector2(D / 2, 0), new THREE.Vector2(0, rise - 0.3)]);
      const tg = new THREE.ExtrudeGeometry(tri, { depth: t, bevelEnabled: false });
      put(tg, wallMat, M4(s * (W / 2 - t / 2), y0 + H, 0, Math.PI / 2).multiply(M4(0, 0, -t / 2)), 0.45);
      const strips = 4;
      for (let k = 0; k < strips; k++) {
        const sx = -W / 2 - 0.3 + ((W + 0.6) / strips) * (k + 0.5);
        const missing = ruined && rng() < 0.4;
        if (!missing) put(new THREE.BoxGeometry((W + 0.6) / strips + 0.01, 0.12, slope), M.roof, M4(sx, y0 + H + rise / 2, s * half / 2, 0, s * pitch), 0.35);
      }
      // rafters (visible through holes)
      for (let k = 0; k <= Math.floor(W / 0.9); k++) {
        put(new THREE.BoxGeometry(0.12, 0.14, slope * 0.98), M.wood, M4(-W / 2 + k * 0.9 + 0.2, y0 + H + rise / 2 - 0.12, s * half / 2, 0, s * pitch), 0.5);
      }
    }
    put(new THREE.BoxGeometry(W + 0.6, 0.16, 0.24), M.roof, M4(0, y0 + H + rise - 0.02, 0), 0.4);
    put(new THREE.BoxGeometry(0.7, 1.6, 0.7), M.brick, M4(W * 0.22, y0 + H + rise * 0.7, -D * 0.12), 0.45);
  } else {
    for (let k = 0; k < 5; k++) put(new THREE.BoxGeometry(0.14, 0.16, D * (0.5 + rng() * 0.5)), M.wood, M4((rng() - 0.5) * W * 0.8, y0 + H * (0.4 + rng() * 0.5), 0, 0, (rng() - 0.5) * 0.9, (rng() - 0.5) * 0.4), 0.5);
  }
  // rubble
  if (ruined) {
    for (let k = 0; k < 26; k++) {
      const inside = rng() < 0.5, a = rng() * 6.283;
      const lx = inside ? (rng() - 0.5) * W * 0.7 : Math.cos(a) * (W / 2 + 0.5 + rng() * 1.5);
      const lz = inside ? (rng() - 0.5) * D * 0.7 : Math.sin(a) * (D / 2 + 0.5 + rng() * 1.5);
      const s = 0.25 + rng() * 0.6;
      const [wx, wz] = local(lx, lz);
      const gy = inside ? y0 : world.heightAt(wx, wz);
      put(rng() < 0.5 ? new THREE.BoxGeometry(s * 1.4, s * 0.7, s) : new THREE.IcosahedronGeometry(s * 0.7, 0), rng() < 0.6 ? wallMat : M.stone,
        M4(lx, gy + s * 0.25, lz, rng() * 3, rng() * 0.6, rng() * 0.6), 0.45);
    }
  }
  B.build(world.scene, { blockers: world.blockers });
  // colliders along the walls
  const ring = [];
  for (let u = -W / 2; u <= W / 2; u += 1.2) ring.push([u, -D / 2], [u, D / 2]);
  for (let v = -D / 2 + 1.2; v < D / 2; v += 1.2) ring.push([-W / 2, v], [W / 2, v]);
  for (const [lx, lz] of ring) { const [cx, cz] = local(lx, lz); world.colliders.push({ x: cx, z: cz, r: 0.75, kind: 'wall' }); }
  return { x, z, r: Math.hypot(W, D) / 2 };
}

// ---------------------------------------------------------------- battlefield clutter
export function addSandbags(world, cx, cz, radius, angle) {
  const M = propMaterials(), rng = world.rng, B = new Batch();
  const bag = new THREE.CapsuleGeometry(0.22, 0.42, 3, 8).rotateZ(Math.PI / 2).scale(1, 0.75, 1.05);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
    const a = angle + (i - 4) * 0.075 + (row % 2) * 0.035;
    const x = cx + Math.cos(a) * radius, z = cz + Math.sin(a) * radius;
    B.add(bag, M.sand, M4(x, world.heightAt(x, z) + 0.16 + row * 0.3, z, -a + Math.PI / 2 + (rng() - 0.5) * 0.15), 0.8);
    if (row === 0 && i % 2 === 0) world.colliders.push({ x, z, r: 0.7, kind: 'wall' });
  }
  B.build(world.scene, { blockers: world.blockers });
}
export function addHedgehogs(world, spots) {
  const M = propMaterials(), B = new Batch();
  const beam = new THREE.BoxGeometry(2.4, 0.2, 0.2);
  for (const [x, z, r] of spots) {
    const y = world.heightAt(x, z) + 0.55;
    B.add(beam, M.steel, M4(x, y, z, r, 0, 0.62), 1, false);
    B.add(beam, M.steel, M4(x, y, z, r + Math.PI / 2, 0, 0.62), 1, false);
    B.add(beam, M.steel, M4(x, y, z, r + Math.PI / 4, 0, -0.62), 1, false);
    world.colliders.push({ x, z, r: 1.1, kind: 'wall' });
  }
  B.build(world.scene, { blockers: world.blockers });
}
export function addRoadside(world, pts) {
  const M = propMaterials(), B = new Batch(), rng = world.rng;
  const post = new THREE.BoxGeometry(0.14, 1.3, 0.14), rail = new THREE.BoxGeometry(2.6, 0.1, 0.06);
  const pole = new THREE.CylinderGeometry(0.11, 0.15, 7.5, 7), bar = new THREE.BoxGeometry(0.12, 0.12, 1.8);
  const tops = [];
  let fenceOn = false, dist = 0, lastPole = -999;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], [bx, bz] = pts[i], len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len, dz = (bz - az) / len, nx = -dz, nz = dx, yaw = Math.atan2(-dz, dx);
    for (let s = 0; s < len; s += 2.6) {
      dist += 2.6;
      if (Math.floor(dist / 40) % 3 === 0 !== fenceOn) fenceOn = !fenceOn;
      const px = ax + dx * s, pz = az + dz * s;
      if (fenceOn) for (const side of [-1, 1]) {
        const fx = px + nx * 6.5 * side, fz = pz + nz * 6.5 * side, fy = world.heightAt(fx, fz);
        if (world.groundAt(fx, fz) === 2) continue;
        B.add(post, M.wood, M4(fx, fy + 0.55, fz, yaw + (rng() - 0.5) * 0.2, (rng() - 0.5) * 0.15), 1, false);
        if (rng() < 0.85) for (const h of [0.45, 0.95]) B.add(rail, M.wood, M4(fx + dx * 1.3, fy + h, fz + dz * 1.3, yaw, 0, (rng() - 0.5) * 0.12), 1, false);
      }
      if (dist - lastPole >= 32) {
        lastPole = dist;
        const qx = px - nx * 8.5, qz = pz - nz * 8.5, qy = world.heightAt(qx, qz);
        if (world.groundAt(qx, qz) === 2) continue;
        B.add(pole, M.wood, M4(qx, qy + 3.6, qz, 0, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.08), 1, false);
        B.add(bar, M.wood, M4(qx, qy + 6.9, qz, yaw), 1, false);
        tops.push(new THREE.Vector3(qx, qy + 6.95, qz));
      }
    }
  }
  B.build(world.scene, { shadow: true });
  // sagging wires between poles
  const wire = [];
  for (let i = 1; i < tops.length; i++) for (const off of [-0.7, 0.7]) {
    const a = tops[i - 1].clone(), b = tops[i].clone();
    const n = new THREE.Vector3(-(b.z - a.z), 0, b.x - a.x).normalize().multiplyScalar(off);
    a.add(n); b.add(n);
    for (let k = 0; k < 8; k++) {
      const t0 = k / 8, t1 = (k + 1) / 8;
      const p0 = a.clone().lerp(b, t0), p1 = a.clone().lerp(b, t1);
      p0.y -= Math.sin(t0 * Math.PI) * 0.8; p1.y -= Math.sin(t1 * Math.PI) * 0.8;
      wire.push(p0, p1);
    }
  }
  world.scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wire), M.wire));
}

export function addClouds(scene, rng) {
  const tex = TX.cloud(), clouds = [];
  for (let i = 0; i < 34; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.3 + rng() * 0.25, fog: false, depthWrite: false }));
    s.scale.set(260 + rng() * 200, 110 + rng() * 60, 1);
    s.position.set((rng() - 0.5) * 2600, 380 + rng() * 220, (rng() - 0.5) * 2600);
    scene.add(s);
    clouds.push(s);
  }
  return clouds;
}
