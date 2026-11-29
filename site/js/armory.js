import { $, $$, esc, fmt, roman, store, classInfo, classGlyph, nationName, CLASSES, clamp } from './util.js';
import { REGIONS, loadArmory, vehicleDetail, expectedValues, armoryCached } from './api.js';
import { radar } from './charts.js';
import { hydrate } from './fx.js';

// ---------------------------------------------------------------- stat catalogue
const d1 = (v) => fmt.d1(v), d2 = (v) => fmt.d2(v), n = (v) => fmt.n(v);
export const VSTATS = {
  dpm: { label: 'Damage per minute', unit: '', f: n, hi: true },
  dmg: { label: 'Alpha damage', unit: 'HP', f: n, hi: true },
  pen: { label: 'Penetration', unit: 'mm', f: n, hi: true },
  reload: { label: 'Reload time', unit: 's', f: d2, hi: false },
  aim: { label: 'Aiming time', unit: 's', f: d2, hi: false },
  disp: { label: 'Dispersion (100 m)', unit: 'm', f: d2, hi: false },
  hp: { label: 'Hit points', unit: 'HP', f: n, hi: true },
  hullF: { label: 'Hull front armour', unit: 'mm', f: n, hi: true },
  turF: { label: 'Turret front armour', unit: 'mm', f: n, hi: true },
  speed: { label: 'Top speed', unit: 'km/h', f: n, hi: true },
  back: { label: 'Reverse speed', unit: 'km/h', f: n, hi: true },
  pw: { label: 'Power-to-weight', unit: 'hp/t', f: d1, hi: true },
  trav: { label: 'Hull traverse', unit: '°/s', f: n, hi: true },
  ttrav: { label: 'Turret traverse', unit: '°/s', f: n, hi: true },
  view: { label: 'View range', unit: 'm', f: n, hi: true },
  signal: { label: 'Radio range', unit: 'm', f: n, hi: true },
};
const GROUPS = [
  ['Firepower', ['dpm', 'dmg', 'pen', 'reload', 'aim', 'disp']],
  ['Survivability', ['hp', 'hullF', 'turF']],
  ['Mobility', ['speed', 'back', 'pw', 'trav', 'ttrav']],
  ['Spotting', ['view', 'signal']],
];
const SORTS = { tier: 'Tier', name: 'Name', dpm: 'DPM', dmg: 'Alpha', pen: 'Pen', hp: 'HP', speed: 'Speed', view: 'View' };
const val = (v, k) => v.st?.[k] ?? null;

/** Share of `peers` this value beats (0..1), respecting whether higher or lower is better. */
function percentile(v, peers, k) {
  const x = val(v, k);
  const xs = peers.map((p) => val(p, k)).filter((y) => y != null);
  if (x == null || xs.length < 2) return null;
  const better = VSTATS[k].hi === false ? xs.filter((y) => y > x).length : xs.filter((y) => y < x).length;
  const equal = xs.filter((y) => y === x).length - 1;
  return clamp((better + equal / 2) / (xs.length - 1));
}
const pctColor = (p) => (p == null ? 'var(--dim)' : p >= 0.8 ? 'var(--lime)' : p >= 0.55 ? '#b4f03c' : p >= 0.35 ? 'var(--pri)' : '#ff6b5b');
const section = (title, sub = '', accent = 'var(--pri)') =>
  `<div class="section-title" style="--accent:${accent}"><div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div></div>`;

function loadingView(root, label) {
  root.innerHTML = `<div class="loading"><div class="stage"></div>
    <div class="blink">${esc(label)}</div><p class="muted" id="armProgress">Contacting Wargaming…</p>
    <div class="gbar in" style="width:min(320px,80%);margin-top:6px"><i id="armBar" style="--w:4%;--c:var(--pri)"></i></div></div>`;
}
function errorView(root, msg, retry) {
  root.innerHTML = `<div class="card error-card"><h3>SIGNAL LOST</h3><p>${esc(msg)}</p>
    <div class="actions"><button class="btn primary" id="errRetry">Retry</button></div></div>`;
  $('#errRetry', root).addEventListener('click', retry);
}
async function getArmory(root, mountStage) {
  let region = store.get('region', 'eu');
  if (!REGIONS[region]) region = 'eu';
  if (armoryCached(region)) {
    root.innerHTML = '<div class="loading"><div class="blink">LOADING</div></div>';
  } else {
    loadingView(root, 'LOADING ARMORY');
    mountStage?.($('.stage', root));
  }
  return loadArmory(region, (i, total) => {
    const p = $('#armProgress'), b = $('#armBar');
    if (p) p.textContent = `Downloading vehicle database · ${i}/${total}`;
    if (b) b.style.setProperty('--w', `${Math.max(4, (i / total) * 100)}%`);
  });
}

// ---------------------------------------------------------------- list
const state = { q: '', tier: 0, type: '', nation: '', kind: '', sort: 'tier', limit: 48 };

export async function renderArmory(root, mountStage) {
  let list;
  try {
    list = await getArmory(root, mountStage);
  } catch (e) {
    return errorView(root, e.message || 'Could not load the vehicle database.', () => renderArmory(root, mountStage));
  }
  if (!root.isConnected) return;
  const tierMax = {};
  for (const v of list) for (const k of ['dpm', 'pen', 'hp', 'dmg']) {
    const key = `${v.t}:${k}`;
    tierMax[key] = Math.max(tierMax[key] || 0, val(v, k) || 0);
  }
  const nations = [...new Set(list.map((v) => v.na))].sort((a, b) => nationName(a).localeCompare(nationName(b)));
  const tiersPresent = new Set(list.map((v) => v.t));
  const s = state;

  root.innerHTML = `
    <section class="armory-head">
      <div class="eyebrow">Tankopedia · ${list.length} vehicles</div>
      <h1 class="stencil">Armory</h1>
      <p class="lede">Every vehicle from tier I to XI: firepower, armour, mobility and how each one stacks up against its tier.</p>
    </section>
    <div class="toolbar">
      <label class="filter-input"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input id="aq" type="search" placeholder="Search vehicles… (e.g. Leopard, IS-7, Type 5)" value="${esc(s.q)}" autocomplete="off"></label>
      <div class="pills" id="akind">${[['', 'All'], ['tech', 'Tech tree'], ['prem', 'Premium']].map(([k, l]) => `<button class="pill ${s.kind === k ? 'on' : ''}" data-kind="${k}">${l}</button>`).join('')}</div>
      <div class="pills" id="atier"><button class="pill ${!s.tier ? 'on' : ''}" data-tier="0">All tiers</button>${
        Array.from({ length: 11 }, (_, i) => 11 - i).map((t) => `<button class="pill ${s.tier === t ? 'on' : ''} ${tiersPresent.has(t) ? '' : 'dim'}" data-tier="${t}">${roman(t)}</button>`).join('')}</div>
      <div class="pills" id="atype"><button class="pill ${!s.type ? 'on' : ''}" data-type="">All classes</button>${
        Object.entries(CLASSES).map(([k, c]) => `<button class="pill ${s.type === k ? 'on' : ''}" style="--c:${c.color}" data-type="${k}">${classGlyph(k, 12)} ${c.short}</button>`).join('')}</div>
      <div class="pills" id="anation"><button class="pill ${!s.nation ? 'on' : ''}" data-nation="">All nations</button>${
        nations.map((na) => `<button class="pill ${s.nation === na ? 'on' : ''}" data-nation="${esc(na)}">${esc(nationName(na))}</button>`).join('')}</div>
      <div class="pills" id="asort">${Object.entries(SORTS).map(([k, l]) => `<button class="pill ${s.sort === k ? 'on' : ''}" style="--c:var(--steel)" data-sort="${k}">↓ ${l}</button>`).join('')}</div>
    </div>
    <div class="count" id="acount"></div>
    <div class="tank-grid" id="agrid"></div>
    <button class="btn more-btn" id="amore" hidden>Show more</button>`;

  const stat = (v, k, label) => {
    const x = val(v, k), m = tierMax[`${v.t}:${k}`] || 1;
    return `<div class="tc-stat"><span>${label}</span><b>${x == null ? '—' : fmt.n(x)}</b>
      <div class="gbar"><i style="--w:${x == null ? 0 : (x / m) * 100}%;--c:${classInfo(v.y).color}"></i></div></div>`;
  };
  const card = (v, i) => `
    <a class="card tilt tcard reveal" href="#/armory/${v.id}" style="--accent:${classInfo(v.y).color};--d:${Math.min(i, 12) * 0.03}s">
      <div class="tc-top"><span class="tier-badge">${roman(v.t)}</span>${classGlyph(v.y, 14)}<span class="tc-nation">${esc(nationName(v.na))}</span>
        ${v.p ? '<span class="tag gold">Premium</span>' : ''}</div>
      <div class="tc-img">${v.b || v.i ? `<img loading="lazy" src="${esc(v.b || v.i)}" alt="" onerror="this.remove()">` : classGlyph(v.y, 40)}</div>
      <div class="tc-name">${esc(v.s)}</div>
      <div class="tc-stats">${stat(v, 'dmg', 'Alpha')}${stat(v, 'pen', 'Pen')}${stat(v, 'dpm', 'DPM')}${stat(v, 'hp', 'HP')}</div>
    </a>`;

  const draw = () => {
    const q = s.q.trim().toLowerCase();
    let l = list.filter((v) => (!s.tier || v.t === s.tier) && (!s.type || v.y === s.type) && (!s.nation || v.na === s.nation)
      && (!s.kind || (s.kind === 'prem' ? v.p : !v.p)) && (!q || v.n.toLowerCase().includes(q) || v.s.toLowerCase().includes(q)));
    if (s.sort === 'name') l = l.sort((a, b) => a.s.localeCompare(b.s));
    else if (s.sort === 'tier') l = l.sort((a, b) => b.t - a.t || a.s.localeCompare(b.s));
    else l = l.sort((a, b) => (val(b, s.sort) ?? -1) - (val(a, s.sort) ?? -1));
    $('#acount', root).textContent = `${l.length} vehicle${l.length === 1 ? '' : 's'}`;
    $('#agrid', root).innerHTML = l.length
      ? l.slice(0, s.limit).map(card).join('')
      : `<div class="card empty">${s.tier === 11 && !tiersPresent.has(11) ? "Wargaming's encyclopedia doesn't list any tier XI vehicles on this server yet." : 'No vehicles match these filters.'}</div>`;
    const more = $('#amore', root);
    more.hidden = l.length <= s.limit;
    more.textContent = `Show all ${l.length}`;
    hydrate($('#agrid', root));
  };
  const pick = (sel, attr, apply) => $(sel, root).addEventListener('click', (e) => {
    const b = e.target.closest(`[data-${attr}]`);
    if (!b) return;
    apply(b.dataset[attr]);
    $$('.pill', b.parentElement).forEach((x) => x.classList.toggle('on', x === b));
    s.limit = 48;
    draw();
  });
  pick('#akind', 'kind', (v) => (s.kind = v));
  pick('#atier', 'tier', (v) => (s.tier = +v));
  pick('#atype', 'type', (v) => (s.type = v));
  pick('#anation', 'nation', (v) => (s.nation = v));
  pick('#asort', 'sort', (v) => (s.sort = v));
  let t = 0;
  $('#aq', root).addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { s.q = e.target.value; s.limit = 48; draw(); }, 120); });
  $('#amore', root).addEventListener('click', () => { s.limit = 1e9; draw(); });
  draw();
  hydrate(root);
}

// ---------------------------------------------------------------- detail
const SHELLS = { ARMOR_PIERCING: 'AP', ARMOR_PIERCING_CR: 'APCR', HIGH_EXPLOSIVE: 'HE', HOLLOW_CHARGE: 'HEAT', ARMOR_PIERCING_HE: 'HESH' };

function armorSvg(armor) {
  const h = armor?.hull || {}, t = armor?.turret || {};
  const vals = [h.front, h.sides, h.rear, t.front, t.sides, t.rear].filter((x) => typeof x === 'number');
  if (!vals.length) return '<div class="empty">No armour data.</div>';
  const max = Math.max(...vals, 1);
  const col = (x) => {
    if (typeof x !== 'number') return '#3a3d36';
    const p = x / max;
    return p > 0.75 ? '#ff6b3d' : p > 0.5 ? '#ffae1a' : p > 0.25 ? '#c9b458' : '#7d8a74';
  };
  const lab = (x, y, v, anchor = 'middle') => `<text x="${x}" y="${y}" text-anchor="${anchor}" class="arm-val">${typeof v === 'number' ? v : '—'}</text>`;
  return `<svg viewBox="0 0 260 300" class="armor-svg" role="img" aria-label="Armour layout">
    <text x="130" y="14" text-anchor="middle" class="ax strong">FRONT</text>
    <rect x="70" y="40" width="120" height="230" rx="10" fill="#1a1c17" stroke="#2c2f27"/>
    <path d="M70 52 Q70 40 82 40 L178 40 Q190 40 190 52" fill="none" stroke="${col(h.front)}" stroke-width="9"/>
    <line x1="70" y1="60" x2="70" y2="258" stroke="${col(h.sides)}" stroke-width="9"/>
    <line x1="190" y1="60" x2="190" y2="258" stroke="${col(h.sides)}" stroke-width="9"/>
    <line x1="82" y1="270" x2="178" y2="270" stroke="${col(h.rear)}" stroke-width="9"/>
    <rect x="94" y="96" width="72" height="92" rx="18" fill="#24271f" stroke="#33372d"/>
    <path d="M96 116 Q96 96 116 96 L144 96 Q164 96 164 116" fill="none" stroke="${col(t.front)}" stroke-width="8"/>
    <line x1="96" y1="122" x2="96" y2="170" stroke="${col(t.sides)}" stroke-width="8"/>
    <line x1="164" y1="122" x2="164" y2="170" stroke="${col(t.sides)}" stroke-width="8"/>
    <line x1="114" y1="188" x2="146" y2="188" stroke="${col(t.rear)}" stroke-width="8"/>
    <rect x="127" y="22" width="6" height="74" fill="#3a3d36"/>
    ${lab(130, 34 + 0, '')}
    ${lab(212, 56, h.front, 'start')}<text x="212" y="44" class="ax">HULL F</text>
    ${lab(212, 160, h.sides, 'start')}<text x="212" y="148" class="ax">HULL S</text>
    ${lab(212, 272, h.rear, 'start')}<text x="212" y="260" class="ax">HULL R</text>
    ${lab(48, 112, t.front, 'end')}<text x="48" y="100" class="ax" text-anchor="end">TUR F</text>
    ${lab(48, 152, t.sides, 'end')}<text x="48" y="140" class="ax" text-anchor="end">TUR S</text>
    ${lab(48, 192, t.rear, 'end')}<text x="48" y="180" class="ax" text-anchor="end">TUR R</text>
  </svg>
  <div class="legend small"><span><i class="dot" style="background:#7d8a74;color:#7d8a74"></i>thin</span><span><i class="dot" style="background:#c9b458;color:#c9b458"></i>medium</span>
  <span><i class="dot" style="background:#ffae1a;color:#ffae1a"></i>heavy</span><span><i class="dot" style="background:#ff6b3d;color:#ff6b3d"></i>thickest</span></div>
  <p class="faint small" style="margin:6px 0 0">Nominal thickness in mm (stock configuration), not counting slope.</p>`;
}

export async function renderTank(root, id, mountStage) {
  let list;
  try {
    list = await getArmory(root, mountStage);
  } catch (e) {
    return errorView(root, e.message || 'Could not load the vehicle database.', () => renderTank(root, id, mountStage));
  }
  const v = list.find((x) => x.id === id);
  if (!root.isConnected) return;
  if (!v) return errorView(root, 'This vehicle is not in the encyclopedia.', () => { location.hash = '#/armory'; });
  const region = store.get('region', 'eu');
  const [detail, exp] = await Promise.all([
    vehicleDetail(REGIONS[region] ? region : 'eu', id).catch(() => null),
    expectedValues().catch(() => ({})),
  ]);
  if (!root.isConnected) return;
  document.title = `${v.s} · Tank Intel`;

  const ci = classInfo(v.y);
  const tierAll = list.filter((x) => x.t === v.t);
  let peers = tierAll.filter((x) => x.y === v.y);
  if (peers.length < 3) peers = tierAll;
  const peerLabel = peers === tierAll ? `tier ${roman(v.t)} vehicles` : `tier ${roman(v.t)} ${ci.label.toLowerCase()}s`;
  const avg = (k) => { const xs = peers.map((p) => val(p, k)).filter((x) => x != null); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };

  const mean = (arr) => { const xs = arr.filter((x) => x != null); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
  const P = (k) => percentile(v, tierAll, k);
  const axes = [
    ['Firepower', mean([P('dpm'), P('dmg'), P('pen')])],
    ['Accuracy', mean([P('aim'), P('disp')])],
    ['Survival', mean([P('hp'), P('hullF'), P('turF')])],
    ['Mobility', mean([P('speed'), P('pw'), P('trav')])],
    ['Spotting', mean([P('view'), P('signal')])],
  ].map(([l, x]) => [l, x ?? 0]);

  const key = [['dmg', 'Alpha'], ['pen', 'Pen'], ['dpm', 'DPM'], ['hp', 'HP'], ['view', 'View'], ['speed', 'Speed']];
  const ammo = Array.isArray(detail?.default_profile?.ammo) ? detail.default_profile.ammo : [];
  const ammoMax = { d: Math.max(1, ...ammo.map((a) => a.damage?.[1] ?? 0)), p: Math.max(1, ...ammo.map((a) => a.penetration?.[1] ?? 0)) };
  const e = exp[id];
  const nameOf = (tid) => list.find((x) => x.id === +tid);
  const prev = Object.keys(detail?.prices_xp || {}).map(nameOf).filter(Boolean);
  const next = Object.entries(detail?.next_tanks || {}).map(([tid, xp]) => [nameOf(tid), xp]).filter(([x]) => x);
  const similar = peers.filter((x) => x.id !== v.id)
    .map((x) => [x, Math.abs((val(x, 'dpm') || 0) - (val(v, 'dpm') || 0)) / 1000 + Math.abs((val(x, 'hp') || 0) - (val(v, 'hp') || 0)) / 400])
    .sort((a, b) => a[1] - b[1]).slice(0, 4).map(([x]) => x);

  const cmpRow = (k) => {
    const x = val(v, k);
    if (x == null) return '';
    const xs = peers.map((p) => val(p, k)).filter((y) => y != null);
    const lo = Math.min(...xs), hi = Math.max(...xs), a = avg(k);
    // Bars always grow toward "better": for lower-is-better stats the scale is flipped.
    const pos = (y) => (hi === lo ? 50 : ((VSTATS[k].hi === false ? hi - y : y - lo) / (hi - lo)) * 100);
    const p = percentile(v, peers, k);
    const rank = VSTATS[k].hi === false ? xs.filter((y) => y < x).length + 1 : xs.filter((y) => y > x).length + 1;
    const delta = a ? ((x - a) / a) * 100 : 0;
    const good = VSTATS[k].hi === false ? delta <= 0 : delta >= 0;
    return `<div class="cmp-row">
      <div class="cmp-label">${esc(VSTATS[k].label)}</div>
      <div class="cmp-val">${VSTATS[k].f(x)}<small> ${esc(VSTATS[k].unit)}</small></div>
      <div class="cmp-bar"><div class="gbar"><i style="--w:${Math.max(3, pos(x))}%;--c:${pctColor(p)}"></i>${a != null ? `<b style="left:${pos(a)}%" title="Average ${VSTATS[k].f(a)}"></b>` : ''}</div></div>
      <div class="cmp-meta"><span style="color:${good ? 'var(--lime)' : '#ff6b5b'}">${delta >= 0 ? '+' : '−'}${fmt.d1(Math.abs(delta))}%</span><span class="faint">#${rank}/${xs.length}</span></div>
    </div>`;
  };

  root.innerHTML = `
    <section class="card tank-hero reveal" style="--accent:${ci.color}">
      <div class="th-img">
        <div class="th-tier stencil">${roman(v.t)}</div>
        ${v.b || v.i ? `<img src="${esc(v.b || v.i)}" alt="${esc(v.n)}" onerror="this.remove()">` : classGlyph(v.y, 80)}
      </div>
      <div class="th-info">
        <div class="tc-top">${classGlyph(v.y, 16)}<span>${esc(ci.label)}</span><span class="faint">·</span><span>${esc(nationName(v.na))}</span>
          ${v.p ? '<span class="tag gold">Premium</span>' : '<span class="tag">Tech tree</span>'}${v.g ? '<span class="tag">Gift</span>' : ''}</div>
        <h1 class="stencil th-name">${esc(v.n)}</h1>
        ${detail?.description ? `<p class="th-desc">${esc(detail.description)}</p>` : ''}
        <div class="th-price">${v.pg ? `<span class="tag gold">${fmt.n(v.pg)} gold</span>` : ''}${v.pc ? `<span class="tag">${fmt.n(v.pc)} credits</span>` : ''}
          ${detail?.crew?.length ? `<span class="tag">${detail.crew.length} crew</span>` : ''}${val(v, 'weight') ? `<span class="tag">${fmt.d1(val(v, 'weight'))} t</span>` : ''}</div>
        <div class="th-keys">${key.map(([k, l]) => `<div><span>${l}</span><b data-count="${val(v, k) ?? ''}" data-fmt="n">${val(v, k) == null ? '—' : 0}</b></div>`).join('')}</div>
      </div>
    </section>

    <div class="two">
      <div>${section('Combat profile', `Percentile against all ${tierAll.length} tier ${roman(v.t)} vehicles`)}
        <div class="card tilt reveal" style="--accent:var(--pri);--tilt:.5"><div class="chart" id="tRadar"></div></div></div>
      <div>${section('Armour layout', 'Hull and turret, top view', 'var(--steel)')}
        <div class="card reveal" style="--accent:var(--steel)">${armorSvg(detail?.default_profile?.armor)}</div></div>
    </div>

    ${section(`Versus ${peerLabel}`, `${peers.length} vehicles · longer bar = better, tick marks the average`, ci.color)}
    <div class="card reveal cmp-card" style="--accent:${ci.color}">
      ${GROUPS.map(([g, ks]) => { const rows = ks.map(cmpRow).join(''); return rows ? `<div class="cmp-group"><div class="eyebrow">${g}</div>${rows}</div>` : ''; }).join('')}
    </div>

    <div class="two">
      <div>${section('Ammunition', 'Stock gun · average damage and penetration', 'var(--pri)')}
        <div class="card reveal">${ammo.length ? ammo.map((a, i) => `
          <div class="shell-row">
            <span class="shell-type">${esc(SHELLS[a.type] || a.type || '?')}</span>
            <div class="shell-bars">
              <div class="sb"><span>Damage</span><b>${fmt.n(a.damage?.[1] ?? 0)}</b><div class="gbar"><i style="--w:${((a.damage?.[1] ?? 0) / ammoMax.d) * 100}%;--c:var(--pri);--d:${i * 0.1}s"></i></div></div>
              <div class="sb"><span>Penetration</span><b>${fmt.n(a.penetration?.[1] ?? 0)} mm</b><div class="gbar"><i style="--w:${((a.penetration?.[1] ?? 0) / ammoMax.p) * 100}%;--c:#ff6b3d;--d:${i * 0.1}s"></i></div></div>
            </div>
          </div>`).join('') : '<div class="empty">No ammunition data.</div>'}
          ${val(v, 'cal') ? `<p class="faint small" style="margin:8px 0 0">${fmt.n(val(v, 'cal'))} mm gun · reload ${fmt.d2(val(v, 'reload') || 0)} s · aim ${fmt.d2(val(v, 'aim') || 0)} s</p>` : ''}
        </div></div>
      <div>${section('Community benchmark', 'WN8 expected values: what an average player achieves per battle', 'var(--lime)')}
        <div class="card reveal" style="--accent:var(--lime)">${e ? `<div class="records bench">
          <div class="mini"><span>Damage</span><b data-count="${e[0]}" data-fmt="n">0</b></div>
          <div class="mini"><span>Kills</span><b data-count="${e[1]}" data-fmt="d2">0</b></div>
          <div class="mini"><span>Spots</span><b data-count="${e[2]}" data-fmt="d2">0</b></div>
          <div class="mini"><span>Defence</span><b data-count="${e[3]}" data-fmt="d2">0</b></div>
          <div class="mini"><span>Win rate</span><b data-count="${e[4]}" data-fmt="pct">0</b></div></div>
          <p class="faint small" style="margin:10px 0 0">Server-wide averages per tank aren't available from Wargaming's public API, so these community reference values (from XVM) stand in.</p>`
          : '<div class="empty">No benchmark values for this vehicle yet.</div>'}</div></div>
    </div>

    ${prev.length || next.length ? `${section('Research line', '', 'var(--steel)')}
      <div class="card reveal research">
        ${prev.length ? `<div><div class="eyebrow">Researched from</div><div class="chips">${prev.map((x) => `<a class="pill" href="#/armory/${x.id}">${roman(x.t)} · ${esc(x.s)}</a>`).join('')}</div></div>` : ''}
        ${next.length ? `<div><div class="eyebrow">Leads to</div><div class="chips">${next.map(([x, xp]) => `<a class="pill" href="#/armory/${x.id}">${roman(x.t)} · ${esc(x.s)}${xp ? ` <span class="faint">${fmt.compact(xp)} XP</span>` : ''}</a>`).join('')}</div></div>` : ''}
      </div>` : ''}

    ${similar.length ? `${section('Similar vehicles', `Closest ${peerLabel} by damage output and hit points`, ci.color)}
      <div class="tank-grid small">${similar.map((x, i) => `<a class="card tilt tcard reveal" href="#/armory/${x.id}" style="--accent:${classInfo(x.y).color};--d:${i * 0.05}s">
        <div class="tc-top"><span class="tier-badge">${roman(x.t)}</span>${classGlyph(x.y, 14)}<span class="tc-nation">${esc(nationName(x.na))}</span></div>
        <div class="tc-img">${x.b || x.i ? `<img loading="lazy" src="${esc(x.b || x.i)}" alt="" onerror="this.remove()">` : ''}</div>
        <div class="tc-name">${esc(x.s)}</div></a>`).join('')}</div>` : ''}
    ${!detail ? '<p class="faint small">Some details could not be loaded from Wargaming.</p>' : ''}`;

  radar($('#tRadar', root), { axes, color: '#ffae1a' });
  hydrate(root);
}
