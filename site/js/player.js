import { $, $$, esc, fmt, roman, ago, agoMs, monthYear, dateShort, dayShort, wn8Color, wn8Name, wrColor, ratioColor,
  CLASSES, classInfo, classGlyph, mastery, nationName, clamp } from './util.js';
import { Stat, sumStats, wn8 } from './api.js';
import { gauge, radar, area, isoBars, donut3d, mix } from './charts.js';
import { hydrate } from './fx.js';

const TABS = [['overview', 'Overview'], ['garage', 'Garage'], ['analytics', 'Analytics'], ['pulse', 'Pulse']];

// ---------------------------------------------------------------- shared bits
const section = (title, sub = '', accent = 'var(--cyan)') =>
  `<div class="section-title" style="--accent:${accent}"><div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div></div>`;
const count = (v, f = 'n', suffix = '') => `<b data-count="${v ?? ''}" data-fmt="${f}" data-suffix="${suffix}">0</b>`;
const chip = (v) => `<span class="chip" style="--c:${wn8Color(v)}">${v == null ? '—' : fmt.n(v)}</span>`;
const gbar = (frac, color, d = 0) => `<div class="gbar"><i style="--w:${(clamp(frac) * 100).toFixed(1)}%;--c:${color};--d:${d}s"></i></div>`;
const mini = (label, value, color = '') => `<div class="mini"><span>${esc(label)}</span><b${color ? ` style="color:${color}"` : ''}>${value}</b></div>`;
let rid = 0;

export function emblem(rating, size = 120) {
  const c = wn8Color(rating);
  const id = `em${++rid}`;
  const hex = (r) => Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return `${(60 + Math.cos(a) * r).toFixed(1)},${(60 + Math.sin(a) * r).toFixed(1)}`;
  }).join(' ');
  let depth = '';
  for (let d = 7; d >= 1; d--) depth += `<polygon points="${hex(42)}" transform="translate(0 ${d * 1.3})" fill="${c}" fill-opacity=".09"/>`;
  return `<div class="emblem" style="--c:${c};--s:${size}px" title="WN8 ${rating == null ? 'unavailable' : Math.round(rating)}">
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <radialGradient id="${id}g"><stop offset="0" stop-color="${c}" stop-opacity=".55"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>
        <linearGradient id="${id}f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".6"/><stop offset=".5" stop-color="#03050b"/><stop offset="1" stop-color="${c}" stop-opacity=".4"/></linearGradient>
      </defs>
      <circle class="em-glow" cx="60" cy="60" r="62" fill="url(#${id}g)"/>
      ${depth}
      <polygon points="${hex(42)}" fill="url(#${id}f)" stroke="${c}" stroke-width="2.4"/>
      <polygon points="${hex(35)}" fill="none" stroke="${c}" stroke-opacity=".4"/>
      <circle class="em-ring" cx="60" cy="60" r="53" fill="none" stroke="${c}" stroke-width="1.6" stroke-dasharray="9 6" stroke-opacity=".85"/>
      <path class="em-arc" d="M60 3 A57 57 0 0 1 109.4 31.5" fill="none" stroke="#fff" stroke-width="2" stroke-opacity=".7" stroke-linecap="round"/>
    </svg>
    <div class="em-val">${rating == null ? '<b>—</b>' : count(rating)}<small>WN8</small></div>
  </div>`;
}

// ---------------------------------------------------------------- loading / error
export function renderLoading(root) {
  root.innerHTML = `<div class="loading"><div class="stage"></div>
    <div class="blink">ACQUIRING TARGET</div><p class="muted">Pulling the service record from Wargaming…</p></div>`;
}

export function renderError(root, message, retry, settings) {
  root.innerHTML = `<div class="card error-card"><h3>SIGNAL LOST</h3><p>${esc(message)}</p>
    <div class="actions">${settings ? '<button class="btn" id="errKey">Settings</button>' : ''}<button class="btn primary" id="errRetry">Retry</button></div></div>`;
  $('#errRetry', root).addEventListener('click', retry);
  if (settings) $('#errKey', root).addEventListener('click', settings);
}

// ---------------------------------------------------------------- page
export function renderPlayer(root, p, tab, onTab) {
  if (!TABS.some((t) => t[0] === tab)) tab = 'overview';
  const i = p.info, s = i.stats, c = wn8Color(p.wn8);
  const clan = p.clan ? `<div class="clan" style="color:${/^#[0-9a-f]{6}$/i.test(p.clan.color || '') ? p.clan.color : 'var(--amber)'}">[${esc(p.clan.tag)}] ${esc(p.clan.name)}</div>` : '';
  root.innerHTML = `
    <section class="card dossier reveal" style="--accent:${c};--wc:${c}">
      <svg class="dh-deco" viewBox="0 0 400 400" aria-hidden="true">
        ${[180, 150, 120, 90].map((r, k) => `<polygon points="${Array.from({ length: 6 }, (_, j) => { const a = (Math.PI / 3) * j; return `${(200 + Math.cos(a) * r).toFixed(1)},${(200 + Math.sin(a) * r).toFixed(1)}`; }).join(' ')}" fill="none" stroke="${c}" stroke-opacity="${0.08 + k * 0.05}" stroke-width="${k === 3 ? 2 : 1}" ${k % 2 ? 'stroke-dasharray="10 8"' : ''}/>`).join('')}
      </svg>
      <div class="dh-scan" aria-hidden="true"></div>
      <div class="dh-top">
        ${emblem(p.wn8, 150)}
        <div class="dh-id">
          ${clan}
          <h1 class="dh-nick stencil" style="--len:${Math.max(8, i.nickname.length)}">${esc(i.nickname)}</h1>
          <div class="rating-name" style="color:${c}">${esc(wn8Name(p.wn8))} · WN8 ${p.wn8 == null ? '—' : fmt.n(p.wn8)}</div>
        </div>
      </div>
      <div class="dh-tags">
            <span class="tag">${esc(p.region.toUpperCase())} server</span>
            <span class="tag">Enlisted ${esc(monthYear(i.createdAt))}</span>
            <span class="tag">Last battle ${esc(ago(i.lastBattle))}</span>
            ${p.clan ? `<span class="tag">Clan ${esc(p.clan.tag)}</span>` : ''}
          </div>
      <div class="dh-plates">
        ${[
          ['Battles', count(s.battles), Math.min(1, s.battles / 50000), 'var(--steel)', ''],
          ['Win rate', count(s.wr, 'pct'), (s.wr - 40) / 25, wrColor(s.wr), `style="color:${wrColor(s.wr)}"`],
          ['Avg damage', count(s.avgDmg), s.avgDmg / 3000, 'var(--amber)', 'style="color:var(--amber)"'],
          ['WG rating', i.globalRating ? count(i.globalRating) : '<b>—</b>', (i.globalRating || 0) / 12000, 'var(--violet)', ''],
          ['Avg XP', count(s.avgXp), s.avgXp / 1500, 'var(--cyan)', ''],
          ['Survival', count(s.survival, 'pct1'), s.survival / 60, 'var(--lime)', ''],
        ].map(([l, v, f, col, st], k) => `<div class="plate" ${st}><span>${l}</span>${v}${gbar(f, col, 0.2 + k * 0.08)}</div>`).join('')}
      </div>
    </section>
    <section class="card records-strip reveal" style="--accent:var(--amber);--d:.08s">
      <div class="eyebrow">Personal records</div>
      <div class="rs-cells">
        ${mini('Max damage', fmt.n(i.maxDamage), 'var(--amber)')}
        ${mini('Max kills', fmt.n(i.maxFrags))}
        ${mini('Max XP', fmt.n(i.maxXp))}
        ${mini('Vehicles played', fmt.n(p.tanks.length))}
        ${mini('Ace Tanker', fmt.n(p.tanks.filter((t) => t.mastery === 4).length), 'var(--amber)')}
        ${mini('K / D', fmt.d2(s.kd))}
      </div>
    </section>
    <section class="main-col">
      <nav class="tabs"><div class="pills" role="tablist">
        ${TABS.map(([k, l]) => `<button class="pill ${k === tab ? 'on' : ''}" data-tab="${k}" role="tab" aria-selected="${k === tab}">${l}</button>`).join('')}
      </div></nav>
      <div id="tabBody"></div>
    </section>`;

  const body = $('#tabBody', root);
  wireRows(body);
  const show = (t) => {
    tab = t;
    $$('.tabs .pill', root).forEach((b) => { b.classList.toggle('on', b.dataset.tab === t); b.setAttribute('aria-selected', b.dataset.tab === t); });
    ({ overview, garage, analytics, pulse })[t](body, p);
    hydrate(body);
    onTab(t);
  };
  $('.tabs', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (!b || b.dataset.tab === tab) return;
    show(b.dataset.tab);
    const top = $('.tabs', root).getBoundingClientRect().top + scrollY - 70;
    if (scrollY > top) scrollTo({ top, behavior: 'smooth' });
  });
  show(tab);
}

// ---------------------------------------------------------------- overview
function overview(el, p) {
  const s = p.info.stats, r = p.ratios;
  const total = Math.max(1, s.wins + s.draws + s.losses);
  const tiles = [
    ['Avg damage', s.avgDmg, 'n', 'var(--amber)'], ['Avg XP', s.avgXp, 'n', 'var(--cyan)'],
    ['Kills / battle', s.avgFrags, 'd2', 'var(--magenta)'], ['Spots / battle', s.avgSpots, 'd2', 'var(--lime)'],
    ['K / D', s.kd, 'd2', 'var(--violet)'], ['Damage ratio', s.dmgRatio, 'd2', 'var(--amber)'],
    ['Defense / battle', s.avgDef, 'd2', 'var(--cyan)'], ['Hit rate', s.hitRate, 'pct1', 'var(--magenta)'],
    ['Survival', s.survival, 'pct1', 'var(--lime)'], ['Total XP', s.xp, 'n', 'var(--violet)'],
  ];
  const recent = [...p.tanks].sort((a, b) => b.lastBattle - a.lastBattle).slice(0, 5).filter((t) => t.lastBattle);
  el.innerHTML = `
    ${section('Combat gauges', 'Career, random battles')}
    <div class="card tilt reveal" style="--tilt:.6">
      <div class="gauges"><div class="chart" id="g1"></div><div class="chart" id="g2"></div><div class="chart" id="g3"></div></div>
      <div class="wdl gbar-like" id="wdl" style="margin-top:14px">
        <i style="--w:${(s.wins / total) * 100}%;background:var(--win);box-shadow:0 0 14px var(--win)"></i>
        <i style="--w:${(s.draws / total) * 100}%;background:var(--dim)"></i>
        <i style="--w:${(s.losses / total) * 100}%;background:var(--loss)"></i>
      </div>
      <div class="legend">
        <span><i class="dot" style="background:var(--win);color:var(--win)"></i>${fmt.n(s.wins)} wins</span>
        <span><i class="dot" style="background:var(--dim);color:var(--dim)"></i>${fmt.n(s.draws)} draws</span>
        <span><i class="dot" style="background:var(--loss);color:var(--loss)"></i>${fmt.n(s.losses)} losses</span>
      </div>
    </div>
    ${section('Service record', '', 'var(--amber)')}
    <div class="grid tiles">
      ${tiles.map(([l, v, f, a], i) => `<div class="card tilt tile reveal" style="--accent:${a};--d:${i * 0.04}s"><span>${l}</span>${count(v, f)}</div>`).join('')}
    </div>
    <div class="two">
      <div>
        ${section('Combat DNA', r ? 'Versus expected values in the same vehicles' : 'Per-battle profile', 'var(--violet)')}
        <div class="card tilt reveal" style="--accent:var(--violet);--tilt:.6">
          <div class="chart" id="radar"></div>
          ${r ? `<div class="ratios">
            ${mini('Damage', fmt.d2(r.damage), ratioColor(r.damage))}${mini('Kills', fmt.d2(r.frags), ratioColor(r.frags))}
            ${mini('Spots', fmt.d2(r.spots), ratioColor(r.spots))}${mini('Defense', fmt.d2(r.def), ratioColor(r.def))}
            ${mini('Wins', fmt.d2(r.win), ratioColor(r.win))}</div>
            <p class="faint small" style="text-align:center;margin:8px 0 0">1.00 = the average player in the same tanks</p>` : ''}
        </div>
      </div>
      <div>
        ${section('Recent deployments', 'Most recently played vehicles', 'var(--lime)')}
        <div class="vlist">${recent.length ? recent.map((t, i) => vehicleRow(t, i, true)).join('') : '<div class="card empty">No recent battles.</div>'}</div>
      </div>
    </div>`;
  gauge($('#g1', el), { fraction: (s.wr - 40) / 25, text: fmt.pct(s.wr), label: 'Win rate', color: wrColor(s.wr) });
  gauge($('#g2', el), { fraction: (s.survival - 10) / 50, text: fmt.pct1(s.survival), label: 'Survival', color: '#7cff6b' });
  gauge($('#g3', el), { fraction: (s.hitRate - 40) / 55, text: fmt.pct1(s.hitRate), label: 'Hit rate', color: '#ffb547' });
  const wdl = $('#wdl', el);
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { wdl.classList.add('in'); o.disconnect(); } }).observe(wdl);
  const axes = r ? [
    ['Damage', r.damage / 2], ['Kills', r.frags / 2], ['Spotting', r.spots / 2],
    ['Defense', r.def / 2], ['Wins', (r.win - 0.8) / 0.4], ['Survival', s.survival / 60],
  ] : [
    ['Damage', s.avgDmg / 2500], ['Kills', s.avgFrags / 1.6], ['Spotting', s.avgSpots / 2],
    ['Defense', s.avgDef / 1.5], ['Wins', (s.wr - 40) / 25], ['Survival', s.survival / 60],
  ];
  radar($('#radar', el), { axes, color: '#9b7cff' });
}

// ---------------------------------------------------------------- vehicle rows (shared)
function vehicleRow(t, i, showAgo = false) {
  const s = t.stats, ci = classInfo(t.type), v = t.vehicle;
  return `<div class="card tilt vrow reveal" style="--accent:${ci.color};--d:${Math.min(i, 10) * 0.035}s" tabindex="0">
    <div class="vmain">
      <div class="vimg">${v?.big || v?.icon ? `<img loading="lazy" src="${esc(v.big || v.icon)}" alt="" onerror="this.remove()">` : classGlyph(t.type, 26)}</div>
      <div class="vname"><span class="tier">${roman(t.tier)}</span>${classGlyph(t.type)}<strong class="${v?.premium ? 'prem' : ''}">${esc(t.name)}${v?.premium ? ' ★' : ''}</strong></div>
      <div class="vstats"><span>${fmt.n(s.battles)} btl</span><span style="color:${wrColor(s.wr)}">${fmt.pct(s.wr)}</span><span>${fmt.n(s.avgDmg)} dmg</span>${showAgo ? `<span class="faint">${esc(ago(t.lastBattle))}</span>` : ''}</div>
      <div class="vcell">${fmt.n(s.battles)}</div>
      <div class="vcell" style="color:${wrColor(s.wr)}">${fmt.pct(s.wr)}</div>
      <div class="vcell" style="color:var(--amber)">${fmt.n(s.avgDmg)}</div>
      <div class="vcell">${showAgo ? esc(ago(t.lastBattle)) : fmt.n(s.avgXp)}</div>
      <div class="vcell">${chip(t.wn8)}</div>
      <div class="vwn8">${chip(t.wn8)}${mastery(t.mastery)}</div>
    </div>
    <div class="vbar">${gbar((s.wr - 35) / 35, wrColor(s.wr), Math.min(i, 10) * 0.03)}</div>
    <div class="vdetail">
      ${mini('Avg XP', fmt.n(s.avgXp))}${mini('Kills', fmt.d2(s.avgFrags))}${mini('Spots', fmt.d2(s.avgSpots))}${mini('K/D', fmt.d2(s.kd))}
      ${mini('Survival', fmt.pct1(s.survival))}${mini('Hit rate', s.shots ? fmt.pct1(s.hitRate) : '—')}${mini('Dmg ratio', s.damage_received ? fmt.d2(s.dmgRatio) : '—')}${mini('Last', esc(ago(t.lastBattle)))}
      <div class="full">${esc(ci.label)} · ${esc(nationName(t.nation))}${v?.name && v.name !== t.name ? ' · ' + esc(v.name) : ''}</div>
    </div>
  </div>`;
}

function wireRows(el) {
  el.addEventListener('click', (e) => {
    const row = e.target.closest('.vrow');
    if (row) row.classList.toggle('open');
  });
  el.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList?.contains('vrow')) { e.preventDefault(); e.target.classList.toggle('open'); }
  });
}

// ---------------------------------------------------------------- garage
const SORTS = {
  battles: ['Battles', (t) => t.stats.battles],
  wr: ['Win %', (t) => t.stats.wr],
  dmg: ['Avg dmg', (t) => t.stats.avgDmg],
  xp: ['Avg XP', (t) => t.stats.avgXp],
  wn8: ['WN8', (t) => t.wn8 ?? -1],
  tier: ['Tier', (t) => t.tier * 1e7 + t.stats.battles],
  recent: ['Recent', (t) => t.lastBattle],
};
const garageState = { q: '', tier: 0, type: '', min: 0, sort: 'battles', limit: 60 };

function garage(el, p) {
  const g = garageState;
  el.innerHTML = `
    <div class="toolbar">
      <label class="filter-input">${'<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'}
        <input id="gq" type="search" placeholder="Filter vehicles…" value="${esc(g.q)}" autocomplete="off"></label>
      <div class="pills" id="gmin">${[0, 10, 50, 100, 250].map((m) => `<button class="pill ${g.min === m ? 'on' : ''}" style="--c:var(--lime)" data-min="${m}">${m ? m + '+ battles' : 'Any battles'}</button>`).join('')}</div>
      <div class="pills" id="gtier"><button class="pill ${!g.tier ? 'on' : ''}" style="--c:var(--amber)" data-tier="0">All tiers</button>${
        [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((t) => `<button class="pill ${g.tier === t ? 'on' : ''}" style="--c:var(--amber)" data-tier="${t}">${roman(t)}</button>`).join('')}</div>
      <div class="pills" id="gtype"><button class="pill ${!g.type ? 'on' : ''}" data-type="">All classes</button>${
        Object.entries(CLASSES).map(([k, c]) => `<button class="pill ${g.type === k ? 'on' : ''}" style="--c:${c.color}" data-type="${k}">${c.short}</button>`).join('')}</div>
      <div class="pills" id="gsort">${Object.entries(SORTS).filter(([k]) => k !== 'recent' || p.tanks.some((t) => t.lastBattle)).map(([k, [l]]) => `<button class="pill ${g.sort === k ? 'on' : ''}" style="--c:var(--violet)" data-sort="${k}">↓ ${l}</button>`).join('')}</div>
    </div>
    <div class="count" id="gcount"></div>
    <div class="vwrap"><div class="vhead" id="ghead">
      <span></span><button data-sort="tier">Vehicle</button><button data-sort="battles">Battles</button><button data-sort="wr">Win %</button>
      <button data-sort="dmg">Avg dmg</button><button data-sort="xp">Avg XP</button><button data-sort="wn8">WN8</button><span style="text-align:right">Mastery</span>
    </div>
    <div class="vlist" id="glist"></div></div>
    <button class="btn more-btn" id="gmore" hidden>Show more</button>`;

  const draw = () => {
    const q = g.q.trim().toLowerCase();
    const list = p.tanks
      .filter((t) => (!g.tier || t.tier === g.tier) && (!g.type || t.type === g.type) && t.stats.battles >= g.min)
      .filter((t) => !q || t.name.toLowerCase().includes(q) || (t.vehicle?.name || '').toLowerCase().includes(q))
      .sort((a, b) => SORTS[g.sort][1](b) - SORTS[g.sort][1](a));
    $('#gcount', el).textContent = `${list.length} vehicle${list.length === 1 ? '' : 's'}`;
    $('#glist', el).innerHTML = list.length
      ? list.slice(0, g.limit).map((t, i) => vehicleRow(t, i)).join('')
      : '<div class="card empty">No vehicles match these filters.</div>';
    const more = $('#gmore', el);
    more.hidden = list.length <= g.limit;
    more.textContent = `Show all ${list.length}`;
    $$('#gsort .pill, #ghead button', el).forEach((b) => b.classList.toggle('on', b.dataset.sort === g.sort));
    hydrate($('#glist', el));
  };
  const pick = (sel, attr, apply) => $(sel, el).addEventListener('click', (e) => {
    const b = e.target.closest(`[data-${attr}]`);
    if (!b) return;
    apply(b.dataset[attr]);
    if (b.parentElement.classList.contains('pills')) $$('.pill', b.parentElement).forEach((x) => x.classList.toggle('on', x === b));
    g.limit = 60;
    draw();
  });
  pick('#gmin', 'min', (v) => (g.min = +v));
  pick('#gtier', 'tier', (v) => (g.tier = +v));
  pick('#gtype', 'type', (v) => (g.type = v));
  pick('#gsort', 'sort', (v) => (g.sort = v));
  pick('#ghead', 'sort', (v) => (g.sort = v));
  let t = 0;
  $('#gq', el).addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { g.q = e.target.value; g.limit = 60; draw(); }, 150); });
  $('#gmore', el).addEventListener('click', () => { g.limit = 1e9; draw(); });
  draw();
}

// ---------------------------------------------------------------- analytics
function analytics(el, p) {
  const byTier = Array.from({ length: 10 }, (_, k) => sumStats(p.tanks.filter((t) => t.tier === k + 1).map((t) => t.stats)));
  const tiers = byTier.map((_, k) => k + 1);
  const played = tiers.filter((t) => byTier[t - 1].battles >= 10);
  const byClass = Object.keys(CLASSES).map((k) => [k, sumStats(p.tanks.filter((t) => t.type === k).map((t) => t.stats))]).filter(([, s]) => s.battles);
  const classTotal = Math.max(1, byClass.reduce((a, [, s]) => a + s.battles, 0));
  const nations = Object.entries(p.tanks.reduce((m, t) => ((m[t.nation] ||= []).push(t.stats), m), {}))
    .map(([n, l]) => [n, sumStats(l)]).sort((a, b) => b[1].battles - a[1].battles);
  const nMax = Math.max(1, nations[0]?.[1].battles || 1);
  const best = p.tanks.filter((t) => t.wn8 != null && t.stats.battles >= 30).sort((a, b) => b.wn8 - a.wn8).slice(0, 5);
  const most = [...p.tanks].sort((a, b) => b.stats.battles - a.stats.battles)[0];
  const topDmg = p.tanks.filter((t) => t.stats.battles >= 20).sort((a, b) => b.stats.avgDmg - a.stats.avgDmg)[0];

  el.innerHTML = `
    <div class="two">
      <div>${section('Battles by tier', 'Where this commander spends their time')}
        <div class="card reveal"><div class="chart" id="aTier"></div></div></div>
      <div>${section('Win rate by tier', 'Tiers with 10+ battles', 'var(--lime)')}
        <div class="card reveal" style="--accent:var(--lime)"><div class="chart" id="aWr">${played.length ? '' : '<div class="empty">Not enough battles yet.</div>'}</div></div></div>
    </div>
    <div class="two">
      <div>${section('Average damage by tier', '', 'var(--amber)')}
        <div class="card reveal" style="--accent:var(--amber)"><div class="chart" id="aDmg">${played.length ? '' : '<div class="empty">Not enough battles yet.</div>'}</div></div></div>
      <div>${section('Class preference', 'Share of battles · win rate · avg damage', 'var(--magenta)')}
        <div class="card tilt reveal" style="--accent:var(--magenta);--tilt:.5"><div class="chart" id="aClass"></div>
          <div class="class-legend">${byClass.map(([k, s]) => `<div class="row">
            <span><i class="dot" style="background:${classInfo(k).color};color:${classInfo(k).color}"></i>${esc(classInfo(k).label)}</span>
            <span class="muted">${fmt.pct1((s.battles * 100) / classTotal)}</span>
            <span style="color:${wrColor(s.wr)}">${fmt.pct(s.wr)}</span>
            <span style="color:var(--amber)">${fmt.n(s.avgDmg)}</span></div>`).join('')}</div>
        </div></div>
    </div>
    <div class="two">
      <div>${section('Nations', 'Battles and win rate', 'var(--blue)')}
        <div class="card reveal" style="--accent:var(--blue)">${nations.map(([n, s], i) => `
          <div class="nation"><div class="top"><span>${esc(nationName(n))}</span><span class="muted small">${fmt.n(s.battles)}</span>
            <span class="small" style="color:${wrColor(s.wr)}">${fmt.pct(s.wr)}</span></div>
            ${gbar(s.battles / nMax, mix('#4d8dff', '#3cf0ff', Math.min(1, i / 8)), i * 0.06)}</div>`).join('')}
        </div></div>
      <div>${section('Highlights', '', 'var(--amber)')}
        <div class="card tilt reveal" style="--accent:var(--amber)">
          <div class="records">
            ${mini('Most played', most ? `${esc(most.name)} <span class="faint small">${fmt.n(most.stats.battles)}</span>` : '—')}
            ${mini('Top avg damage (20+)', topDmg ? `${esc(topDmg.name)} <span class="small" style="color:var(--amber)">${fmt.n(topDmg.stats.avgDmg)}</span>` : '—')}
            ${mini('Ace Tanker badges', fmt.n(p.tanks.filter((t) => t.mastery === 4).length), 'var(--amber)')}
            ${mini('Premiums played', fmt.n(p.tanks.filter((t) => t.vehicle?.premium).length))}
            ${mini('Tier X played', fmt.n(p.tanks.filter((t) => t.tier === 10).length))}
            ${mini('Avg tier', fmt.d2(p.tanks.reduce((a, t) => a + t.tier * t.stats.battles, 0) / Math.max(1, p.tanks.reduce((a, t) => a + (t.tier ? t.stats.battles : 0), 0))))}
          </div>
        </div>
        ${best.length ? section('Signature vehicles', 'Highest WN8 · 30+ battles', 'var(--violet)') + `<div class="vlist">${best.map((t, i) => vehicleRow(t, i)).join('')}</div>` : ''}
      </div>
    </div>`;

  isoBars($('#aTier', el), {
    values: byTier.map((s) => s.battles), labels: tiers.map(roman),
    colors: tiers.map((t) => mix('#3cf0ff', '#9b7cff', (t - 1) / 9)),
  });
  if (played.length) {
    area($('#aWr', el), { values: played.map((t) => byTier[t - 1].wr), labels: played.map(roman), color: '#7cff6b', fmt: (v) => v.toFixed(0) + '%' });
    isoBars($('#aDmg', el), {
      values: played.map((t) => byTier[t - 1].avgDmg), labels: played.map(roman),
      colors: played.map((t) => mix('#ffb547', '#ff4d8d', (t - 1) / 9)),
    });
  }
  donut3d($('#aClass', el), { slices: byClass.map(([k, s]) => ({ label: classInfo(k).label, value: s.battles, color: classInfo(k).color })) });
}

// ---------------------------------------------------------------- pulse (sessions)
let pulseSel = 0;
function pulse(el, p) {
  const now = p.info.stats;
  const baselines = p.snapshots.filter((s) => s.stats.battles < now.battles);
  const options = baselines.slice(-6).reverse();
  let html = '';
  if (!options.length) {
    const first = p.snapshots[0];
    html += `${section('Session pulse', 'Tracking between your visits', 'var(--magenta)')}
      <div class="card tilt reveal" style="--accent:var(--magenta)">
        <h3 style="margin:0 0 6px;font:700 22px var(--head)">Tracking armed</h3>
        <p class="muted" style="margin:0">Tank Intel saves a snapshot every time you open this profile in this browser.
        Play some battles, come back, and this tab breaks down the session: win rate, WN8, damage and every vehicle you used.</p>
        ${first ? `<p class="small" style="color:var(--magenta);margin:12px 0 0">Tracking since ${esc(dateShort(first.time))} · ${p.snapshots.length} snapshot${p.snapshots.length === 1 ? '' : 's'}</p>` : ''}
      </div>`;
  } else {
    pulseSel = Math.min(pulseSel, options.length - 1);
    const base = options[pulseSel];
    const d = now.sub(base.stats);
    const tanks = p.tanks.map((t) => {
      const prev = base.tanks[t.tankId];
      const ds = prev ? t.stats.sub(prev) : t.stats;
      // Per-vehicle snapshots only keep core counters; blank the rest instead of showing career totals.
      if (prev) { ds.shots = 0; ds.hits = 0; ds.damage_received = 0; ds.losses = 0; ds.draws = 0; }
      return { ...t, stats: ds, wn8: p.expected[t.tankId] ? wn8([[ds, p.expected[t.tankId]]]) : null };
    }).filter((t) => t.stats.battles > 0).sort((a, b) => b.stats.battles - a.stats.battles);
    const sWn8 = wn8(tanks.map((t) => [t.stats, p.expected[t.tankId]]).filter((x) => x[1]));
    const cmp = (label, val, diff, color, pct) => `<div class="mini"><span>${label}</span><b style="color:${color}">${val}</b>
      <div class="small" style="color:${diff >= 0 ? 'var(--win)' : 'var(--loss)'};font-weight:700">${diff >= 0 ? '▲' : '▼'} ${fmt.signed(diff, pct ? fmt.d2 : Math.abs(diff) >= 10 ? fmt.n : fmt.d2)}${pct ? '%' : ''}</div></div>`;
    html += `${section('Session pulse', 'Compared with a saved snapshot', 'var(--magenta)')}
      <div class="pills" id="pSel" style="margin-bottom:12px">${options.map((o, i) => `<button class="pill ${i === pulseSel ? 'on' : ''}" style="--c:var(--magenta)" data-i="${i}">since ${esc(agoMs(o.time))}</button>`).join('')}</div>
      <div class="card tilt hero reveal" style="--accent:${wn8Color(sWn8)}">
        <div class="hero-top">${emblem(sWn8, 104)}
          <div class="hero-id"><div class="eyebrow">Session</div><div class="nick">${count(d.battles)} battles</div>
          <div class="meta" style="margin-top:2px">since ${esc(dateShort(base.time))}</div></div></div>
        <div class="grid" style="grid-template-columns:repeat(3,1fr);margin-top:14px">
          ${cmp('Win rate', fmt.pct(d.wr), d.wr - now.wr, wrColor(d.wr), true)}
          ${cmp('Avg damage', fmt.n(d.avgDmg), d.avgDmg - now.avgDmg, 'var(--amber)')}
          ${cmp('Avg XP', fmt.n(d.avgXp), d.avgXp - now.avgXp, 'var(--cyan)')}
          ${cmp('Kills', fmt.d2(d.avgFrags), d.avgFrags - now.avgFrags, 'var(--text)')}
          ${cmp('Spots', fmt.d2(d.avgSpots), d.avgSpots - now.avgSpots, 'var(--text)')}
          ${cmp('Survival', fmt.pct1(d.survival), d.survival - now.survival, 'var(--lime)', true)}
        </div>
        <p class="faint small" style="margin:10px 0 0">Arrows compare the session with the career average.</p>
      </div>
      ${tanks.length ? section('Vehicles this session', '', 'var(--amber)') + `<div class="vlist">${tanks.map((t, i) => vehicleRow(t, i)).join('')}</div>` : ''}`;
  }
  const wnSnaps = p.snapshots.filter((s) => s.wn8 != null);
  if (p.snapshots.length >= 2) {
    html += `<div class="two">
      <div>${section('Career win rate', 'Across saved snapshots', 'var(--lime)')}<div class="card reveal" style="--accent:var(--lime)"><div class="chart" id="pWr"></div></div></div>
      ${wnSnaps.length >= 2 ? `<div>${section('Career WN8', 'Across saved snapshots', 'var(--violet)')}<div class="card reveal" style="--accent:var(--violet)"><div class="chart" id="pWn"></div></div></div>` : ''}
    </div>`;
  }
  el.innerHTML = html;
  $('#pSel', el)?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    pulseSel = +b.dataset.i;
    pulse(el, p);
    hydrate(el);
  });
  if (p.snapshots.length >= 2) {
    area($('#pWr', el), { values: p.snapshots.map((s) => s.stats.wr), labels: p.snapshots.map((s) => dayShort(s.time)), color: '#7cff6b', fmt: (v) => v.toFixed(2), height: 190 });
    if (wnSnaps.length >= 2) area($('#pWn', el), { values: wnSnaps.map((s) => s.wn8), labels: wnSnaps.map((s) => dayShort(s.time)), color: '#9b7cff', height: 190 });
  }
}
