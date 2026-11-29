import * as THREE from 'three';

export const MAP = 420;          // metres, square
const N = 168;                   // terrain grid cells per side
const CELL = MAP / N;
export const SPAWN_PLAYER = new THREE.Vector2(0, 150);
export const SPAWN_ENEMY = new THREE.Vector2(0, -135);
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
  constructor(scene, { seed = 7, quality = 1 } = {}) {
    this.scene = scene;
    const rng = rngFrom(seed);
    this.rng = rng;
    const noise = makeNoise(rng);
    const fbm = (x, y, o) => { let s = 0, a = 1, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * noise(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return s / n; };
    this.fbm = fbm;

    // Height field
    const S = N + 1;
    const h = new Float32Array(S * S);
    this.riverZ = (x) => 55 * Math.sin(x * 0.011 + 0.6) + 18 * Math.sin(x * 0.027 + 2.1) - 8;
    let riverMin = Infinity;
    for (let iz = 0; iz < S; iz++) for (let ix = 0; ix < S; ix++) {
      const x = -MAP / 2 + ix * CELL, z = -MAP / 2 + iz * CELL;
      let y = fbm(x * 0.0065, z * 0.0065, 5) * 21;
      y += Math.abs(fbm(x * 0.021 + 50, z * 0.021 + 50, 3)) * 3.5;
      const dr = Math.abs(z - this.riverZ(x));
      y -= 7 * Math.exp(-((dr / 16) ** 2));
      for (const [sx, sz, base, r0, r1] of [[SPAWN_PLAYER.x, SPAWN_PLAYER.y, 4, 62, 22], [SPAWN_ENEMY.x, SPAWN_ENEMY.y, 5, 62, 22], [CAP.x, CAP.y, 3, 50, 24]]) {
        const k = smooth(r0, r1, Math.hypot(x - sx, z - sz));
        y = y * (1 - k) + base * k;
      }
      const edge = Math.max(Math.abs(x), Math.abs(z));
      y += smooth(MAP / 2 - 55, MAP / 2 - 4, edge) * 34;
      h[iz * S + ix] = y;
      if (dr < 5 && edge < MAP / 2 - 60) riverMin = Math.min(riverMin, y);
    }
    this.water = riverMin + 1.3;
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
      type[iz * S + ix] = t;
    }
    this.type = type;

    this.buildTerrainMesh();
    this.buildWater();
    this.buildSky();
    this.colliders = [];  // {x, z, r, kind, ref}
    this.blockers = [];   // meshes that stop shells and line of sight
    this.buildProps(quality);
    this.buildMinimap();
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
    const C = {
      grass: [new THREE.Color('#4b5a2c'), new THREE.Color('#66763a')],
      dry: [new THREE.Color('#7d7548'), new THREE.Color('#948a58')],
      mud: new THREE.Color('#4a3d2b'), bed: new THREE.Color('#3b3626'),
      rock: [new THREE.Color('#5f5b53'), new THREE.Color('#7a756b')],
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
        default: c.copy(C.rock[0]).lerp(C.rock[1], v);
      }
      c.multiplyScalar(0.85 + 0.3 * v);
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    // fine grain detail
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 2600; i++) { const s = 150 + Math.random() * 105; g.fillStyle = `rgb(${s},${s},${s})`; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(MAP / 6, MAP / 6);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 0.97, metalness: 0 }));
    this.terrain.receiveShadow = true;
    this.scene.add(this.terrain);
  }

  buildWater() {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(MAP, MAP).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x2b4650, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.78 }),
    );
    m.position.y = this.water;
    m.receiveShadow = true;
    this.waterMesh = m;
    this.scene.add(m);
  }

  buildSky() {
    const geo = new THREE.SphereGeometry(900, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color('#4d6276') }, mid: { value: new THREE.Color('#9a8f7a') }, bot: { value: new THREE.Color('#6d6252') }, sun: { value: new THREE.Vector3(-0.55, 0.32, 0.4).normalize() } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sun; varying vec3 vDir;
        void main(){ float y = vDir.y; vec3 c = y > 0.0 ? mix(mid, top, smoothstep(0.0, 0.55, y)) : mix(mid, bot, smoothstep(0.0, -0.2, y));
          float s = max(dot(vDir, sun), 0.0); c += vec3(1.0,0.75,0.45) * (pow(s, 600.0) * 3.0 + pow(s, 8.0) * 0.25);
          gl_FragColor = vec4(c, 1.0); }`,
    });
    this.sky = new THREE.Mesh(geo, mat);
    this.scene.add(this.sky);
  }

  buildProps(quality) {
    const rng = this.rng;
    const okSpot = (x, z, clear = 26) => {
      if (Math.abs(x) > MAP / 2 - 40 || Math.abs(z) > MAP / 2 - 40) return false;
      if (Math.hypot(x - SPAWN_PLAYER.x, z - SPAWN_PLAYER.y) < clear || Math.hypot(x - SPAWN_ENEMY.x, z - SPAWN_ENEMY.y) < clear) return false;
      if (Math.hypot(x - CAP.x, z - CAP.y) < CAP_R + 8) return false;
      const t = this.groundAt(x, z);
      return t !== 2 && t !== 1;
    };

    // Rocks
    const rockGeo = new THREE.IcosahedronGeometry(1, 1);
    const rp = rockGeo.attributes.position;
    for (let i = 0; i < rp.count; i++) { const k = 0.75 + rng() * 0.5; rp.setXYZ(i, rp.getX(i) * k, rp.getY(i) * k, rp.getZ(i) * k); }
    rockGeo.computeVertexNormals();
    const nRocks = 70;
    const rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x77716a, roughness: 0.92, flatShading: true }), nRocks);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    let placed = 0;
    for (let tries = 0; placed < nRocks && tries < 2000; tries++) {
      const x = (rng() - 0.5) * MAP, z = (rng() - 0.5) * MAP;
      if (!okSpot(x, z)) continue;
      const sc = 1.3 + rng() * rng() * 4.2;
      s.set(sc * (0.8 + rng() * 0.6), sc * (0.55 + rng() * 0.5), sc * (0.8 + rng() * 0.6));
      q.setFromEuler(new THREE.Euler(rng() * 0.6, rng() * 6.28, rng() * 0.6));
      p.set(x, this.heightAt(x, z) + s.y * 0.25, z);
      rocks.setMatrixAt(placed++, m4.compose(p, q, s));
      this.colliders.push({ x, z, r: Math.max(s.x, s.z) * 0.85, kind: 'rock' });
    }
    rocks.count = placed;
    rocks.castShadow = rocks.receiveShadow = true;
    this.scene.add(rocks);
    this.blockers.push(rocks);

    // Forest: instanced trunks and foliage, knockable
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 3.2, 6).translate(0, 1.6, 0);
    const leafGeo = new THREE.ConeGeometry(1.7, 5.2, 7).translate(0, 5.2, 0);
    const nTrees = Math.round(260 * quality);
    this.trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 1 }), nTrees);
    this.leaves = new THREE.InstancedMesh(leafGeo, new THREE.MeshStandardMaterial({ color: 0x33452a, roughness: 0.95, flatShading: true }), nTrees);
    this.trees = [];
    for (let tries = 0; this.trees.length < nTrees && tries < 6000; tries++) {
      const x = (rng() - 0.5) * MAP, z = (rng() - 0.5) * MAP;
      if (!okSpot(x, z, 30) || this.fbm(x * 0.012 + 3, z * 0.012 + 7, 2) < 0.05) continue;
      const t = { x, z, y: this.heightAt(x, z) - 0.2, s: 0.75 + rng() * 0.6, rot: rng() * 6.28, fallen: false, fall: 0, axis: new THREE.Vector3(1, 0, 0) };
      t.i = this.trees.length;
      this.trees.push(t);
      this.setTreeMatrix(t);
      const col = new THREE.Color().setHSL(0.24 + rng() * 0.06, 0.32, 0.18 + rng() * 0.1);
      this.leaves.setColorAt(t.i, col);
      this.colliders.push({ x, z, r: 0.55 * t.s, kind: 'tree', ref: t });
    }
    this.trunks.count = this.leaves.count = this.trees.length;
    for (const im of [this.trunks, this.leaves]) { im.castShadow = true; im.receiveShadow = true; this.scene.add(im); }

    // Ruined walls / houses for cover
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x8b8274, roughness: 0.95 });
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x7b5a45, roughness: 0.95 });
    for (let k = 0, tries = 0; k < 13 && tries < 400; tries++) {
      const cx = (rng() - 0.5) * (MAP - 120), cz = (rng() - 0.5) * (MAP - 140);
      if (!okSpot(cx, cz, 40)) continue;
      if (this.normalAt(cx, cz).y < 0.9) continue;
      k++;
      const yaw = rng() * Math.PI;
      const walls = rng() < 0.5 ? [[0, 0, 0], [0, 0, Math.PI / 2]] : [[0, 0, 0], [8, 0, 0], [4, -4, Math.PI / 2]];
      for (const [ox, oz, ry] of walls) {
        const len = 7 + rng() * 6, ht = 2.4 + rng() * 2.2;
        const wx = cx + Math.cos(yaw) * ox - Math.sin(yaw) * oz, wz = cz + Math.sin(yaw) * ox + Math.cos(yaw) * oz;
        const m = new THREE.Mesh(new THREE.BoxGeometry(len, ht, 0.8), rng() < 0.5 ? wallMat : brickMat);
        m.position.set(wx, this.heightAt(wx, wz) + ht / 2 - 0.4, wz);
        m.rotation.y = yaw + ry;
        m.castShadow = m.receiveShadow = true;
        this.scene.add(m);
        this.blockers.push(m);
        // broken top
        const chunk = new THREE.Mesh(new THREE.BoxGeometry(len * 0.4, 1, 0.8), m.material);
        chunk.position.set((rng() - 0.5) * len * 0.4, ht / 2 + 0.45, 0);
        chunk.rotation.z = (rng() - 0.5) * 0.3;
        m.add(chunk);
        const dir = new THREE.Vector2(Math.cos(-(yaw + ry)), Math.sin(-(yaw + ry)));
        for (let u = -len / 2 + 0.8; u <= len / 2 - 0.8; u += 1.4) this.colliders.push({ x: wx + dir.x * u, z: wz + dir.y * u, r: 0.9, kind: 'wall' });
      }
    }
  }

  setTreeMatrix(t) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, t.rot, 0));
    if (t.fall > 0) q.premultiply(new THREE.Quaternion().setFromAxisAngle(t.axis, t.fall * 1.45));
    m.compose(new THREE.Vector3(t.x, t.y, t.z), q, new THREE.Vector3(t.s, t.s, t.s));
    this.trunks.setMatrixAt(t.i, m);
    this.leaves.setMatrixAt(t.i, m);
    this.trunks.instanceMatrix.needsUpdate = this.leaves.instanceMatrix.needsUpdate = true;
  }
  knockTree(t, dirX, dirZ) {
    if (t.fallen) return;
    t.fallen = true;
    // fall away from the vehicle: rotate about the horizontal axis perpendicular to travel
    t.axis.set(dirZ, 0, -dirX).normalize();
    t.fall = 0.001;
  }
  update(dt) {
    for (const t of this.trees) if (t.fallen && t.fall < 1) { t.fall = Math.min(1, t.fall + dt * (0.6 + t.fall * 2.2)); this.setTreeMatrix(t); }
  }

  buildMinimap() {
    const size = 200, c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d'), img = g.createImageData(size, size);
    const cols = { 0: [74, 88, 44], 4: [118, 110, 70], 1: [70, 58, 40], 2: [44, 70, 80], 3: [96, 92, 84] };
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const wx = -MAP / 2 + (x / size) * MAP, wz = -MAP / 2 + (y / size) * MAP;
      const base = cols[this.groundAt(wx, wz)], sh = 0.75 + this.normalAt(wx, wz).x * 0.6 + (this.heightAt(wx, wz) - this.water) * 0.006;
      const i = (y * size + x) * 4;
      img.data[i] = base[0] * sh; img.data[i + 1] = base[1] * sh; img.data[i + 2] = base[2] * sh; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    g.fillStyle = 'rgba(30,40,24,0.55)';
    for (const t of this.trees) g.fillRect(((t.x + MAP / 2) / MAP) * size - 1, ((t.z + MAP / 2) / MAP) * size - 1, 2, 2);
    g.fillStyle = 'rgba(200,190,170,0.8)';
    for (const o of this.colliders) if (o.kind !== 'tree') g.fillRect(((o.x + MAP / 2) / MAP) * size - 1, ((o.z + MAP / 2) / MAP) * size - 1, 2, 2);
    this.minimap = c;
  }
}
