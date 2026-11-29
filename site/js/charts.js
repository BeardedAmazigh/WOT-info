import { esc, easeOut, clamp, prefersReducedMotion } from './util.js';

let uid = 0;
const nextId = (p) => `${p}${++uid}`;

export function onVisible(el, cb, threshold = 0.15) {
  if (!('IntersectionObserver' in window)) return cb();
  const io = new IntersectionObserver((es) => {
    if (es.some((e) => e.isIntersecting)) { io.disconnect(); cb(); }
  }, { threshold });
  io.observe(el);
}

export function tween(ms, fn, delay = 0) {
  return new Promise((resolve) => {
    const t0 = performance.now() + delay;
    const step = (now) => {
      const p = clamp((now - t0) / ms);
      fn(easeOut(p));
      if (p < 1) requestAnimationFrame(step); else resolve();
    };
    requestAnimationFrame(step);
  });
}

/** Re-renders `render(progress, width)` into el while animating in, and again on resize. */
function mountChart(el, render, { duration = 1400, delay = 0 } = {}) {
  let w = Math.round(el.clientWidth) || 320;
  let p = prefersReducedMotion() ? 1 : 0;
  const draw = () => { el.innerHTML = render(p, w); };
  draw();
  if (p < 1) onVisible(el, () => tween(duration, (v) => { p = v; draw(); }, delay));
  new ResizeObserver(() => {
    const nw = Math.round(el.clientWidth);
    if (nw && Math.abs(nw - w) > 4) { w = nw; draw(); }
  }).observe(el);
}

const rad = (d) => (d * Math.PI) / 180;
const polar = (cx, cy, r, deg) => [cx + r * Math.cos(rad(deg)), cy + r * Math.sin(rad(deg))];
function arcPath(cx, cy, r, a0, a1) {
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

export function shade(hex, amt) {
  // amt < 0 darkens toward black, > 0 lightens toward white
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, a = Math.abs(amt);
  r = Math.round(r + (t - r) * a); g = Math.round(g + (t - g) * a); b = Math.round(b + (t - b) * a);
  return `rgb(${r},${g},${b})`;
}
export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) + (((pb >> s) & 255) - ((pa >> s) & 255)) * t);
  return '#' + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------- arc gauge
export function gauge(el, { fraction, text, label, color }) {
  const f = clamp(fraction);
  const gid = nextId('gg');
  mountChart(el, (p) => {
    const cx = 60, cy = 60, r = 44;
    const L = 2 * Math.PI * r * 0.75;
    const arc = arcPath(cx, cy, r, 135, 405);
    let ticks = '';
    for (let i = 0; i <= 36; i++) {
      const a = 135 + (270 * i) / 36, major = i % 6 === 0;
      const [x0, y0] = polar(cx, cy, 54, a), [x1, y1] = polar(cx, cy, major ? 49 : 51.5, a);
      ticks += `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="#fff" stroke-opacity="${major ? 0.35 : 0.13}" stroke-width="1"/>`;
    }
    const len = L * f * p;
    const [tx, ty] = polar(cx, cy, r, 135 + 270 * f * p);
    return `<svg viewBox="0 0 120 120" class="gauge" role="img" aria-label="${esc(label)} ${esc(text)}">
      <defs><linearGradient id="${gid}" x1="0" y1="1" x2="1" y2="0">
        <stop offset="0" stop-color="${color}" stop-opacity=".25"/><stop offset="1" stop-color="${color}"/></linearGradient></defs>
      ${ticks}
      <path d="${arc}" fill="none" stroke="#fff" stroke-opacity=".07" stroke-width="8" stroke-linecap="round"/>
      <path d="${arc}" fill="none" stroke="${color}" stroke-opacity=".2" stroke-width="17" stroke-linecap="round" stroke-dasharray="${len} ${L + 50}"/>
      <path d="${arc}" fill="none" stroke="url(#${gid})" stroke-width="8" stroke-linecap="round" stroke-dasharray="${len} ${L + 50}"/>
      <circle cx="${tx}" cy="${ty}" r="8" fill="${color}" fill-opacity=".35"/>
      <circle cx="${tx}" cy="${ty}" r="3.2" fill="#fff"/>
      <text x="60" y="62" class="g-val" text-anchor="middle">${esc(text)}</text>
      <text x="60" y="78" class="g-lab" text-anchor="middle">${esc(label.toUpperCase())}</text>
    </svg>`;
  }, { duration: 1600 });
}

// ---------------------------------------------------------------- radar
export function radar(el, { axes, color }) {
  mountChart(el, (p) => {
    const W = 340, H = 300, cx = W / 2, cy = H / 2 + 4, r = 104, n = axes.length;
    const pt = (i, f) => polar(cx, cy, r * f, -90 + (360 * i) / n);
    const poly = (fn) => axes.map((_, i) => pt(i, fn(i)).map((v) => v.toFixed(1)).join(',')).join(' ');
    let g = '';
    for (let k = 1; k <= 4; k++) g += `<polygon points="${poly(() => k / 4)}" fill="none" stroke="#fff" stroke-opacity="${k === 4 ? 0.22 : 0.08}"/>`;
    axes.forEach((_, i) => { const [x, y] = pt(i, 1); g += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#fff" stroke-opacity=".08"/>`; });
    const val = (i) => clamp(axes[i][1], 0.04, 1) * p;
    const shape = poly(val);
    let dots = '', labels = '';
    axes.forEach((a, i) => {
      const [x, y] = pt(i, val(i));
      dots += `<circle cx="${x}" cy="${y}" r="3.5" fill="#fff"/>`;
      const [lx, ly] = pt(i, 1.2);
      labels += `<text x="${lx}" y="${ly + 4}" text-anchor="middle" class="r-lab">${esc(a[0].toUpperCase())}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" class="radar">
      ${g}
      <polygon class="sonar" points="${poly(() => 1)}" fill="none" stroke="${color}" style="transform-origin:${cx}px ${cy}px"/>
      <polygon points="${shape}" fill="${color}" fill-opacity=".28" stroke="${color}" stroke-opacity=".35" stroke-width="9" stroke-linejoin="round"/>
      <polygon points="${shape}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>
      ${dots}${labels}
    </svg>`;
  }, { duration: 1500 });
}

// ---------------------------------------------------------------- area line chart
export function area(el, { values, labels, color, fmt = (v) => Math.round(v), height = 210 }) {
  const cid = nextId('ac'), gid = nextId('ag');
  mountChart(el, (p, W) => {
    if (!values.length) return '';
    const H = height, left = 42, right = W - 14, top = 16, bottom = H - 26;
    const lo0 = Math.min(...values), hi0 = Math.max(...values);
    const pad = Math.max((hi0 - lo0) * 0.18, Math.abs(hi0) * 0.02, 0.5);
    const lo = lo0 - pad, hi = hi0 + pad;
    const x = (i) => (values.length === 1 ? (left + right) / 2 : left + ((right - left) * i) / (values.length - 1));
    const y = (v) => bottom - ((bottom - top) * (v - lo)) / (hi - lo);
    let d = '';
    values.forEach((v, i) => {
      if (!i) d += `M${x(0)} ${y(v)}`;
      else { const m = (x(i - 1) + x(i)) / 2; d += ` C${m} ${y(values[i - 1])} ${m} ${y(v)} ${x(i)} ${y(v)}`; }
    });
    let grid = '';
    for (let k = 0; k <= 3; k++) {
      const v = lo + ((hi - lo) * k) / 3, yy = y(v);
      grid += `<line x1="${left}" x2="${right}" y1="${yy}" y2="${yy}" stroke="#fff" stroke-opacity=".07" stroke-dasharray="5 5"/>
        <text x="${left - 8}" y="${yy + 3}" text-anchor="end" class="ax">${esc(fmt(v))}</text>`;
    }
    const step = Math.max(1, Math.ceil(labels.length / Math.max(2, Math.floor(W / 70))));
    const xl = labels.map((l, i) => (i % step === 0 || i === labels.length - 1)
      ? `<text x="${x(i)}" y="${H - 6}" text-anchor="${labels.length > 1 && i === labels.length - 1 ? 'end' : i === 0 && labels.length > 1 ? 'start' : 'middle'}" class="ax">${esc(l)}</text>` : '').join('');
    const clipW = (right - left + 30) * p + left;
    const dots = values.map((v, i) => (x(i) <= clipW
      ? `<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="#070b14" stroke="${color}" stroke-width="2.5"><title>${esc(labels[i])}: ${esc(fmt(v))}</title></circle>` : '')).join('');
    return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="area">
      <defs>
        <clipPath id="${cid}"><rect x="0" y="0" width="${clipW}" height="${H}"/></clipPath>
        <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".45"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>
      </defs>
      ${grid}
      <g clip-path="url(#${cid})">
        <path d="${d} L${x(values.length - 1)} ${bottom} L${x(0)} ${bottom} Z" fill="url(#${gid})"/>
        <path d="${d}" fill="none" stroke="${color}" stroke-opacity=".25" stroke-width="10" stroke-linecap="round"/>
        <path d="${d}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/>
      </g>
      ${dots}${xl}
    </svg>`;
  }, { duration: 1700 });
}

// ---------------------------------------------------------------- isometric 3D bars
export function isoBars(el, { values, labels, colors, fmt, height = 230 }) {
  const f = fmt || ((v) => (v >= 1000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v)));
  mountChart(el, (p, W) => {
    const n = values.length;
    if (!n) return '';
    const H = height, max = Math.max(...values, 1);
    const slot = W / (n + 0.7), bw = Math.min(slot * 0.56, 46), dx = bw * 0.42, dy = -bw * 0.3;
    const base = H - 24, top = 34;
    let out = `<path d="M0 ${base} L${W - dx} ${base} L${W} ${base + dy} L${dx} ${base + dy} Z" fill="#fff" fill-opacity=".04"/>`;
    values.forEach((v, i) => {
      const local = clamp((p * (n + 5) - i) / 5);
      const e = easeOut(local);
      const h = ((base - top) * v) / max * e;
      const x = slot * 0.35 + i * slot + (slot - bw) / 2 - slot * 0.2;
      const yT = base - h, c = colors?.[i] || '#3cf0ff';
      const gid = `ib${uid}_${i}`;
      if (v > 0) {
        out += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${shade(c, -0.55)}"/></linearGradient></defs>
          <rect x="${x - 3}" y="${yT - 3}" width="${bw + 6}" height="${h + 3}" fill="${c}" fill-opacity=".1"/>
          <rect x="${x}" y="${yT}" width="${bw}" height="${h}" fill="url(#${gid})"/>
          <path d="M${x + bw} ${base} L${x + bw + dx} ${base + dy} L${x + bw + dx} ${yT + dy} L${x + bw} ${yT} Z" fill="${shade(c, -0.62)}"/>
          <path d="M${x} ${yT} L${x + bw} ${yT} L${x + bw + dx} ${yT + dy} L${x + dx} ${yT + dy} Z" fill="${shade(c, 0.35)}" stroke="#fff" stroke-opacity=".5"/>
          <title>${esc(labels[i])}: ${esc(f(v))}</title>`;
        if (e > 0.92) out += `<text x="${x + bw / 2 + dx / 2}" y="${yT + dy - 7}" text-anchor="middle" class="bar-val">${esc(f(v))}</text>`;
      }
      out += `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" class="ax strong">${esc(labels[i])}</text>`;
    });
    uid++;
    return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="iso">${out}</svg>`;
  }, { duration: 1900 });
}

// ---------------------------------------------------------------- 3D donut (slowly turning)
export function donut3d(el, { slices }) {
  const total = slices.reduce((a, s) => a + s.value, 0);
  if (!total) return;
  let p = prefersReducedMotion() ? 1 : 0, turn = 0, visible = false, raf = 0, last = 0;
  const draw = () => {
    const W = Math.round(el.clientWidth) || 320;
    const rx = Math.min(W * 0.4, 220), ry = rx * 0.48, stroke = rx * 0.3, depth = Math.max(10, ry * 0.32);
    const H = Math.round(ry * 2 + stroke + depth + 16), cx = W / 2, cy = ry + stroke / 2 + 6;
    const seg = (a0, a1, dy) => {
      const [x0, y0] = [cx + rx * Math.cos(rad(a0)), cy + dy + ry * Math.sin(rad(a0))];
      const [x1, y1] = [cx + rx * Math.cos(rad(a1)), cy + dy + ry * Math.sin(rad(a1))];
      return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${rx} ${ry} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    };
    let out = `<ellipse cx="${cx}" cy="${cy + depth + 4}" rx="${rx + stroke / 2}" ry="${ry + stroke / 2}" fill="#000" fill-opacity=".35" filter="blur(6px)"/>`;
    const layers = [];
    for (let d = Math.round(depth); d >= 1; d -= 2) layers.push(d);
    layers.push(0);
    for (const d of layers) {
      let a = -90 + turn;
      for (const s of slices) {
        const sw = Math.min(359.5, (360 * s.value * p) / total);
        if (sw > 1.5) {
          const col = d === 0 ? s.color : shade(s.color, -(0.35 + 0.35 * (d / depth)));
          out += `<path d="${seg(a + 0.8, a + sw - 0.8, d)}" fill="none" stroke="${col}" stroke-width="${stroke}"/>`;
        }
        a += sw;
      }
    }
    out += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="url(#dhl)" stroke-width="${stroke}" opacity="${p}"/>`;
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" class="donut">
      <defs><linearGradient id="dhl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>${out}</svg>`;
  };
  const frame = (now) => {
    raf = 0;
    if (!visible || !el.isConnected) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    turn = (turn + dt * 9) % 360;
    draw();
    raf = requestAnimationFrame(frame);
  };
  draw();
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && p < 1) tween(1700, (v) => (p = v));
    if (visible && !raf && !prefersReducedMotion()) { last = 0; raf = requestAnimationFrame(frame); }
  });
  io.observe(el);
}
