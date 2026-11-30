import * as THREE from 'three';
import { terrainLayers, terrainMaterial } from './phtex.js';
import { MODELS, modelsFor, loadModel } from './models.js';
import { boxUV, addRocks, treeSpecies, addGrassAndBushes, addHouse, addSandbags, addRoadside, addClouds, propMaterials } from './props.js';
import { waterNormals } from './textures.js';
import { THEMES } from './themes.js';

export const MAP = 900;          // metres, square
const N = 300;                   // terrain grid cells per side (3 m)
const CELL = MAP / N;
export const SPAWN_PLAYER = new THREE.Vector2(0, 345);
export const SPAWN_ENEMY = new THREE.Vector2(0, -335);
export const CAP = new THREE.Vector2(0, -4);
export const CAP_R = 20;

// ---------------------------------------------------------------- noise
function rngFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeNoise(rng) {
  const perm = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  const p = new Uint8Array(512);
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const g = new Float32Array(256).map(() => rng() * 2 - 1);
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const H = (i, j) => g[p[(p[i & 255] + j) & 255]];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = fade(xf), v = fade(yf);
    const a = H(xi, yi), b = H(xi + 1, yi), c = H(xi, yi + 1), d = H(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- world
export class World {
  static blockerMat = new THREE.MeshBasicMaterial({ visible: false });
  static zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  static fallbackMat = new THREE.MeshStandardMaterial({ color: 0x8a8070, roughness: 0.95 });
  constructor(scene, { seed = 7, quality = 1, theme = 'valley' } = {}) {
    this.quality = quality;
    this.theme = THEMES[theme] || THEMES.valley;
    const T = this.theme;
    // everything this map creates lives under one group so maps can be swapped
    this.root = new THREE.Group();
    scene.add(this.root);
    this.parentScene = scene;
    this.scene = this.root;
    const rng = rngFrom(seed);
    this.rng = rng;
    const noise = makeNoise(rng);
    const fbm = (x, y, o) => { let s = 0, a = 1, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return s / n; };
    this.fbm = fbm;
    this.noise = noise;
    // Dirt road from base to base through the flag
    const ctrl = [[0, 385], [30, 300], [-28, 210], [20, 120], [-10, 50], [CAP.x, CAP.y], [14, -70], [-26, -160], [22, -250], [0, -380]];
    const curve = new THREE.CatmullRomCurve3(ctrl.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    this.road = curve.getSpacedPoints(220).map((v) => [v.x, v.z]);

    // Height field
    const S = N + 1;
    const h = new Float32Array(S * S);
    this.riverZ = (x) => 70 * Math.sin(x * 0.008 + 0.6) + 22 * Math.sin(x * 0.021 + 2.1) + 60;
    let riverMin = Infinity;
    for (let iz = 0; iz < S; iz++) for (let ix = 0; ix < S; ix++) {
      const x = -MAP / 2 + ix * CELL, z = -MAP / 2 + iz * CELL;
      let y = fbm(x * 0.0065, z * 0.0065, 5) * T.terrain.amp;
      y += Math.abs(fbm(x * 0.021 + 50, z * 0.021 + 50, 3)) * T.terrain.bumps;
      if (T.terrain.dunes) { // wind-shaped dune ridges
        const ph = x * 0.016 + z * 0.006 + fbm(x * 0.004, z * 0.004, 2) * 7;
        y += T.terrain.dunes * (Math.pow(1 - Math.abs(Math.sin(ph)), 2.2) - 0.35) * (0.6 + 0.4 * fbm(x * 0.01 + 3, z * 0.01, 2));
      }
      const dr = Math.abs(z - this.riverZ(x));
      y -= T.terrain.river * Math.exp(-((dr / 16) ** 2));
      for (const [sx, sz, base, r0, r1] of [[SPAWN_PLAYER.x, SPAWN_PLAYER.y, 4, 62, 22], [SPAWN_ENEMY.x, SPAWN_ENEMY.y, 5, 62, 22], [CAP.x, CAP.y, 3, 50, 24]]) {
        const k = smooth(r0, r1, Math.hypot(x - sx, z - sz));
        y = y * (1 - k) + base * k;
      }
      const edge = Math.max(Math.abs(x), Math.abs(z));
      y += smooth(MAP / 2 - 55, MAP / 2 - 4, edge) * 34;
      h[iz * S + ix] = y;
      if (dr < 5 && edge < MAP / 2 - 60) riverMin = Math.min(riverMin, y);
    }
    this.water = riverMin + T.terrain.waterAbove;
    for (let i = 0; i < h.length; i++) h[i] = Math.max(h[i], this.water - 1.5); // shallow, fordable water everywhere
    this.h = h;
    this.S = S;

    // Ground type per vertex: 0 grass, 1 mud, 2 water, 3 rock, 4 dry
    const type = new Uint8Array(S * S);
    const n = new THREE.Vector3();
    for (let iz = 0; iz < S; iz++) for (let ix = 0; ix < S; ix++) {
      const x = -MAP / 2 + ix * CELL, z = -MAP / 2 + iz * CELL, y = h[iz * S + ix];
      this.normalAt(x, z, n);
      let t = 0;
      if (y < this.water) t = 2;
      else if (y < this.water + 0.8) t = 1;
      else if (n.y < 0.76) t = 3;
      else if (fbm(x * 0.03 + 9, z * 0.03 - 4, 2) > 0.22) t = 4;
      if (t !== 2 && this.roadDist(x, z) < 3.4) t = 5;
      type[iz * S + ix] = t;
    }
    this.type = type;

    this.buildTerrainMesh();
    this.buildWater();
    this.buildSky();
    this.size = MAP;
    this.colliders = [];  // {x, z, r, kind, ref}
    this.blockers = [];   // meshes that stop shells and line of sight
    this.buildProps(quality);
    this.buildMinimap();
  }

  roadDist(x, z) {
    let best = Infinity;
    const r = this.road;
    for (let i = 1; i < r.length; i++) {
      const [ax, az] = r[i - 1], [bx, bz] = r[i];
      if (Math.abs(x - ax) > 30 && Math.abs(x - bx) > 30) continue;
      if (Math.abs(z - az) > 30 && Math.abs(z - bz) > 30) continue;
      const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
    return best;
  }

  // ---- sampling
  heightAt(x, z) {
    const S = this.S;
    const fx = Math.min(N - 1e-4, Math.max(0, (x + MAP / 2) / CELL)), fz = Math.min(N - 1e-4, Math.max(0, (z + MAP / 2) / CELL));
    const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    const a = this.h[iz * S + ix], b = this.h[iz * S + ix + 1], c = this.h[(iz + 1) * S + ix], d = this.h[(iz + 1) * S + ix + 1];
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
  }
  normalAt(x, z, out = new THREE.Vector3()) {
    const e = CELL;
    return out.set(this.heightAt(x - e, z) - this.heightAt(x + e, z), 2 * e, this.heightAt(x, z - e) - this.heightAt(x, z + e)).normalize();
  }
  groundAt(x, z) {
    const ix = Math.round((x + MAP / 2) / CELL), iz = Math.round((z + MAP / 2) / CELL);
    if (ix < 0 || iz < 0 || ix > N || iz > N) return 3;
    return this.type[iz * this.S + ix];
  }
  /** First point where segment a->b dips below the terrain, or null. */
  raycastTerrain(a, b) {
    const d = b.clone().sub(a), len = d.length();
    const steps = Math.max(1, Math.ceil(len / 1.2));
    const p = new THREE.Vector3();
    let prevT = 0;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      p.copy(a).addScaledVector(d, t);
      if (p.y <= this.heightAt(p.x, p.z)) {
        let lo = prevT, hi = t;
        for (let k = 0; k < 8; k++) {
          const m = (lo + hi) / 2;
          p.copy(a).addScaledVector(d, m);
          if (p.y <= this.heightAt(p.x, p.z)) hi = m; else lo = m;
        }
        p.copy(a).addScaledVector(d, hi);
        return p.clone();
      }
      prevT = t;
    }
    return null;
  }

  // ---- meshes
  buildTerrainMesh() {
    const geo = new THREE.PlaneGeometry(MAP, MAP, N, N);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    const w0 = new Float32Array(pos.count * 4), w1 = new Float32Array(pos.count * 2), wl = new Float32Array(6);
    const TG = this.theme.ground;
    const C = {
      grass: TG.grass.map((h) => new THREE.Color(h)),
      dry: TG.dry.map((h) => new THREE.Color(h)),
      mud: new THREE.Color(TG.mud), bed: new THREE.Color(TG.bed),
      rock: TG.rock.map((h) => new THREE.Color(h)),
    };
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const ix = Math.round((x + MAP / 2) / CELL), iz = Math.round((z + MAP / 2) / CELL);
      const y = this.h[iz * this.S + ix];
      pos.setY(i, y);
      const v = this.fbm(x * 0.08, z * 0.08, 2) * 0.5 + 0.5;
      switch (this.type[iz * this.S + ix]) {
        case 0: c.copy(C.grass[0]).lerp(C.grass[1], v); break;
        case 4: c.copy(C.dry[0]).lerp(C.dry[1], v); break;
        case 1: c.copy(C.mud).lerp(C.grass[0], v * 0.3); break;
        case 2: c.copy(C.bed); break;
        case 5: c.set(TG.road).lerp(C.mud, 0.25 + 0.3 * v); break;
        default: c.copy(C.rock[0]).lerp(C.rock[1], v);
      }
      c.multiplyScalar(0.85 + 0.3 * v);
      this.flatCols ??= [];
      // brightness variation only: the colour comes from the photo texture layers
      const b = 0.86 + 0.26 * v;
      col.set([b, b, b], i * 3);
      // soft layer weights from the ground types around this vertex
      wl.fill(0);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const jx = Math.min(this.S - 1, Math.max(0, ix + dx)), jz = Math.min(this.S - 1, Math.max(0, iz + dz));
        wl[this.type[jz * this.S + jx]] += dx || dz ? 1 : 3;
      }
      const tot = wl.reduce((a, x) => a + x, 0);
      w0.set([wl[0] / tot, wl[1] / tot, wl[2] / tot, wl[3] / tot], i * 4);
      w1.set([wl[4] / tot, wl[5] / tot], i * 2);
    }
    geo.setAttribute('w0', new THREE.BufferAttribute(w0, 4));
    geo.setAttribute('w1', new THREE.BufferAttribute(w1, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    // photo texture layers (Poly Haven, CC0), blended per vertex by ground type
    const TX = this.theme.tex;
    this.terrainUniforms = {
      tLayers: { value: null }, tNormals: { value: null }, normalStrength: { value: 1.0 },
      layerTint: { value: TX.tint.map((t) => new THREE.Vector3(...t)) }, layerScale: { value: TX.scale },
    };
    const flat = [TG.grass[0], TG.mud, TG.bed, TG.rock[0], TG.dry[0], TG.road];
    terrainLayers(TX.layers, flat, this.terrainUniforms, { brightness: TX.brightness ?? 1 });
    this.terrain = new THREE.Mesh(geo, terrainMaterial(this.terrainUniforms));
    this.terrain.receiveShadow = true;
    this.scene.add(this.terrain);
  }

  buildWater() {
    this.waterNormal = waterNormals();
    this.waterNormal.repeat.set(MAP / 14, MAP / 14);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(MAP, MAP).rotateX(-Math.PI / 2),
      this.theme.water === 'ice'
        ? new THREE.MeshStandardMaterial({ color: 0xcfe4ef, roughness: 0.12, metalness: 0.05, normalMap: this.waterNormal, normalScale: new THREE.Vector2(0.12, 0.12), envMapIntensity: 1.1 })
        : new THREE.MeshStandardMaterial({ color: this.theme.key === 'desert' ? 0x2f5a5c : 0x22404a, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.86,
          normalMap: this.waterNormal, normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 1.3 }),
    );
    m.position.y = this.water;
    m.receiveShadow = true;
    this.waterMesh = m;
    this.scene.add(m);
  }

  buildSky() {
    const geo = new THREE.SphereGeometry(2200, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color(this.theme.sky.top) }, mid: { value: new THREE.Color(this.theme.sky.mid) }, bot: { value: new THREE.Color(this.theme.sky.bot) }, sun: { value: new THREE.Vector3(...this.theme.sun.dir).normalize() } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sun; varying vec3 vDir;
        void main(){ float y = vDir.y; vec3 c = y > 0.0 ? mix(mid, top, smoothstep(0.0, 0.55, y)) : mix(mid, bot, smoothstep(0.0, -0.2, y));
          float s = max(dot(vDir, sun), 0.0); c += vec3(1.0,0.75,0.45) * (pow(s, 600.0) * 3.0 + pow(s, 8.0) * 0.25);
          gl_FragColor = vec4(c, 1.0); }`,
    });
    this.sky = new THREE.Mesh(geo, mat);
    this.scene.add(this.sky);
  }

  /**
   * Put a scenery model in the world: collisions and shell/sight blockers are created now from the manifest,
   * the mesh is added when it has loaded (or a plain box if it can't be loaded).
   */
  placeModel(name, x, z, yaw) {
    const M = MODELS[name], [w, h, d] = M.size, c = Math.cos(yaw), s = Math.sin(yaw);
    const local = (u, v) => [x + u * c + v * s, z - u * s + v * c];
    // buildings stand level on a stone foundation that fills the slope below them; vehicles and props just settle
    let lo = Infinity, hi = -Infinity;
    for (const [u, v] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [0, 0]]) { const hh = this.heightAt(...local(u, v)); lo = Math.min(lo, hh); hi = Math.max(hi, hh); }
    const building = M.kind === 'house' || M.kind === 'ruin';
    const y = building ? (hi - lo < 3 ? hi - 0.2 : (lo + hi) / 2) : (lo + hi) / 2 - 0.1;
    if (building && y - lo > 0.1) {
      const ph = y - lo + 0.5, plinth = new THREE.Mesh(boxUV(new THREE.BoxGeometry(w * 0.98, ph, d * 0.98), 0.6), propMaterials(this.theme).stone);
      plinth.position.set(x, y - ph / 2 + 0.05, z); plinth.rotation.y = yaw;
      plinth.castShadow = plinth.receiveShadow = true;
      plinth.updateMatrixWorld(true);
      this.scene.add(plinth);
      this.blockers.push(plinth);
    }
    // collision: buildings and trucks are solid walls of circles along their outline; small wrecks and props can be crushed / climbed
    const climb = M.kind === 'prop' ? Math.min(1.1, h) : name === 'wreck_car' || name === 'burned_cars' ? 1.25 : undefined;
    if (climb !== undefined) {
      const n = Math.max(1, Math.round(Math.max(w, d) / 2.2));
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * (Math.max(w, d) - Math.min(w, d));
        const [cx, cz] = w >= d ? local(t, 0) : local(0, t);
        this.colliders.push({ x: cx, z: cz, r: Math.min(w, d) * 0.4, rb: Math.min(w, d) * 0.6, h: climb, kind: 'bags' });
      }
    } else {
      const iw = w * 0.92, id = d * 0.92;
      for (let u = -iw / 2; u <= iw / 2 + 1e-3; u += 1.2) for (const v of [-id / 2, id / 2]) { const [cx, cz] = local(u, v); this.colliders.push({ x: cx, z: cz, r: 0.75, kind: 'wall' }); }
      for (let v = -id / 2 + 1.2; v < id / 2; v += 1.2) for (const u of [-iw / 2, iw / 2]) { const [cx, cz] = local(u, v); this.colliders.push({ x: cx, z: cz, r: 0.75, kind: 'wall' }); }
    }
    // invisible box that stops shells and blocks line of sight (ruins are lower and leakier)
    const bh = h * (M.kind === 'ruin' ? 0.55 : M.kind === 'house' ? 0.85 : 0.75);
    const box = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, bh, d * 0.9), World.blockerMat);
    box.position.set(x, y + bh / 2, z); box.rotation.y = yaw;
    box.updateMatrixWorld(true);
    this.scene.add(box);
    this.blockers.push(box);
    loadModel(name).then((src) => {
      if (this.disposed) return;
      if (!src) { box.material = World.fallbackMat; box.castShadow = box.receiveShadow = true; return; }
      const o = src.clone(true);
      o.position.set(x, y, z); o.rotation.y = yaw;
      this.scene.add(o);
    });
    return { x, z, r: Math.hypot(w, d) / 2, model: name };
  }

  buildProps(quality) {
    const rng = this.rng;
    this.houses = [];
    this.modelPool = Object.fromEntries(['house', 'ruin', 'wreck', 'prop'].map((k) => [k, modelsFor(this.theme.key, k)]));
    // deal models like cards: every model in a pool appears before any repeats
    const deck = {};
    this.nextModel = (kind) => {
      if (!deck[kind]?.length) { deck[kind] = this.modelPool[kind].slice(); for (let i = deck[kind].length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [deck[kind][i], deck[kind][j]] = [deck[kind][j], deck[kind][i]]; } }
      return deck[kind].pop();
    };
    this.scenery = [];
    const nearHouse = (x, z, pad) => this.houses.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + pad) || this.scenery.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + pad);
    const okSpot = (x, z, clear = 26) => {
      if (Math.abs(x) > MAP / 2 - 40 || Math.abs(z) > MAP / 2 - 40) return false;
      if (Math.hypot(x - SPAWN_PLAYER.x, z - SPAWN_PLAYER.y) < clear || Math.hypot(x - SPAWN_ENEMY.x, z - SPAWN_ENEMY.y) < clear) return false;
      if (Math.hypot(x - CAP.x, z - CAP.y) < CAP_R + 8) return false;
      if (this.roadDist(x, z) < 6 || nearHouse(x, z, 4)) return false;
      const t = this.groundAt(x, z);
      return t !== 2 && t !== 1;
    };

    // Village: ruined houses lining the road, plus a few isolated ruins
    const along = [[0.12, 1], [0.15, -1], [0.18, 1], [0.21, -1], [0.38, 1], [0.41, -1], [0.44, 1], [0.6, -1], [0.63, 1], [0.66, -1], [0.82, 1], [0.85, -1], [0.88, 1]];
    for (const [f, side] of along) {
      const i = Math.floor(f * (this.road.length - 2)) + 1;
      const [ax, az] = this.road[i - 1], [bx, bz] = this.road[i];
      const len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len;
      const x = bx + nx * side * 14, z = bz + nz * side * 14;
      if (this.groundAt(x, z) === 2 || Math.hypot(x - CAP.x, z - CAP.y) < CAP_R + 10) continue;
      const yaw = Math.atan2(-(bz - az), bx - ax) + (rng() - 0.5) * 0.2;
      // mostly intact buildings along the road, some ruins; falls back to the procedural house if no model fits
      const kind = this.houses.length % 4 === 2 && this.modelPool.ruin.length ? 'ruin' : 'house';
      if (this.modelPool[kind].length) this.houses.push(this.placeModel(this.nextModel(kind), x, z, yaw + (rng() < 0.5 ? Math.PI : 0)));
      else this.houses.push(addHouse(this, x, z, yaw, rng() < 0.75, this.theme.house));
    }
    for (let k = 0, tries = 0; k < 4 && tries < 300; tries++) {
      const x = (rng() - 0.5) * (MAP - 120), z = (rng() - 0.5) * (MAP - 140);
      if (!okSpot(x, z, 45) || this.normalAt(x, z).y < 0.93) continue;
      k++;
      const kind = k % 2 === 1 && this.modelPool.ruin.length ? 'ruin' : 'house';
      if (this.modelPool[kind].length) this.houses.push(this.placeModel(this.nextModel(kind), x, z, rng() * Math.PI * 2));
      else this.houses.push(addHouse(this, x, z, rng() * Math.PI, true, this.theme.house));
    }
    // battlefield wrecks along the road and out in the fields; farm props next to houses
    for (let k = 0, tries = 0; k < 10 && tries < 600 && this.modelPool.wreck.length; tries++) {
      const onRoad = k < 6, i = 2 + Math.floor(rng() * (this.road.length - 4));
      const [rx, rz] = this.road[i], a = rng() * Math.PI * 2;
      const x = onRoad ? rx + Math.cos(a) * (7 + rng() * 6) : (rng() - 0.5) * (MAP - 140), z = onRoad ? rz + Math.sin(a) * (7 + rng() * 6) : (rng() - 0.5) * (MAP - 140);
      if (!okSpot(x, z, 40) && !(onRoad && this.groundAt(x, z) !== 2 && Math.hypot(x - CAP.x, z - CAP.y) > CAP_R + 8 && !nearHouse(x, z, 3))) continue;
      k++;
      this.scenery.push(this.placeModel(this.nextModel('wreck'), x, z, rng() * Math.PI * 2));
    }
    if (this.modelPool.prop.length) for (const h of this.houses.slice()) {
      if (rng() < 0.45) continue;
      const a = rng() * Math.PI * 2, x = h.x + Math.cos(a) * (h.r + 3), z = h.z + Math.sin(a) * (h.r + 3);
      if (this.groundAt(x, z) === 2 || this.roadDist(x, z) < 5) continue;
      this.scenery.push(this.placeModel(this.nextModel('prop'), x, z, rng() * Math.PI * 2));
    }

    addRocks(this, okSpot, Math.round(120 * (0.7 + 0.3 * quality)));

    // Forest: pines and broadleaf trees, instanced per species and knockable
    const species = treeSpecies(rng, this.theme), M = propMaterials(this.theme);
    const nTrees = Math.round(this.theme.treeCount * quality);
    const lists = [[], []];
    this.trees = [];
    for (let tries = 0; this.trees.length < nTrees && tries < 30000; tries++) {
      const x = (rng() - 0.5) * MAP, z = (rng() - 0.5) * MAP;
      if (!okSpot(x, z, 30) || this.fbm(x * 0.012 + 3, z * 0.012 + 7, 2) < (this.theme.key === 'desert' ? 0.12 : 0.02)) continue;
      const sp = this.fbm(x * 0.02 - 11, z * 0.02 + 5, 2) > 0 ? 0 : 1;
      const t = { x, z, y: this.heightAt(x, z) - 0.25, s: 0.75 + rng() * 0.55, rot: rng() * 6.28, fallen: false, fall: 0, axis: new THREE.Vector3(1, 0, 0), sp, i: lists[sp].length };
      lists[sp].push(t);
      this.trees.push(t);
      this.colliders.push({ x, z, r: 0.55 * t.s, kind: 'tree', ref: t });
    }
    this.treeMeshes = species.map((spc, k) => {
      const n = Math.max(1, lists[k].length);
      const trunk = new THREE.InstancedMesh(spc.trunk, M.trunk, n), crown = new THREE.InstancedMesh(spc.crown, M[spc.crownMat], n);
      const col = new THREE.Color();
      lists[k].forEach((t, i) => { col.setHSL(0.25 + (rng() - 0.5) * 0.06, 0.35, 0.72 + rng() * 0.22, THREE.SRGBColorSpace); crown.setColorAt(i, col); });
      trunk.count = crown.count = lists[k].length;
      for (const im of [trunk, crown]) { im.castShadow = im.receiveShadow = true; this.scene.add(im); }
      return { trunk, crown };
    });
    this.trees.forEach((t) => this.setTreeMatrix(t));
    this.upgradeTrees(lists);

    // Defensive positions at the flag
    for (let k = 0; k < 4; k++) addSandbags(this, CAP.x, CAP.y, CAP_R - 5, k * Math.PI / 2 + 0.6);
    addRoadside(this, this.road);
    this.bushes = addGrassAndBushes(this, quality, (x, z) => this.roadDist(x, z) < 4.5 || nearHouse(x, z, 0.5) || Math.hypot(x - CAP.x, z - CAP.y) < 3, okSpot);
    this.upgradeBushes();
    // spatial hash for camouflage queries
    this.bushGrid = new Map();
    for (const b of this.bushes) {
      const k = `${Math.floor(b.x / 20)},${Math.floor(b.z / 20)}`;
      if (!this.bushGrid.has(k)) this.bushGrid.set(k, []);
      this.bushGrid.get(k).push(b);
    }
    this.clouds = addClouds(this.scene, rng, this.theme.clouds);
    if (this.theme.snowfall) this.buildSnowfall();
    this.buildColliderGrid();
  }

  // ---------------------------------------------------------------- obstacle queries
  buildColliderGrid() {
    this.colGrid = new Map();
    for (const c of this.colliders) {
      const k = (Math.floor(c.x / 12) + 100) * 1000 + Math.floor(c.z / 12) + 100;
      if (!this.colGrid.has(k)) this.colGrid.set(k, []);
      this.colGrid.get(k).push(c);
    }
    this._near = [];
  }
  /** Obstacles in the 3x3 grid cells around a point (shared array: copy it if you need to keep it). */
  near(x, z) {
    const cx = Math.floor(x / 12) + 100, cz = Math.floor(z / 12) + 100, out = this._near;
    out.length = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const l = this.colGrid.get((cx + i) * 1000 + cz + j);
      if (l) for (const c of l) out.push(c);
    }
    return out;
  }
  /** Extra ground height from low obstacles a tank can climb over (rocks, sandbags). */
  bumpAt(x, z, climb) {
    let b = 0;
    for (const c of this.near(x, z)) {
      if (c.h === undefined || c.h > climb) continue;
      const dd = ((x - c.x) ** 2 + (z - c.z) ** 2) / (c.rb * c.rb);
      if (dd < 1) { const v = c.h * (1 - dd * dd); if (v > b) b = v; }
    }
    return b;
  }

  /** Camouflage bonus from standing inside a bush. */
  bushCamo(x, z) {
    const cx = Math.floor(x / 20), cz = Math.floor(z / 20);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const b of this.bushGrid.get(`${cx + i},${cz + j}`) || []) if ((x - b.x) ** 2 + (z - b.z) ** 2 < b.r * b.r) return 0.28;
    }
    return 0;
  }
  /** Camouflage bonus from a knocked-down tree lying next to you. */
  fallenCamo(x, z) {
    for (const t of this.fallen || []) {
      const dx = t.axis.z, dz = -t.axis.x; // fall direction
      const len = 7 * t.s, px = x - t.x, pz = z - t.z, u = Math.max(0, Math.min(len, px * dx + pz * dz));
      if ((px - dx * u) ** 2 + (pz - dz * u) ** 2 < 3.2 ** 2 && u > 1.5) return 0.18;
    }
    return 0;
  }

  setTreeMatrix(t) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, t.rot, 0));
    if (t.fall > 0) q.premultiply(new THREE.Quaternion().setFromAxisAngle(t.axis, t.fall * 1.45));
    m.compose(new THREE.Vector3(t.x, t.y, t.z), q, new THREE.Vector3(t.s, t.s, t.s));
    const tm = this.treeMeshes[t.sp];
    // trees drawn by a model hide their procedural instance (zero scale); procedural ones (mm = -1) keep it
    const pm = tm.models && t.mm >= 0 ? World.zeroM : m;
    tm.trunk.setMatrixAt(t.i, pm);
    tm.crown.setMatrixAt(t.i, pm);
    tm.trunk.instanceMatrix.needsUpdate = tm.crown.instanceMatrix.needsUpdate = true;
    if (tm.models && t.mm >= 0) for (const im of tm.models[t.mm]) { im.setMatrixAt(t.mj, m); im.instanceMatrix.needsUpdate = true; }
  }
  /** Instanced copies of a model, one InstancedMesh per part (cut-out leaves stay opaque-sorted for instancing). */
  instancedFrom(src, n) {
    src.updateMatrixWorld(true);
    const out = [];
    src.traverse((o) => {
      if (!o.isMesh) return;
      // compressed models store positions/normals as normalized integers: unpack to floats before baking the transform
      const geo = new THREE.BufferGeometry();
      for (const [name, at] of Object.entries(o.geometry.attributes)) {
        if (at.array instanceof Float32Array && !at.normalized && !at.isInterleavedBufferAttribute) { geo.setAttribute(name, at.clone()); continue; }
        const f = new Float32Array(at.count * at.itemSize);
        for (let i = 0; i < at.count; i++) for (let c = 0; c < at.itemSize; c++) f[i * at.itemSize + c] = at.getComponent ? at.getComponent(i, c) : [at.getX(i), at.getY(i), at.getZ(i), at.getW(i)][c];
        geo.setAttribute(name, new THREE.BufferAttribute(f, at.itemSize));
      }
      if (o.geometry.index) geo.setIndex(o.geometry.index.clone());
      geo.applyMatrix4(o.matrixWorld);
      const mats = (Array.isArray(o.material) ? o.material : [o.material]).map((m0) => {
        const m = m0.clone();
        if (m.transparent || m.alphaTest > 0 || m.map?.format === THREE.RGBAFormat) { m.transparent = false; m.alphaTest = Math.max(m.alphaTest, 0.45); m.side = THREE.DoubleSide; }
        return m;
      });
      const im = new THREE.InstancedMesh(geo, mats.length === 1 ? mats[0] : mats, Math.max(1, n));
      im.count = n;
      im.castShadow = im.receiveShadow = true;
      im.frustumCulled = false;
      out.push(im);
    });
    return out;
  }
  /** On phones, skip the heavier vegetation variants (keeping at least the lightest one). */
  lightest(entries) {
    if (this.quality >= 1) return entries.map(([n]) => n);
    const light = entries.filter(([, m]) => m.tris <= 900);
    return (light.length ? light : entries.sort((a, b) => a[1].tris - b[1].tris).slice(0, 1)).map(([n]) => n);
  }
  /** Swap the procedural trees of each species for Sketchfab tree models once they've loaded. */
  upgradeTrees(lists) {
    for (let k = 0; k < this.treeMeshes.length; k++) {
      const names = this.lightest(Object.entries(MODELS).filter(([, m]) => m.kind === 'tree' && m.slot === k && m.maps.includes(this.theme.key)));
      if (!names.length || !lists[k].length) continue;
      Promise.all(names.map(loadModel)).then((srcs) => {
        if (this.disposed) return;
        const ok = srcs.filter(Boolean);
        if (!ok.length) return;
        const groups = ok.map(() => []), keep = this.theme.tex.procShare?.trees?.[k] || 0;
        lists[k].forEach((t, i) => {
          if (keep && ((i * 0.618) % 1) < keep) { t.mm = -1; return; } // this one stays procedural
          const g = i % ok.length; t.mm = g; t.mj = groups[g].length; groups[g].push(t);
        });
        const tm = this.treeMeshes[k];
        tm.models = ok.map((src, g) => this.instancedFrom(src, groups[g].length));
        tm.models.flat().forEach((im) => this.scene.add(im));
        for (const t of lists[k]) this.setTreeMatrix(t);
        if (!keep) tm.trunk.visible = tm.crown.visible = false;
      });
    }
  }
  /** Same for bushes: keep every bush where it is (camouflage spots), just change what it looks like. */
  upgradeBushes() {
    const src = this.bushMesh, n = src?.count || 0;
    const names = this.lightest(Object.entries(MODELS).filter(([, m]) => m.kind === 'bush' && m.maps.includes(this.theme.key)));
    if (!n || !names.length) return;
    Promise.all(names.map(loadModel)).then((srcs) => {
      if (this.disposed) return;
      const ok = srcs.filter(Boolean);
      if (!ok.length) return;
      // some maps keep part of the procedural bushes for variety: those are packed at the front of the original mesh
      const keep = this.theme.tex.procShare?.bushes || 0;
      const isProc = (j) => keep && ((j * 0.618) % 1) < keep;
      const counts = ok.map(() => 0);
      for (let j = 0; j < n; j++) if (!isProc(j)) counts[j % ok.length]++;
      const sets = ok.map((s, g) => this.instancedFrom(s, counts[g]));
      const m = new THREE.Matrix4(), next = ok.map(() => 0), procM = [];
      for (let j = 0; j < n; j++) {
        src.getMatrixAt(j, m);
        if (isProc(j)) { procM.push(m.clone()); continue; }
        const g = j % ok.length;
        for (const im of sets[g]) im.setMatrixAt(next[g], m);
        next[g]++;
      }
      sets.flat().forEach((im) => { im.instanceMatrix.needsUpdate = true; this.scene.add(im); });
      if (procM.length) { procM.forEach((pm, i) => src.setMatrixAt(i, pm)); src.count = procM.length; src.instanceMatrix.needsUpdate = true; }
      else src.visible = false;
    });
  }

  knockTree(t, dirX, dirZ) {
    if (t.fallen) return;
    t.fallen = true;
    // fall away from the vehicle: rotate about the horizontal axis perpendicular to travel
    t.axis.set(dirZ, 0, -dirX).normalize();
    t.fall = 0.001;
    (this.fallen ||= []).push(t);
  }
  buildSnowfall() {
    const n = 4500, pos = new Float32Array(n * 3);
    this.snowSpeed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos.set([(Math.random() - 0.5) * 160, Math.random() * 70, (Math.random() - 0.5) * 160], i * 3); this.snowSpeed[i] = 1.2 + Math.random() * 1.6; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.snow = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, map: new THREE.CanvasTexture(c), size: 0.14, transparent: true, opacity: 0.8, depthWrite: false }));
    this.snow.frustumCulled = false;
    this.scene.add(this.snow);
  }
  update(dt, cam) {
    if (this.snow && cam) {
      const p = this.snow.geometry.attributes.position, a = p.array, t = performance.now() / 1000;
      this.snow.position.set(Math.floor(cam.x / 160) * 160, 0, Math.floor(cam.z / 160) * 160);
      const ox = this.snow.position.x, oz = this.snow.position.z;
      for (let i = 0; i < p.count; i++) {
        let y = a[i * 3 + 1] - this.snowSpeed[i] * dt;
        if (y < cam.y - 30) y += 70;
        if (y > cam.y + 40) y -= 70;
        a[i * 3 + 1] = y;
        a[i * 3] += Math.sin(t * 0.7 + i) * 0.3 * dt + 0.4 * dt;
        // keep flakes in a box around the camera
        const wx = a[i * 3] + ox, wz = a[i * 3 + 2] + oz;
        if (wx - cam.x > 80) a[i * 3] -= 160; else if (wx - cam.x < -80) a[i * 3] += 160;
        if (wz - cam.z > 80) a[i * 3 + 2] -= 160; else if (wz - cam.z < -80) a[i * 3 + 2] += 160;
      }
      p.needsUpdate = true;
    }
    this.waterNormal.offset.x += dt * 0.012;
    this.waterNormal.offset.y += dt * 0.007;
    for (const c of this.clouds) { c.position.x += dt * 2.5; if (c.position.x > 1300) c.position.x = -1300; }
    for (const t of this.trees) if (t.fallen && t.fall < 1) { t.fall = Math.min(1, t.fall + dt * (0.6 + t.fall * 2.2)); this.setTreeMatrix(t); }
  }

  dispose() {
    this.parentScene.remove(this.root);
    this.root.traverse((o) => o.geometry?.dispose?.());
    this.disposed = true;
    this.terrainUniforms?.tLayers.value?.dispose();
    this.terrainUniforms?.tNormals.value?.dispose();
  }

  buildMinimap() {
    const size = 200, c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d'), img = g.createImageData(size, size);
    const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) * 0.85, ((n >> 8) & 255) * 0.85, (n & 255) * 0.85]; };
    const TG = this.theme.ground;
    const cols = { 0: rgb(TG.grass[0]), 4: rgb(TG.dry[0]), 1: rgb(TG.mud), 2: this.theme.water === 'ice' ? [190, 215, 230] : [44, 70, 80], 3: rgb(TG.rock[0]), 5: rgb(TG.road) };
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const wx = -MAP / 2 + (x / size) * MAP, wz = -MAP / 2 + (y / size) * MAP;
      const base = cols[this.groundAt(wx, wz)], sh = 0.75 + this.normalAt(wx, wz).x * 0.6 + (this.heightAt(wx, wz) - this.water) * 0.006;
      const i = (y * size + x) * 4;
      img.data[i] = base[0] * sh; img.data[i + 1] = base[1] * sh; img.data[i + 2] = base[2] * sh; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    g.fillStyle = this.theme.key === 'snow' ? 'rgba(40,60,45,0.6)' : 'rgba(30,40,24,0.55)';
    for (const t of this.trees) g.fillRect(((t.x + MAP / 2) / MAP) * size - 1, ((t.z + MAP / 2) / MAP) * size - 1, 2, 2);
    g.fillStyle = 'rgba(200,190,170,0.8)';
    for (const o of this.colliders) if (o.kind !== 'tree') g.fillRect(((o.x + MAP / 2) / MAP) * size - 1, ((o.z + MAP / 2) / MAP) * size - 1, 2, 2);
    this.minimap = c;
  }
}
