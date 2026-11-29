import { $$, fmt, prefersReducedMotion, clamp } from './util.js';
import { tween } from './charts.js';

// ---------------------------------------------------------------- living background: smoke, grid and fire ash
/** Pre-rendered glow sprite so hundreds of embers stay cheap to draw. */
function glowSprite(r, g, b) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const grd = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, `rgba(${r},${g},${b},1)`);
  grd.addColorStop(0.18, `rgba(${r},${g},${b},0.85)`);
  grd.addColorStop(0.45, `rgba(${r},${g},${b},0.22)`);
  grd.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = grd;
  x.fillRect(0, 0, 64, 64);
  return c;
}
// Heat ramp: white-hot -> yellow -> orange -> deep red
const HEAT = [[255, 246, 214], [255, 205, 110], [255, 140, 40], [235, 70, 20], [150, 35, 15]];
const heatRGB = (h) => {
  const f = clamp(1 - h) * (HEAT.length - 1), i = Math.min(HEAT.length - 2, Math.floor(f)), k = f - i;
  return HEAT[i].map((v, j) => Math.round(v + (HEAT[i + 1][j] - v) * k));
};

export function startBackground(canvas) {
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1, mx = 0, my = 0, px = -1e4, py = -1e4, pvx = 0, pvy = 0, lastMove = 0;
  const small = () => Math.min(innerWidth, innerHeight) < 700;
  const sprites = HEAT.map(([r, g, b]) => glowSprite(r, g, b));

  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    w = innerWidth; h = innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
  };
  addEventListener('resize', resize);
  addEventListener('pointermove', (e) => {
    const now = performance.now(), dt = Math.max(16, now - lastMove);
    if (px > -1e3) { pvx = ((e.clientX - px) / dt) * 16; pvy = ((e.clientY - py) / dt) * 16; }
    px = e.clientX; py = e.clientY; lastMove = now;
    mx = e.clientX / w - 0.5; my = e.clientY / h - 0.5;
  }, { passive: true });
  resize();

  // ---- particles
  const embers = [], ash = [], sparks = [];
  const newEmber = (spread = false) => ({
    x: Math.random() * w, y: spread ? Math.random() * h : h + 10 + Math.random() * 40,
    vx: (Math.random() - 0.5) * 12, vy: -(18 + Math.random() * 46),
    age: spread ? Math.random() * 6 : 0, life: 5 + Math.random() * 7,
    r: 0.9 + Math.random() * 2.2, seed: Math.random() * 1000, flick: 6 + Math.random() * 10,
  });
  const newAsh = (spread = false) => ({
    x: Math.random() * w, y: spread ? Math.random() * h : -10 - Math.random() * 40,
    vx: (Math.random() - 0.5) * 10, vy: 6 + Math.random() * 14,
    rot: Math.random() * 6.28, spin: (Math.random() - 0.5) * 2.4, size: 2.4 + Math.random() * 4.4,
    alpha: 0.3 + Math.random() * 0.35, burn: Math.random() < 0.35 ? Math.random() : 0, seed: Math.random() * 1000,
    shape: Array.from({ length: 5 }, (_, k) => 0.55 + Math.random() * 0.6),
  });
  const counts = () => (small() ? [55, 22] : [110, 40]);
  const [ne, na] = counts();
  for (let i = 0; i < ne; i++) embers.push(newEmber(true));
  for (let i = 0; i < na; i++) ash.push(newAsh(true));
  let nextBurst = 1.5;
  const burst = () => {
    const x0 = w * (0.1 + Math.random() * 0.8), y0 = h + 5, n = 8 + Math.floor(Math.random() * 10);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 0.9, sp = 260 + Math.random() * 360;
      sparks.push({ x: x0, y: y0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: 0.7 + Math.random() * 0.9 });
    }
  };

  // Cheap smooth turbulence for the rising heat
  const noise = (x, y, t) => Math.sin(x * 0.011 + t * 0.7) * Math.cos(y * 0.013 - t * 0.5) + 0.5 * Math.sin((x + y) * 0.021 + t * 1.3);

  const blob = (x, y, r, c) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const reduced = prefersReducedMotion();
  let lastT = 0;

  const draw = (now) => {
    const t = now / 1000, dt = lastT ? Math.min(0.05, t - lastT) : 0.016;
    lastT = t;
    const ph = (t / 30) * Math.PI * 2, frac = (t / 30) % 1;
    const gx = mx + tiltState.x * 0.6, gy = my + tiltState.y * 0.6;
    const wind = tiltState.x * 30 + Math.sin(t * 0.13) * 8;
    pvx *= 0.9; pvy *= 0.9;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#0c0e0c';
    ctx.fillRect(0, 0, w, h);
    const m = Math.max(w, h);
    blob(w * (0.15 + 0.12 * Math.sin(ph)) - gx * 40, h * (0.15 + 0.06 * Math.cos(ph * 2)), m * 0.65, 'rgba(255,174,26,0.07)');
    blob(w * (0.88 + 0.08 * Math.cos(ph)) - gx * 60, h * (0.45 + 0.08 * Math.sin(ph)), m * 0.6, 'rgba(110,130,140,0.10)');

    // perspective grid floor
    const hor = h * 0.66 + gy * 20, vpx = w / 2 - gx * 60;
    ctx.lineWidth = 1;
    const vg = ctx.createLinearGradient(0, hor, 0, h);
    vg.addColorStop(0, 'rgba(255,174,26,0)');
    vg.addColorStop(1, 'rgba(255,174,26,0.07)');
    ctx.strokeStyle = vg;
    ctx.beginPath();
    for (let i = -14; i <= 14; i++) { ctx.moveTo(vpx, hor); ctx.lineTo(w / 2 + i * w * 0.12, h); }
    ctx.stroke();
    for (let k = 0; k < 11; k++) {
      const z = Math.pow((k + ((frac * 14) % 1)) / 11, 2.2), y = hor + (h - hor) * z;
      ctx.strokeStyle = `rgba(255,174,26,${0.06 * z})`;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // fire glow along the bottom edge, flickering
    const fl = 0.75 + 0.15 * Math.sin(t * 7.3) + 0.1 * Math.sin(t * 13.1);
    const fg = ctx.createLinearGradient(0, h, 0, h * 0.55);
    fg.addColorStop(0, `rgba(255,90,20,${0.16 * fl})`);
    fg.addColorStop(0.35, `rgba(255,120,30,${0.05 * fl})`);
    fg.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, h * 0.55, w, h * 0.45);

    // ---- ash flakes (normal blending, drawn under the glowing embers)
    for (let i = ash.length - 1; i >= 0; i--) {
      const a = ash[i];
      if (!reduced) {
        const sway = Math.sin(t * 0.9 + a.seed) * 14;
        a.vx += ((wind + sway - a.vx) * 0.6) * dt;
        a.x += a.vx * dt; a.y += a.vy * dt; a.rot += a.spin * dt;
        const dx = a.x - px, dy = a.y - py, d2 = dx * dx + dy * dy;
        if (d2 < 140 * 140) { const f = (1 - Math.sqrt(d2) / 140) * 0.9; a.x += pvx * f; a.y += pvy * f; }
        if (a.y > h + 20 || a.x < -40 || a.x > w + 40) { ash[i] = newAsh(); continue; }
      }
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot);
      ctx.scale(1, 0.45 + 0.55 * Math.abs(Math.sin(a.rot * 1.3))); // tumbling flake
      ctx.beginPath();
      a.shape.forEach((r, k) => { const ang = (k / 5) * Math.PI * 2; ctx[k ? 'lineTo' : 'moveTo'](Math.cos(ang) * a.size * r, Math.sin(ang) * a.size * r); });
      ctx.closePath();
      ctx.fillStyle = `rgba(150,140,128,${a.alpha})`;
      ctx.fill();
      if (a.burn) {
        const glow = 0.35 + 0.35 * Math.sin(t * 5 + a.seed);
        ctx.strokeStyle = `rgba(255,${110 + 60 * glow | 0},40,${glow * a.burn})`;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      ctx.restore();
    }

    // ---- embers + sparks (additive light)
    ctx.globalCompositeOperation = 'lighter';
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i];
      if (!reduced) {
        e.age += dt;
        const n = noise(e.x, e.y, t + e.seed);
        e.vx += (n * 40 + wind - e.vx * 0.8) * dt;
        e.vy += (-6 - e.vy * 0.05) * dt;
        e.x += e.vx * dt; e.y += e.vy * dt;
        const dx = e.x - px, dy = e.y - py, d2 = dx * dx + dy * dy;
        if (d2 < 160 * 160) { const f = (1 - Math.sqrt(d2) / 160); e.vx += pvx * f * 3; e.vy += pvy * f * 3; }
        if (e.age > e.life || e.y < -30 || e.x < -60 || e.x > w + 60) { embers[i] = newEmber(); continue; }
      }
      const heat = 1 - e.age / e.life;                   // cools as it rises
      const flick = 0.65 + 0.35 * Math.sin(t * e.flick + e.seed);
      const fadeIn = Math.min(1, e.age * 2);
      if (heat < 0.18) {
        // burnt out: a fading grey speck of ash
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(140,130,120,${(heat / 0.18) * 0.45})`;
        ctx.fillRect(e.x, e.y, e.r * 1.2, e.r * 1.2);
        ctx.globalCompositeOperation = 'lighter';
        continue;
      }
      const idx = Math.min(sprites.length - 1, Math.floor((1 - heat) * sprites.length));
      const size = e.r * (10 + 9 * heat) * (0.8 + 0.2 * flick);
      ctx.globalAlpha = clamp(heat * 1.3) * flick * fadeIn;
      ctx.drawImage(sprites[idx], e.x - size / 2, e.y - size / 2, size, size);
      const [r, g, b] = heatRGB(heat);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 0.6, 0, 6.283); ctx.fill();
      // short heat trail
      ctx.strokeStyle = `rgba(${r},${g},${b},0.35)`;
      ctx.lineWidth = e.r * 0.8;
      ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x - e.vx * 0.06, e.y - e.vy * 0.06); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    if (!reduced) {
      nextBurst -= dt;
      if (nextBurst <= 0) { burst(); nextBurst = 2.5 + Math.random() * 4; }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.age += dt;
        if (s.age > s.life) { sparks.splice(i, 1); continue; }
        s.vy += 420 * dt; s.vx *= 1 - 0.8 * dt; s.vy *= 1 - 0.5 * dt;
        const ox = s.x, oy = s.y;
        s.x += s.vx * dt; s.y += s.vy * dt;
        const heat = 1 - s.age / s.life, [r, g, b] = heatRGB(heat * 0.9 + 0.1);
        ctx.strokeStyle = `rgba(${r},${g},${b},${heat})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(ox - s.vx * 0.03, oy - s.vy * 0.03); ctx.lineTo(s.x, s.y); ctx.stroke();
        ctx.globalAlpha = heat * 0.6;
        ctx.drawImage(sprites[1], s.x - 6, s.y - 6, 12, 12);
        ctx.globalAlpha = 1;
      }
    }
    ctx.globalCompositeOperation = 'source-over';

    const v = ctx.createRadialGradient(w / 2, h * 0.45, m * 0.2, w / 2, h * 0.45, m * 0.8);
    v.addColorStop(0, 'rgba(5,6,5,0)'); v.addColorStop(1, 'rgba(5,6,5,0.72)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
  };
  if (reduced) { draw(0); addEventListener('resize', () => draw(0)); return; }
  let last = 0;
  const loop = (now) => {
    requestAnimationFrame(loop);
    if (document.hidden) { lastT = 0; return; }
    if (now - last < (small() ? 32 : 16)) return; // 30 fps on phones, 60 on desktop
    last = now;
    draw(now);
  };
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- 3D tilt (pointer + device orientation)
const tiltState = { x: 0, y: 0 };

export function initTilt() {
  const root = document.documentElement;
  // Pointer: lean the card under the cursor/finger toward it.
  const onMove = (e) => {
    const card = e.target.closest?.('.tilt');
    $$('.tilt.tilting').forEach((c) => c !== card && reset(c));
    if (!card || e.pointerType === 'touch' && e.type === 'pointermove' && !e.pressure) return;
    const r = card.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    card.classList.add('tilting');
    card.style.setProperty('--ry', ((px - 0.5) * 10).toFixed(2));
    card.style.setProperty('--rx', ((0.5 - py) * 10).toFixed(2));
    card.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
    card.style.setProperty('--my', (py * 100).toFixed(1) + '%');
  };
  const reset = (c) => {
    c.classList.remove('tilting');
    c.style.setProperty('--rx', 0); c.style.setProperty('--ry', 0);
  };
  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerdown', onMove, { passive: true });
  document.addEventListener('pointerup', (e) => e.pointerType === 'touch' && $$('.tilt.tilting').forEach(reset));
  document.addEventListener('pointerleave', () => $$('.tilt.tilting').forEach(reset));

  // Device orientation: the whole UI floats with the phone.
  let base = null;
  const onOrient = (e) => {
    if (e.beta == null || e.gamma == null) return;
    if (!base) base = { b: e.beta, g: e.gamma };
    base.b += (e.beta - base.b) * 0.01;
    base.g += (e.gamma - base.g) * 0.01;
    const x = clamp((e.gamma - base.g) / 25, -1, 1), y = clamp((e.beta - base.b) / 25, -1, 1);
    tiltState.x += (x - tiltState.x) * 0.2;
    tiltState.y += (y - tiltState.y) * 0.2;
    root.style.setProperty('--gx', (tiltState.x * 6).toFixed(2));
    root.style.setProperty('--gy', (-tiltState.y * 6).toFixed(2));
    root.style.setProperty('--gmx', (50 + tiltState.x * 40).toFixed(1) + '%');
    root.style.setProperty('--gmy', (30 + tiltState.y * 40).toFixed(1) + '%');
  };
  if (prefersReducedMotion() || !('DeviceOrientationEvent' in window)) return;
  const DOE = window.DeviceOrientationEvent;
  if (typeof DOE.requestPermission === 'function') {
    // iOS: needs a user gesture before it will deliver events.
    const ask = () => {
      DOE.requestPermission().then((s) => s === 'granted' && addEventListener('deviceorientation', onOrient)).catch(() => {});
      removeEventListener('touchend', ask);
    };
    addEventListener('touchend', ask, { once: true });
  } else {
    addEventListener('deviceorientation', onOrient);
  }
}

// ---------------------------------------------------------------- reveal / count-up / bars
const FORMATS = { n: fmt.n, d1: fmt.d1, d2: fmt.d2, pct: fmt.pct, pct1: fmt.pct1 };

export function hydrate(root = document) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      const el = e.target;
      if (el.classList.contains('reveal')) el.classList.add('in');
      if (el.classList.contains('gbar')) requestAnimationFrame(() => el.classList.add('in'));
      if (el.dataset.count != null) countUp(el);
    }
  }, { threshold: 0.1 });
  $$('.reveal, .gbar, [data-count]', root).forEach((el) => io.observe(el));
}

function countUp(el) {
  const target = parseFloat(el.dataset.count);
  const f = FORMATS[el.dataset.fmt || 'n'] || fmt.n;
  const suffix = el.dataset.suffix || '';
  if (!isFinite(target) || prefersReducedMotion()) { el.textContent = (isFinite(target) ? f(target) : '—') + suffix; return; }
  tween(1300, (p) => { el.textContent = f(p >= 1 ? target : target * p) + suffix; });
}
