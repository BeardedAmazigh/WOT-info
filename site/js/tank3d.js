import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const BG = 0x070b14;

function extrudeSide(points, depth, z0) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  g.translate(0, 0, z0);
  return g;
}

/** Builds an original low-poly tank: armoured body + glowing hologram edges. */
function buildTank(color, accent) {
  const group = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({
    color: 0x0d1830, metalness: 0.7, roughness: 0.45, emissive: color, emissiveIntensity: 0.05,
    transparent: true, opacity: 0.9,
  });
  const dark = body.clone();
  dark.color = new THREE.Color(0x060b16);
  const edgeMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95 });
  const accentEdge = new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.95 });

  const add = (geo, mat = body, parent = group, edges = edgeMat, threshold = 20) => {
    const m = new THREE.Mesh(geo, mat);
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, threshold), edges));
    parent.add(m);
    return m;
  };

  // Hull (side profile extruded across the width)
  add(extrudeSide([[-2.8, 0.45], [2.35, 0.45], [3.0, 0.82], [1.75, 1.18], [-2.85, 1.18], [-3.0, 0.75]], 2.5, -1.25));
  // Engine deck grille
  for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.12, 0.04, 1.6), dark, group, edgeMat).position.set(-2.5 + i * 0.3, 1.2, 0);

  // Tracks, fenders and road wheels
  for (const side of [-1, 1]) {
    const z0 = side > 0 ? 1.25 : -1.78;
    add(extrudeSide([[-2.65, 0], [2.45, 0], [3.1, 0.55], [2.95, 0.8], [-3.1, 0.8], [-3.25, 0.5]], 0.53, z0), dark);
    add(new THREE.BoxGeometry(6.3, 0.06, 0.62), body, group, edgeMat).position.set(-0.05, 0.86, side * 1.52);
    for (const x of [-2.25, -1.35, -0.45, 0.45, 1.35, 2.2]) {
      const w = add(new THREE.CylinderGeometry(0.33, 0.33, 0.1, 18), dark, group, accentEdge, 30);
      w.rotation.x = Math.PI / 2;
      w.position.set(x, 0.38, side * 1.8);
    }
  }

  // Turret (top-view outline extruded upward)
  const turret = new THREE.Group();
  turret.position.set(-0.35, 1.18, 0);
  group.add(turret);
  const tShape = new THREE.Shape([[-1.55, -0.92], [0.35, -1.08], [1.12, -0.55], [1.12, 0.55], [0.35, 1.08], [-1.55, 0.92], [-1.8, 0]]
    .map(([x, y]) => new THREE.Vector2(x, y)));
  const tGeo = new THREE.ExtrudeGeometry(tShape, { depth: 0.62, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 1 });
  tGeo.rotateX(-Math.PI / 2);
  add(tGeo, body, turret);
  const cupola = add(new THREE.CylinderGeometry(0.3, 0.36, 0.26, 10), body, turret, accentEdge);
  cupola.position.set(-0.85, 0.85, 0.42);
  const antenna = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1.4, 0.7, -0.6), new THREE.Vector3(-1.55, 2.4, -0.6)]),
    accentEdge,
  );
  turret.add(antenna);
  add(new THREE.BoxGeometry(0.42, 0.5, 0.8), body, turret).position.set(1.25, 0.36, 0);

  // Gun on its own pivot so it can elevate
  const gun = new THREE.Group();
  gun.position.set(1.35, 0.38, 0);
  turret.add(gun);
  const barrel = add(new THREE.CylinderGeometry(0.075, 0.1, 3.4, 14), body, gun);
  barrel.rotation.z = -Math.PI / 2;
  barrel.position.x = 1.75;
  const fume = add(new THREE.CylinderGeometry(0.14, 0.14, 0.42, 12), body, gun);
  fume.rotation.z = -Math.PI / 2;
  fume.position.x = 2.0;
  const brake = add(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 8), body, gun, accentEdge);
  brake.rotation.z = -Math.PI / 2;
  brake.position.x = 3.55;

  group.userData = { turret, gun, edgeMat, accentEdge };
  return group;
}

/**
 * Mounts an interactive holographic tank into `container`. Drag to spin; follows the pointer on desktop.
 * Returns { dispose, setColor }.
 */
export function mountTank(container, { color = 0x3cf0ff, accent = 0xffb547, bloom = true, compact = false } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch {
    container.classList.add('no-webgl');
    return { dispose() {}, setColor() {} };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setClearColor(BG, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(BG, 14, 34);
  const camera = new THREE.PerspectiveCamera(compact ? 38 : 34, 1, 0.1, 100);
  const camBase = new THREE.Vector3(9.5, 4.6, 11.5);
  const camPos = camBase.clone();

  scene.add(new THREE.HemisphereLight(0x7fb8ff, 0x05060c, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 0.9);
  key.position.set(6, 10, 6);
  scene.add(key);
  const rim = new THREE.PointLight(color, 60, 25);
  rim.position.set(-5, 3, -4);
  scene.add(rim);
  const warm = new THREE.PointLight(accent, 25, 18);
  warm.position.set(5, 1.2, 5);
  scene.add(warm);

  const tank = buildTank(color, accent);
  scene.add(tank);

  // Floor: polar grid + glowing rings
  const grid = new THREE.PolarGridHelper(8, 16, 6, 64, color, color);
  grid.material.transparent = true;
  grid.material.opacity = 0.18;
  scene.add(grid);
  const rings = [];
  for (const r of [3.6, 5.2]) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(r, r + 0.04, 96),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.01;
    scene.add(m);
    rings.push(m);
  }
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(4.2, 64),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.06 }),
  );
  disc.rotation.x = -Math.PI / 2;
  scene.add(disc);

  // Scanning ring that sweeps up the hull
  const scan = new THREE.Mesh(
    new THREE.TorusGeometry(3.6, 0.025, 6, 96),
    new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.8 }),
  );
  scan.rotation.x = Math.PI / 2;
  scene.add(scan);

  // Rising sparks
  const N = 240;
  const pos = new Float32Array(N * 3);
  const speed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 7;
    pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = Math.random() * 6; pos[i * 3 + 2] = Math.sin(a) * r;
    speed[i] = 0.2 + Math.random() * 0.6;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sparks = new THREE.Points(pGeo, new THREE.PointsMaterial({ color, size: 0.06, transparent: true, opacity: 0.8 }));
  scene.add(sparks);

  let composer = null;
  if (bloom) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.7, 0.45, 0.22));
    composer.addPass(new OutputPass());
  }

  const resize = () => {
    const w = container.clientWidth || 1, h = container.clientHeight || 1;
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    // Pull back on narrow screens so the whole tank stays in frame.
    const fit = Math.max(1, 1.25 / camera.aspect);
    camPos.copy(camBase).multiplyScalar(Math.min(fit, 1.8));
    camera.position.copy(camPos);
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  // Interaction
  let yaw = 0.6, vel = 0, dragging = false, lastX = 0, px = 0, py = 0;
  const el = renderer.domElement;
  el.style.touchAction = 'pan-y';
  el.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', (e) => {
    if (dragging) { const dx = e.clientX - lastX; lastX = e.clientX; vel = dx * 0.004; yaw += dx * 0.01; }
  });
  const end = () => { dragging = false; };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  const onMove = (e) => { px = (e.clientX / innerWidth - 0.5) * 2; py = (e.clientY / innerHeight - 0.5) * 2; };
  window.addEventListener('pointermove', onMove, { passive: true });

  let visible = true, raf = 0, t0 = performance.now(), last = t0, disposed = false;
  const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) loop(); });
  io.observe(container);

  const { turret, gun, edgeMat } = tank.userData;
  function loop() {
    if (disposed || raf) return;
    raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    raf = 0;
    if (disposed || !visible || document.hidden) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = (now - t0) / 1000;
    if (!dragging) { yaw += 0.25 * dt + vel; vel *= 0.94; }
    tank.rotation.y = yaw;
    turret.rotation.y = Math.sin(t * 0.45) * 0.5;
    gun.rotation.z = 0.04 + Math.sin(t * 0.7) * 0.05;
    const sy = (t * 0.55) % 1;
    scan.position.y = sy * 2.6;
    scan.material.opacity = 0.8 * Math.sin(sy * Math.PI);
    scan.scale.setScalar(1 - sy * 0.25);
    rings.forEach((r, i) => (r.material.opacity = 0.35 + 0.25 * Math.sin(t * 1.5 + i)));
    edgeMat.opacity = 0.85 + Math.random() * 0.15;
    const p = pGeo.attributes.position.array;
    for (let i = 0; i < N; i++) { p[i * 3 + 1] += speed[i] * dt; if (p[i * 3 + 1] > 6) p[i * 3 + 1] = 0; }
    pGeo.attributes.position.needsUpdate = true;
    camera.position.x += (camPos.x + px * 1.4 - camera.position.x) * 0.04;
    camera.position.y += (camPos.y - py * 0.8 - camera.position.y) * 0.04;
    camera.lookAt(0, 1 - py * 0.2, 0);
    composer ? composer.render() : renderer.render(scene, camera);
    loop();
  }
  document.addEventListener('visibilitychange', loop);
  loop();

  return {
    dispose() {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', loop);
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
      composer?.dispose?.();
      renderer.dispose();
      el.remove();
    },
    setColor(hex) {
      const c = new THREE.Color(hex);
      edgeMat.color = c; rim.color = c; grid.material.color = c; sparks.material.color = c; disc.material.color = c;
      rings.forEach((r) => (r.material.color = c));
    },
  };
}
