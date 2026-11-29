import { $$, fmt, prefersReducedMotion, clamp } from './util.js';
import { tween } from './charts.js';

// ---------------------------------------------------------------- living background
export function startBackground(canvas) {
  const ctx = canvas.getContext('2d');
  const embers = Array.from({ length: 46 }, () => ({
    x: Math.random(), y: Math.random(), s: 1 + Math.floor(Math.random() * 3), r: 0.7 + Math.random() * 2,
    seed: Math.random() * 6, warm: Math.random() < 0.4,
  }));
  let w = 0, h = 0, dpr = 1, mx = 0, my = 0;
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    w = innerWidth; h = innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
  };
  addEventListener('resize', resize);
  addEventListener('pointermove', (e) => { mx = e.clientX / w - 0.5; my = e.clientY / h - 0.5; }, { passive: true });
  resize();
  const blob = (x, y, r, c) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const reduced = prefersReducedMotion();
  const draw = (now) => {
    const t = now / 1000, ph = (t / 30) * Math.PI * 2, frac = (t / 30) % 1;
    const gx = mx + tiltState.x * 0.6, gy = my + tiltState.y * 0.6;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#070b14'; ctx.fillRect(0, 0, w, h);
    const m = Math.max(w, h);
    blob(w * (0.15 + 0.12 * Math.sin(ph)) - gx * 40, h * (0.15 + 0.06 * Math.cos(ph * 2)), m * 0.65, 'rgba(60,240,255,0.13)');
    blob(w * (0.88 + 0.08 * Math.cos(ph)) - gx * 60, h * (0.45 + 0.08 * Math.sin(ph)), m * 0.6, 'rgba(155,124,255,0.14)');
    blob(w * (0.5 + 0.2 * Math.sin(ph + 2)) - gx * 25, h * (1 + 0.04 * Math.cos(ph)), m * 0.6, 'rgba(255,181,71,0.08)');
    // perspective grid floor
    const hor = h * 0.66 + gy * 20, vpx = w / 2 - gx * 60;
    ctx.lineWidth = 1;
    const vg = ctx.createLinearGradient(0, hor, 0, h);
    vg.addColorStop(0, 'rgba(60,240,255,0)');
    vg.addColorStop(1, 'rgba(60,240,255,0.09)');
    ctx.strokeStyle = vg;
    ctx.beginPath();
    for (let i = -14; i <= 14; i++) { ctx.moveTo(vpx, hor); ctx.lineTo(w / 2 + i * w * 0.12, h); }
    ctx.stroke();
    for (let k = 0; k < 11; k++) {
      const z = Math.pow((k + ((frac * 14) % 1)) / 11, 2.2), y = hor + (h - hor) * z;
      ctx.strokeStyle = `rgba(60,240,255,${0.085 * z})`;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    // embers
    for (const e of embers) {
      const y = (((e.y - frac * e.s) % 1) + 1) % 1;
      const x = e.x * w + Math.sin(ph * 3 + e.seed) * 18 - gx * 20 * e.r;
      const a = clamp(0.15 + 0.5 * Math.sin(y * Math.PI), 0, 0.7);
      const c = e.warm ? '255,181,71' : '60,240,255';
      ctx.fillStyle = `rgba(${c},${a * 0.22})`; ctx.beginPath(); ctx.arc(x, y * h, e.r * 4, 0, 7); ctx.fill();
      ctx.fillStyle = `rgba(${c},${a})`; ctx.beginPath(); ctx.arc(x, y * h, e.r, 0, 7); ctx.fill();
    }
    const v = ctx.createRadialGradient(w / 2, h * 0.45, m * 0.2, w / 2, h * 0.45, m * 0.8);
    v.addColorStop(0, 'rgba(3,5,11,0)'); v.addColorStop(1, 'rgba(3,5,11,0.75)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
  };
  if (reduced) { draw(0); addEventListener('resize', () => draw(0)); return; }
  let last = 0;
  const loop = (now) => {
    requestAnimationFrame(loop);
    if (document.hidden || now - last < 32) return; // ~30 fps is plenty for a backdrop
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
