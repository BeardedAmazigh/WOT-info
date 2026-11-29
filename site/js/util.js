export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmt = {
  n: (v) => nf0.format(v || 0),
  d1: (v) => nf1.format(v || 0),
  d2: (v) => nf2.format(v || 0),
  pct: (v) => nf2.format(v || 0) + '%',
  pct1: (v) => nf1.format(v || 0) + '%',
  compact: (v) => (v >= 1e6 ? nf1.format(v / 1e6) + 'M' : v >= 1e4 ? nf1.format(v / 1e3) + 'k' : nf0.format(v)),
  signed: (v, f = nf2.format) => (v >= 0 ? '+' : '−') + f(Math.abs(v)),
};

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
export const roman = (t) => ROMAN[t] ?? String(t);

export function agoMs(ms) {
  if (!ms) return '—';
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
  if (s < 86400 * 365) return `${Math.floor(s / (86400 * 30))}mo ago`;
  return `${Math.floor(s / (86400 * 365))}y ago`;
}
export const ago = (sec) => agoMs(sec * 1000);
export const monthYear = (sec) =>
  sec ? new Date(sec * 1000).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '—';
export const dateShort = (ms) =>
  new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const dayShort = (ms) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

// ---------------------------------------------------------------- rating colours
const WN8_BANDS = [
  [300, '#b0233a', 'Beginner'],
  [450, '#ff4d4d', 'Basic'],
  [650, '#ff8a3d', 'Below average'],
  [900, '#ffd23f', 'Average'],
  [1200, '#b4f03c', 'Above average'],
  [1600, '#4cdb6a', 'Good'],
  [2000, '#3cc8ff', 'Very good'],
  [2450, '#4d8dff', 'Great'],
  [2900, '#9b7cff', 'Unicum'],
  [Infinity, '#d65cff', 'Super unicum'],
];
export const wn8Color = (v) => (v == null ? '#8a9bb8' : WN8_BANDS.find((b) => v < b[0])[1]);
export const wn8Name = (v) => (v == null ? 'Unrated' : WN8_BANDS.find((b) => v < b[0])[2]);

export function wrColor(wr) {
  if (wr < 46) return '#ff4d4d';
  if (wr < 48) return '#ff8a3d';
  if (wr < 50) return '#ffd23f';
  if (wr < 52) return '#b4f03c';
  if (wr < 54) return '#4cdb6a';
  if (wr < 56) return '#3cc8ff';
  if (wr < 60) return '#9b7cff';
  return '#d65cff';
}
export function ratioColor(r) {
  if (r < 0.8) return '#ff6b5b';
  if (r < 1.0) return '#ffd23f';
  if (r < 1.3) return '#7cff6b';
  if (r < 1.7) return '#3cc8ff';
  return '#d65cff';
}

export const CLASSES = {
  heavyTank: { label: 'Heavy', short: 'HT', color: '#ff6b5b' },
  mediumTank: { label: 'Medium', short: 'MT', color: '#ffb547' },
  lightTank: { label: 'Light', short: 'LT', color: '#7cff6b' },
  'AT-SPG': { label: 'Tank destroyer', short: 'TD', color: '#3cf0ff' },
  SPG: { label: 'Artillery', short: 'SPG', color: '#9b7cff' },
};
export const classInfo = (t) => CLASSES[t] ?? { label: 'Other', short: '?', color: '#8a9bb8' };

const NATIONS = { ussr: 'USSR', usa: 'USA', uk: 'UK', czech: 'Czechoslovakia', germany: 'Germany', france: 'France',
  china: 'China', japan: 'Japan', sweden: 'Sweden', poland: 'Poland', italy: 'Italy', intunion: 'International' };
export const nationName = (n) => NATIONS[n] ?? (n ? n[0].toUpperCase() + n.slice(1) : 'Other');

/** Small inline SVG class glyph (own design: chevrons / triangle / square). */
export function classGlyph(type, size = 14) {
  const c = classInfo(type).color;
  const chev = (y) => `<path d="M2 ${y} L7 ${y - 3.6} L12 ${y}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linejoin="round"/>`;
  let body;
  switch (type) {
    case 'lightTank': body = chev(9); break;
    case 'mediumTank': body = chev(7) + chev(11.5); break;
    case 'heavyTank': body = chev(5.5) + chev(9) + chev(12.5); break;
    case 'AT-SPG': body = `<path d="M2 3 H12 L7 12 Z" fill="${c}"/>`; break;
    case 'SPG': body = `<rect x="3" y="3" width="8" height="8" fill="${c}"/>`; break;
    default: body = `<circle cx="7" cy="7" r="4" fill="${c}"/>`;
  }
  return `<svg class="glyph" width="${size}" height="${size}" viewBox="0 0 14 14" aria-label="${esc(classInfo(type).label)}">${body}</svg>`;
}

export function mastery(level) {
  const m = { 4: ['ACE', 'm-ace'], 3: ['I', 'm-1'], 2: ['II', 'm-2'], 1: ['III', 'm-3'] }[level];
  return m ? `<span class="mastery ${m[1]}" title="Mastery badge">${m[0]}</span>` : '';
}

// ---------------------------------------------------------------- storage
export const store = {
  get(k, def = null) {
    try {
      const v = localStorage.getItem('ti:' + k);
      return v == null ? def : JSON.parse(v);
    } catch {
      return def;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('ti:' + k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  },
  remove(k) {
    try { localStorage.removeItem('ti:' + k); } catch { /* ignore */ }
  },
};

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const easeOut = (p) => 1 - Math.pow(1 - p, 3);
export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
