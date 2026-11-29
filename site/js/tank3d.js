import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const BG = 0x0c0e0c;
const AMBER = 0xffae1a;

// ---------------------------------------------------------------- procedural textures
function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function camoTexture() {
  const t = canvasTex(512, (g, S) => {
    g.fillStyle = '#4a5636';
    g.fillRect(0, 0, S, S);
    const blob = (col, n, rmin, rmax) => {
      g.fillStyle = col;
      for (let i = 0; i < n; i++) {
        const x = Math.random() * S, y = Math.random() * S, r = rmin + Math.random() * (rmax - rmin);
        for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
          g.beginPath();
          for (let k = 0; k < 10; k++) {
            const a = (k / 10) * Math.PI * 2, rr = r * (0.55 + Math.random() * 0.6);
            const px = x + ox + Math.cos(a) * rr * 1.5, py = y + oy + Math.sin(a) * rr;
            k ? g.lineTo(px, py) : g.moveTo(px, py);
          }
          g.closePath();
          g.fill();
        }
      }
    };
    blob('#5b4a32', 11, 35, 70);
    blob('#20241a', 10, 22, 50);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '210,200,170'},${Math.random() * 0.06})`;
      g.fillRect(Math.random() * S, Math.random() * S, 2, 2);
    }
    // dust gradient toward the bottom (applied through UVs on lower faces as general grime)
    const grd = g.createLinearGradient(0, 0, 0, S);
    grd.addColorStop(0, 'rgba(0,0,0,0)');
    grd.addColorStop(1, 'rgba(120,100,70,0.08)');
    g.fillStyle = grd;
    g.fillRect(0, 0, S, S);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const radialTex = (stops) => canvasTex(128, (g, S) => {
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  stops.forEach(([o, c]) => grd.addColorStop(o, c));
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
});

/** Box-projected UVs so the camouflage keeps one scale on every part. */
function boxUV(geo, scale = 0.28) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); }
    else if (ay >= az) { u = p.getX(i); v = p.getZ(i); }
    else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u * scale; uv[i * 2 + 1] = v * scale;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

// ---------------------------------------------------------------- the vehicle
function sideExtrude(points, depth, z0, opts = {}) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, ...opts });
  g.translate(0, 0, z0);
  return g;
}
function topExtrude(points, height, opts = {}) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, ...opts });
  g.rotateX(-Math.PI / 2);
  return g;
}
const cylX = (r1, r2, len, seg = 20) => new THREE.CylinderGeometry(r1, r2, len, seg).rotateZ(-Math.PI / 2);
const cylZ = (r, len, seg = 22) => new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);

/** A modern main battle tank: long low hull, wedge-armoured turret, 120 mm smoothbore. */
function buildMBT() {
  const camo = camoTexture();
  const M = {
    paint: new THREE.MeshStandardMaterial({ map: camo, roughness: 0.8, metalness: 0.22, envMapIntensity: 0.7 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1d1f1a, roughness: 0.9, metalness: 0.25 }),
    track: new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.95, metalness: 0.35 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x121212, roughness: 1 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x46493f, roughness: 0.45, metalness: 0.8 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x06141a, emissive: 0x1f9fbf, emissiveIntensity: 0.9, roughness: 0.2 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0x332a1a, emissive: 0xffc98a, emissiveIntensity: 1.1 }),
  };
  const panel = new THREE.LineBasicMaterial({ color: 0x0a0c08, transparent: true, opacity: 0.45 });

  const add = (geo, mat, parent, pos, { lines = mat === M.paint, uv = mat === M.paint } = {}) => {
    const g = uv ? boxUV(geo) : geo;
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    if (pos) m.position.set(...pos);
    if (lines) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), panel));
    parent.add(m);
    return m;
  };

  const root = new THREE.Group();
  const body = new THREE.Group(); // rocks on recoil
  root.add(body);

  // Hull: upper body over the tracks and a narrower belly
  add(sideExtrude([[-3.32, 0.64], [2.55, 0.64], [3.36, 0.98], [2.05, 1.36], [-3.05, 1.44], [-3.34, 1.16]], 3.44, -1.72), M.paint, body);
  add(sideExtrude([[-3.05, 0.22], [2.6, 0.22], [3.22, 0.66], [-3.25, 0.66]], 2.2, -1.1), M.paint, body);
  // Engine deck grilles, driver's periscopes, lights, tow hooks
  for (let i = 0; i < 7; i++) add(new THREE.BoxGeometry(0.1, 0.04, 1.9), M.dark, body, [-2.95 + i * 0.2, 1.46, 0], { lines: false });
  add(new THREE.BoxGeometry(0.22, 0.06, 0.5), M.glass, body, [1.98, 1.4, 0.55], { lines: false });
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.12, 0.12, 0.22), M.lamp, body, [2.86, 1.13, s * 1.4], { lines: false });
    add(new THREE.BoxGeometry(0.2, 0.12, 0.12), M.steel, body, [3.22, 0.62, s * 0.7], { lines: false });
  }

  // Running gear
  for (const s of [-1, 1]) {
    const outer = new THREE.Shape();
    outer.moveTo(-2.9, 0);
    outer.lineTo(2.78, 0);
    outer.absarc(2.78, 0.43, 0.43, -Math.PI / 2, Math.PI / 2, false);
    outer.lineTo(-2.9, 0.86);
    outer.absarc(-2.9, 0.43, 0.43, Math.PI / 2, Math.PI * 1.5, false);
    const hole = new THREE.Path();
    hole.moveTo(-2.9, 0.08);
    hole.absarc(-2.9, 0.43, 0.35, Math.PI * 1.5, Math.PI / 2, true);
    hole.lineTo(2.78, 0.78);
    hole.absarc(2.78, 0.43, 0.35, Math.PI / 2, -Math.PI / 2, true);
    hole.lineTo(-2.9, 0.08);
    outer.holes.push(hole);
    const tg = new THREE.ExtrudeGeometry(outer, { depth: 0.62, bevelEnabled: false, curveSegments: 14 });
    tg.translate(0, 0, s > 0 ? 1.12 : -1.74);
    add(tg, M.track, body, null, { lines: false, uv: false });
    // track pads on the top run
    for (let i = 0; i < 26; i++) add(new THREE.BoxGeometry(0.06, 0.03, 0.62), M.steel, body, [-2.8 + i * 0.215, 0.875, s * 1.43], { lines: false });
    for (let i = 0; i < 7; i++) {
      const x = -2.25 + i * 0.73;
      add(cylZ(0.34, 0.5), M.rubber, body, [x, 0.38, s * 1.43], { lines: false });
      add(cylZ(0.2, 0.52), M.paint, body, [x, 0.38, s * 1.43], { lines: false });
    }
    add(cylZ(0.37, 0.5, 12), M.steel, body, [-2.9, 0.45, s * 1.43], { lines: false }); // drive sprocket
    add(cylZ(0.33, 0.5, 20), M.steel, body, [2.78, 0.47, s * 1.43], { lines: false }); // idler
    for (const x of [-1.6, 0, 1.6]) add(cylZ(0.09, 0.4), M.steel, body, [x, 0.74, s * 1.43], { lines: false });
    // Side skirts: heavy armoured front segments, lighter rear ones
    for (let i = 0; i < 9; i++) {
      const heavy = i >= 6;
      const x0 = -3.2 + i * 0.7;
      add(new THREE.BoxGeometry(0.66, heavy ? 0.6 : 0.52, heavy ? 0.12 : 0.05), M.paint, body,
        [x0 + 0.33, heavy ? 0.84 : 0.88, s * (heavy ? 1.8 : 1.78)]);
    }
  }

  // Turret
  const turret = new THREE.Group();
  turret.position.set(0.25, 1.46, 0);
  body.add(turret);
  const bevel = { bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1 };
  add(topExtrude([[-2.3, -1.12], [0.95, -1.42], [1.25, -0.95], [1.25, 0.95], [0.95, 1.42], [-2.3, 1.12]], 0.68, bevel), M.paint, turret);
  // Arrowhead wedge armour
  for (const s of [-1, 1]) {
    const pts = s > 0 ? [[1.22, 0.4], [2.25, 0.46], [0.92, 1.5]] : [[1.22, -0.4], [0.92, -1.5], [2.25, -0.46]];
    const w = add(topExtrude(pts, 0.6, bevel), M.paint, turret);
    w.position.y = 0.06;
  }
  add(new THREE.BoxGeometry(0.46, 0.5, 0.74), M.paint, turret, [1.45, 0.36, 0]); // mantlet
  // Sights, hatches, remote weapon station, smoke dischargers, bustle basket, antennas
  const peri = new THREE.Group();
  peri.position.set(-0.55, 0.78, -0.62);
  turret.add(peri);
  add(new THREE.CylinderGeometry(0.16, 0.18, 0.28, 16), M.dark, peri, [0, 0.12, 0], { lines: false });
  const head = add(new THREE.BoxGeometry(0.34, 0.24, 0.3), M.paint, peri, [0, 0.38, 0]);
  add(new THREE.BoxGeometry(0.02, 0.12, 0.22), M.glass, head, [0.18, 0, 0], { lines: false });
  const gsight = add(new THREE.BoxGeometry(0.5, 0.26, 0.34), M.paint, turret, [0.85, 0.8, -0.98]);
  add(new THREE.BoxGeometry(0.02, 0.14, 0.24), M.glass, gsight, [0.26, 0, 0], { lines: false });
  for (const [x, z] of [[-0.35, 0.55], [-0.2, -0.15]]) add(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 20), M.paint, turret, [x, 0.72, z]);
  const rws = new THREE.Group();
  rws.position.set(-0.95, 0.75, 0.62);
  turret.add(rws);
  add(new THREE.CylinderGeometry(0.2, 0.22, 0.12, 14), M.dark, rws, [0, 0.06, 0], { lines: false });
  add(new THREE.BoxGeometry(0.45, 0.24, 0.3), M.paint, rws, [0.05, 0.25, 0]);
  add(cylX(0.025, 0.025, 0.8, 8), M.steel, rws, [0.62, 0.27, 0.06], { lines: false });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const tube = add(new THREE.CylinderGeometry(0.05, 0.05, 0.26, 10), M.dark, turret, [0.15 - i * 0.13, 0.62, s * 1.38], { lines: false });
      tube.rotation.set(s * 0.7, 0, -0.5);
    }
    const ant = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-2.05, 0.68, s * 0.95), new THREE.Vector3(-2.15, 2.5, s * 0.95)]),
      new THREE.LineBasicMaterial({ color: 0x222222 }),
    );
    turret.add(ant);
  }
  const basket = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.8, 0.42, 2.1)), new THREE.LineBasicMaterial({ color: 0x2a2c24 }));
  basket.position.set(-2.72, 0.32, 0);
  turret.add(basket);
  add(new THREE.BoxGeometry(0.7, 0.18, 1.9), M.dark, turret, [-2.7, 0.18, 0], { lines: false });

  // Gun: elevation pivot -> recoiling barrel group
  const gun = new THREE.Group();
  gun.position.set(1.55, 0.38, 0);
  turret.add(gun);
  const barrel = new THREE.Group();
  gun.add(barrel);
  add(cylX(0.115, 0.125, 1.7), M.paint, barrel, [0.95, 0, 0], { lines: false });
  add(cylX(0.165, 0.165, 0.62, 24), M.paint, barrel, [2.2, 0, 0], { lines: false });
  add(cylX(0.1, 0.11, 2.1), M.paint, barrel, [3.55, 0, 0], { lines: false });
  add(cylX(0.09, 0.1, 1.0), M.paint, barrel, [5.1, 0, 0], { lines: false });
  add(cylX(0.1, 0.1, 0.2), M.steel, barrel, [5.7, 0, 0], { lines: false });
  for (const x of [1.8, 2.52, 4.6]) add(cylX(0.13, 0.13, 0.05), M.dark, barrel, [x, 0, 0], { lines: false });
  add(new THREE.BoxGeometry(0.12, 0.08, 0.08), M.dark, barrel, [5.55, 0.13, 0], { lines: false });
  const muzzle = new THREE.Object3D();
  muzzle.position.set(5.82, 0, 0);
  barrel.add(muzzle);

  root.traverse((o) => { if (o.material?.envMapIntensity !== undefined && o.material !== M.paint) o.material.envMapIntensity = 0.6; });
  return { root, body, turret, gun, barrel, muzzle, peri: head, materials: M };
}

// ---------------------------------------------------------------- sound
let actx = null;
function cannonSound(volume = 0.8) {
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const t = actx.currentTime, sr = actx.sampleRate, len = Math.floor(sr * 1.8);
    const buf = actx.createBuffer(1, len, sr), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    const noise = actx.createBufferSource();
    noise.buffer = buf;
    const lp = actx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, t);
    lp.frequency.exponentialRampToValueAtTime(160, t + 1.2);
    const ng = actx.createGain();
    ng.gain.setValueAtTime(volume, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 1.7);
    noise.connect(lp).connect(ng).connect(actx.destination);
    const osc = actx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(90, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.45);
    const og = actx.createGain();
    og.gain.setValueAtTime(volume * 1.2, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    osc.connect(og).connect(actx.destination);
    noise.start(t);
    osc.start(t);
    osc.stop(t + 0.7);
  } catch { /* audio unavailable */ }
}

// ---------------------------------------------------------------- scene
/**
 * Mounts the interactive tank. Drag to rotate, point to aim the turret, click/tap to fire.
 * Returns { dispose, fire }.
 */
export function mountTank(container, { compact = false, interactive = true } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch {
    container.classList.add('no-webgl');
    return { dispose() {}, fire() {} };
  }
  const small = Math.min(innerWidth, innerHeight) < 700;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75));
  renderer.setClearColor(BG, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(BG, 20, 46);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(compact ? 32 : 30, 1, 0.1, 120);
  const camBase = new THREE.Vector3(10.5, 5.6, 12.5);
  const camPos = camBase.clone();
  const look = new THREE.Vector3(0.9, 1.2, 0);

  scene.add(new THREE.HemisphereLight(0xcfd8e8, 0x2a2214, 0.55));
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
  sun.position.set(7, 13, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xff9a3c, 1.4);
  rim.position.set(-9, 4, -7);
  scene.add(rim);

  // Ground + tactical overlay
  const groundFade = canvasTex(256, (g, S) => {
    const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    grd.addColorStop(0, '#fff'); grd.addColorStop(0.45, '#fff'); grd.addColorStop(1, '#000');
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
  });
  groundFade.colorSpace = THREE.NoColorSpace;
  const ground = new THREE.Mesh(new THREE.CircleGeometry(22, 64),
    new THREE.MeshStandardMaterial({ color: 0x1b1d18, roughness: 1, alphaMap: groundFade, transparent: true, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = new THREE.PolarGridHelper(14, 24, 7, 96, AMBER, AMBER);
  grid.material.transparent = true;
  grid.material.opacity = 0.1;
  grid.position.y = 0.005;
  scene.add(grid);
  const ringMat = new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.2, 5.26, 128, 1, 0, Math.PI * 1.6), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.01;
  scene.add(ring);

  const T = buildMBT();
  scene.add(T.root);
  T.gun.rotation.z = 0.03;

  // Effects
  const flashTex = radialTex([[0, 'rgba(255,255,240,1)'], [0.25, 'rgba(255,200,90,0.95)'], [0.6, 'rgba(255,110,20,0.35)'], [1, 'rgba(255,80,0,0)']]);
  const smokeTex = radialTex([[0, 'rgba(225,220,208,0.95)'], [0.45, 'rgba(170,166,156,0.55)'], [1, 'rgba(120,118,110,0)']]);
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  T.muzzle.add(flash);
  const coneMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.6, 16, 1, true).rotateZ(Math.PI / 2).translate(1.3, 0, 0), coneMat);
  T.muzzle.add(cone);
  const muzzleLight = new THREE.PointLight(0xffa040, 0, 30, 1.6);
  T.muzzle.add(muzzleLight);

  const particles = [];
  const spawn = (pos, vel, { size = 1, grow = 3, life = 2.2, color = 0xbdb6a8, opacity = 0.7 } = {}) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color, transparent: true, depthWrite: false, opacity }));
    s.position.copy(pos);
    s.scale.setScalar(size);
    scene.add(s);
    particles.push({ s, vel, life, max: life, size, grow, opacity });
  };
  const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const tracers = [];

  // HUD overlay
  const hud = document.createElement('div');
  hud.className = 'tank-hud';
  hud.innerHTML = `<div class="reticle"></div>
    <button class="sound-btn" type="button" aria-label="Toggle sound"></button>
    <div class="reload"><span>READY</span><i></i></div>
    <div class="stage-hint">${matchMedia('(pointer:fine)').matches ? 'AIM WITH MOUSE · CLICK TO FIRE · DRAG TO ROTATE' : 'TAP TO FIRE · DRAG TO ROTATE'}</div>`;
  if (interactive) container.appendChild(hud);
  const reloadBar = hud.querySelector('.reload i'), reloadLabel = hud.querySelector('.reload span'), soundBtn = hud.querySelector('.sound-btn');
  let soundOn = localStorage.getItem('ti:sound') !== '0';
  const drawSound = () => { soundBtn.textContent = soundOn ? '🔊' : '🔈'; soundBtn.classList.toggle('off', !soundOn); };
  drawSound();
  soundBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    soundOn = !soundOn;
    try { localStorage.setItem('ti:sound', soundOn ? '1' : '0'); } catch { /* ignore */ }
    drawSound();
  });
  soundBtn.addEventListener('pointerdown', (e) => e.stopPropagation());

  // Framing
  const resize = () => {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    const fit = Math.min(2.3, Math.max(1, 1.85 / camera.aspect));
    camPos.copy(camBase).multiplyScalar(fit);
    camera.position.copy(camPos);
    camera.updateProjectionMatrix();
  };

  let composer = null;
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.45, 0.82));
  composer.addPass(new OutputPass());
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  // ---------------------------------------------------------------- interaction
  const el = renderer.domElement;
  el.style.touchAction = 'pan-y';
  let yaw = -0.55, yawVel = 0, dragging = false, moved = 0, downX = 0, downY = 0, downT = 0, lastX = 0;
  let aimNDC = null, aimIdleSince = 0, pendingFire = 0;
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  const setAim = (e) => {
    const r = el.getBoundingClientRect();
    aimNDC = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    aimIdleSince = performance.now();
  };
  if (interactive) {
    el.addEventListener('pointerdown', (e) => {
      dragging = true; moved = 0; downX = lastX = e.clientX; downY = e.clientY; downT = performance.now();
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') setAim(e);
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      moved = Math.max(moved, Math.hypot(e.clientX - downX, e.clientY - downY));
      if (moved > 6) { yaw += dx * 0.01; yawVel = dx * 0.004; }
    });
    el.addEventListener('pointerup', (e) => {
      dragging = false;
      if (moved <= 6 && performance.now() - downT < 600) {
        setAim(e);
        pendingFire = performance.now();
      }
    });
    el.addEventListener('pointercancel', () => { dragging = false; });
    el.addEventListener('pointerleave', () => { if (!dragging) aimIdleSince = 0; });
  }

  // ---------------------------------------------------------------- firing
  const RELOAD = 2.2;
  let reloadLeft = 0, recoilT = 9, shake = 0;
  let pitch = 0, pitchV = 0, roll = 0, rollV = 0;
  const tmp = new THREE.Vector3(), dir = new THREE.Vector3();

  function fire() {
    if (reloadLeft > 0) return false;
    reloadLeft = RELOAD;
    recoilT = 0;
    shake = 1;
    const turretYaw = T.turret.rotation.y;
    pitchV += 0.45 * Math.cos(turretYaw);
    rollV += -0.45 * Math.sin(turretYaw);
    T.muzzle.getWorldPosition(tmp);
    dir.set(1, 0, 0).transformDirection(T.muzzle.matrixWorld).normalize();
    for (let i = 0; i < 28; i++) {
      const v = dir.clone().multiplyScalar(3 + Math.random() * 10).add(new THREE.Vector3((Math.random() - 0.5) * 2.5, Math.random() * 1.6, (Math.random() - 0.5) * 2.5));
      spawn(tmp.clone().addScaledVector(dir, Math.random() * 2), v, { size: 0.9 + Math.random() * 0.9, grow: 4 + Math.random() * 4, life: 2.4 + Math.random() * 2, opacity: 0.85, color: 0xd6d0c2 });
    }
    const side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    for (let i = 0; i < 10; i++) {
      const s = i % 2 ? 1 : -1;
      spawn(tmp.clone(), side.clone().multiplyScalar(s * (2 + Math.random() * 4)).addScaledVector(dir, 1 + Math.random() * 2), { size: 0.5, grow: 2.5, life: 1.2 + Math.random() });
    }
    // ground dust kicked up by the blast
    const g0 = new THREE.Vector3(tmp.x, 0.2, tmp.z);
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      spawn(g0.clone().add(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(Math.random() * 1.5)),
        new THREE.Vector3(Math.cos(a) * (2 + Math.random() * 3), 0.4 + Math.random() * 0.8, Math.sin(a) * (2 + Math.random() * 3)),
        { size: 1, grow: 4, life: 2 + Math.random(), color: 0x8a7a5c, opacity: 0.5 });
    }
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6).rotateZ(-Math.PI / 2), tracerMat);
    tr.position.copy(tmp);
    tr.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
    scene.add(tr);
    tracers.push({ m: tr, dir: dir.clone(), life: 0.45 });
    if (soundOn) cannonSound(0.7);
    return true;
  }

  // ---------------------------------------------------------------- loop
  let visible = true, raf = 0, last = performance.now(), disposed = false;
  const t0 = last;
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) loop(); });
  io.observe(container);
  const loop = () => { if (!disposed && !raf) raf = requestAnimationFrame(frame); };
  const shortest = (a) => Math.atan2(Math.sin(a), Math.cos(a));

  function frame(now) {
    raf = 0;
    if (disposed || !visible || document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = (now - t0) / 1000;

    if (!dragging) { yaw += yawVel; yawVel *= 0.93; if (Math.abs(yawVel) < 0.0004) yaw += dt * 0.08; }
    T.root.rotation.y = yaw;
    T.root.updateMatrixWorld();

    // Turret aims at the pointer on the ground, or scans when idle.
    let target = Math.sin(t * 0.35) * 0.6;
    const aiming = aimNDC && (now - aimIdleSince < 3500 || pendingFire);
    if (aiming) {
      ray.setFromCamera(aimNDC, camera);
      if (ray.ray.intersectPlane(plane, hit)) {
        const local = T.body.worldToLocal(hit.clone());
        target = Math.atan2(-local.z, local.x - T.turret.position.x);
      }
    }
    const diff = shortest(target - T.turret.rotation.y);
    const maxStep = (aiming ? 2.4 : 0.5) * dt;
    T.turret.rotation.y += Math.max(-maxStep, Math.min(maxStep, diff));
    if (pendingFire && (Math.abs(diff) < 0.05 || now - pendingFire > 900)) { pendingFire = 0; fire(); }

    // Recoil + suspension rock
    recoilT += dt;
    const k = recoilT < 0.05 ? recoilT / 0.05 : Math.max(0, 1 - (recoilT - 0.05) / 0.75) ** 2;
    T.barrel.position.x = -0.6 * k;
    pitchV += (-38 * pitch - 5 * pitchV) * dt;
    pitch += pitchV * dt;
    rollV += (-45 * roll - 6 * rollV) * dt;
    roll += rollV * dt;
    T.body.rotation.z = pitch * 0.12;
    T.body.rotation.x = roll * 0.12;
    T.body.position.y = Math.sin(t * 38) * 0.004; // engine idle

    const f = Math.max(0, 1 - recoilT / 0.18);
    flash.material.opacity = f;
    flash.scale.setScalar(0.5 + 3.2 * (1 - f) * (f > 0 ? 1 : 0) + f * 2.2);
    coneMat.opacity = f * 0.9;
    cone.scale.set(0.6 + f * 0.8, 0.6 + f, 0.6 + f);
    muzzleLight.intensity = 220 * f * f;

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { scene.remove(p.s); p.s.material.dispose(); particles.splice(i, 1); continue; }
      const a = 1 - p.life / p.max;
      p.s.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(1 - 2.2 * dt);
      p.vel.y += 0.35 * dt;
      p.s.scale.setScalar(p.size + p.grow * Math.sqrt(a));
      p.s.material.opacity = p.opacity * (1 - a) * Math.min(1, a * 12);
    }
    for (let i = tracers.length - 1; i >= 0; i--) {
      const tr = tracers[i];
      tr.life -= dt;
      tr.m.position.addScaledVector(tr.dir, 140 * dt);
      if (tr.life <= 0) { scene.remove(tr.m); tr.m.geometry.dispose(); tracers.splice(i, 1); }
    }

    if (reloadLeft > 0) reloadLeft = Math.max(0, reloadLeft - dt);
    if (interactive) {
      reloadBar.style.width = `${(1 - reloadLeft / RELOAD) * 100}%`;
      const ready = reloadLeft === 0;
      if (reloadLabel.dataset.r !== String(ready)) {
        reloadLabel.dataset.r = String(ready);
        reloadLabel.textContent = ready ? 'READY' : 'RELOADING';
        hud.classList.toggle('loading', !ready);
      }
    }

    T.peri.rotation.y = Math.sin(t * 0.6) * 1.2;
    ring.rotation.z = t * 0.15;
    ringMat.opacity = 0.25 + 0.12 * Math.sin(t * 2);

    shake *= Math.exp(-dt * 7);
    camera.position.set(
      camPos.x + (Math.random() - 0.5) * 0.35 * shake,
      camPos.y + (Math.random() - 0.5) * 0.35 * shake,
      camPos.z + (Math.random() - 0.5) * 0.35 * shake,
    );
    camera.lookAt(look);
    composer.render();
    loop();
  }
  document.addEventListener('visibilitychange', loop);
  loop();

  return {
    fire,
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', loop);
      scene.traverse((o) => {
        o.geometry?.dispose();
        const m = o.material;
        if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { x.map?.dispose(); x.dispose(); });
      });
      scene.environment?.dispose();
      pmrem.dispose();
      composer.dispose?.();
      renderer.dispose();
      el.remove();
      hud.remove();
    },
  };
}
