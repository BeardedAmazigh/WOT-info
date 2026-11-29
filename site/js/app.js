import { $, $$, esc, store } from './util.js';
import { REGIONS, getAppId, setAppId, hasAccess, usesProxy, searchPlayers, recents, addRecent, loadProfile } from './api.js';
import { startBackground, initTilt, hydrate } from './fx.js';
import { renderPlayer, renderLoading, renderError } from './player.js';
import { renderArmory, renderTank } from './armory.js';
import { ICON, logo } from './icons.js';

const app = $('#app');
let disposers = [];
const cleanup = () => { disposers.forEach((d) => { try { d(); } catch { /* ignore */ } }); disposers = []; };
const profileCache = new Map();

export function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

async function mountTankInto(el, opts) {
  try {
    const { mountTank } = await import('./tank3d.js');
    if (!el.isConnected) return;
    const h = mountTank(el, opts);
    disposers.push(() => h.dispose());
  } catch (e) {
    console.warn('3D unavailable', e);
    el.classList.add('no-webgl');
  }
}

// ---------------------------------------------------------------- settings modal
export function openSettings() {
  const root = $('#modal-root');
  root.innerHTML = `
    <div class="modal-back" data-close>
      <div class="modal card" role="dialog" aria-modal="true" aria-labelledby="mt">
        <h3 id="mt">Wargaming application ID</h3>
        <p class="muted small">Tank Intel reads public stats straight from Wargaming. You need a free application ID:</p>
        <ol>
          <li>Sign in at <a href="https://developers.wargaming.net/applications/" target="_blank" rel="noopener">developers.wargaming.net</a>.</li>
          <li>Add an application of type <b>Mobile</b> (no IP restriction).</li>
          <li>Paste its <code>application_id</code> below. It is stored only in this browser.</li>
        </ol>
        <input class="field" id="appIdInput" placeholder="0123456789abcdef0123456789abcdef" autocomplete="off" spellcheck="false" value="${esc(getAppId())}">
        <div class="actions">
          <button class="btn" data-close>Cancel</button>
          <button class="btn primary" id="saveKey">Save</button>
        </div>
      </div>
    </div>`;
  const close = () => { root.innerHTML = ''; };
  root.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', (e) => { if (e.target === el) close(); }));
  const input = $('#appIdInput');
  input.focus();
  const save = () => { setAppId(input.value); close(); toast(getAppId() ? 'Application ID saved' : 'Application ID cleared'); route(); };
  $('#saveKey').addEventListener('click', save);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') close(); });
}

const NAV = () => {
  const h = location.hash;
  const armory = h.startsWith('#/armory');
  return `<nav class="mainnav" aria-label="Sections">
    <a href="#/" class="${armory ? '' : 'on'}">${ICON.user}<span>Commanders</span></a>
    <a href="#/armory" class="${armory ? 'on' : ''}">${ICON.tank}<span>Armory</span></a></nav>`;
};

function topbar(inner) {
  return `<header class="topbar"><div class="inner">${inner}${NAV()}
    ${usesProxy() ? '' : `<button class="icon-btn ${getAppId() ? '' : 'warn'}" id="keyBtn" title="API key settings" aria-label="API key settings">${ICON.key}</button>`}
  </div></header>`;
}

// ---------------------------------------------------------------- landing
function renderLanding() {
  let region = store.get('region', 'eu');
  if (!REGIONS[region]) region = 'eu';
  app.innerHTML = `
    ${topbar(`<a class="brand" href="#/">${logo} <span>TANK<b>INTEL</b></span></a><div class="spacer"></div>`)}
    <main class="shell landing">
      <section class="stage-wrap"><div class="stage" id="stage"></div></section>
      <section class="search-panel">
        <div class="eyebrow">World of Tanks · commander dossier</div>
        <h1 class="stencil">Every battle,<br><span class="hl">decoded.</span></h1>
        <p class="lede">WN8, vehicle-by-vehicle records, tier and class analytics and session tracking for any player, on your phone or your desktop.</p>
        <div class="seg" id="regions">${Object.entries(REGIONS).map(([k, r]) => `<button data-r="${k}" class="${k === region ? 'on' : ''}">${r.label}</button>`).join('')}</div>
        <label class="searchbox" id="sb">${ICON.search}
          <input id="q" type="search" placeholder="Search a commander's nickname…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-label="Nickname">
          <span class="spinner" aria-hidden="true"></span>
        </label>
        <div id="msg"></div>
        <div class="results" id="results" role="listbox"></div>
        <a class="card tilt cta reveal" href="#/armory" style="--accent:var(--pri)">
          <span class="cta-icon">${ICON.tank}</span>
          <span class="grow"><strong>Armory</strong><span class="muted small">Browse every vehicle, tier I to XI: firepower, armour, mobility and tier rankings</span></span>
          <svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>
        </a>
        <div id="recent"></div>
      </section>
    </main>
    <footer class="foot">Fan project, not affiliated with Wargaming.net · Data from the Wargaming public API · WN8 expected values by XVM · Game textures: <a href="https://polyhaven.com" target="_blank" rel="noopener">Poly Haven</a> (CC0) · 3D scenery from Sketchfab artists (CC BY) · <a href="#/credits">Full credits</a></footer>`;

  import('./game/game.js').then(({ mountGame }) => {
    const stage = $('#stage');
    if (!stage?.isConnected) return;
    const g = mountGame(stage);
    disposers.push(() => g.dispose());
  }).catch((e) => { console.warn('Game unavailable', e); $('#stage')?.classList.add('no-webgl'); });
  const q = $('#q'), results = $('#results'), msg = $('#msg'), sb = $('#sb');
  let hits = [], sel = -1, timer = 0, ctrl = null;

  const showMsg = (html) => { msg.innerHTML = html ? `<div class="msg">${html}</div>` : ''; };
  const row = (nick, reg, i, accent, cls = '') => `
    <button class="card tilt player-row reveal ${cls}" style="--accent:${accent};--d:${Math.min(i, 8) * 0.05}s" data-i="${i}" role="option">
      <span class="avatar">${esc(nick[0]?.toUpperCase() || '?')}</span>
      <span class="grow"><strong>${esc(nick)}</strong><span class="muted small">${esc(REGIONS[reg]?.label || reg)} server</span></span>
      <svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>
    </button>`;
  const drawHits = () => {
    results.innerHTML = hits.map((h, i) => row(h.nickname, region, i, 'var(--steel)', i === sel ? 'sel' : '')).join('');
    results.querySelectorAll('.player-row').forEach((b) => b.addEventListener('click', () => go(hits[+b.dataset.i])));
    hydrate(results);
  };
  const drawRecents = () => {
    const list = recents();
    $('#recent').innerHTML = list.length && !q.value.trim()
      ? `<div class="section-title" style="--accent:var(--amber)"><div><h2>Recent commanders</h2></div></div>
         <div class="results">${list.map((r, i) => row(r.nickname, r.region, i, 'var(--amber)')).join('')}</div>`
      : '';
    $$('#recent .player-row').forEach((b) => b.addEventListener('click', () => {
      const r = list[+b.dataset.i];
      location.hash = `#/${r.region}/${r.id}`;
    }));
    hydrate($('#recent'));
  };
  const go = (h) => { if (h) location.hash = `#/${region}/${h.id}`; };

  const search = () => {
    const term = q.value.trim();
    clearTimeout(timer);
    ctrl?.abort();
    showMsg('');
    drawRecents();
    if (term.length < 3) {
      hits = []; sel = -1; drawHits(); sb.classList.remove('busy');
      if (term.length) showMsg('<span class="faint">Keep typing… (3+ characters)</span>');
      return;
    }
    if (!hasAccess()) { showMsg('Add your Wargaming application ID first. <a href="#" id="openKey" style="text-decoration:underline">Open settings</a>'); $('#openKey').onclick = (e) => { e.preventDefault(); openSettings(); }; return; }
    sb.classList.add('busy');
    timer = setTimeout(async () => {
      ctrl = new AbortController();
      try {
        hits = await searchPlayers(region, term, ctrl.signal);
        sel = hits.length ? 0 : -1;
        drawHits();
        if (!hits.length) showMsg(`No commanders found on ${REGIONS[region].label}.`);
      } catch (e) {
        if (e.name !== 'AbortError') { hits = []; drawHits(); showMsg(esc(e.message)); }
      } finally {
        if (!ctrl.signal.aborted) sb.classList.remove('busy');
      }
    }, 300);
  };
  q.addEventListener('input', search);
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && hits.length) { sel = (sel + 1) % hits.length; drawHits(); e.preventDefault(); }
    else if (e.key === 'ArrowUp' && hits.length) { sel = (sel - 1 + hits.length) % hits.length; drawHits(); e.preventDefault(); }
    else if (e.key === 'Enter') { go(hits[Math.max(0, sel)]); }
  });
  $('#regions').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-r]');
    if (!b) return;
    region = b.dataset.r;
    store.set('region', region);
    $$('#regions button').forEach((x) => x.classList.toggle('on', x === b));
    search();
  });
  drawRecents();
  hydrate(app);
  if (matchMedia('(pointer:fine)').matches) q.focus({ preventScroll: true });
  if (!hasAccess()) showMsg('<span style="color:var(--amber)">Tap the key icon to add your Wargaming application ID.</span>');
}

// ---------------------------------------------------------------- player
async function showPlayer(region, id, tab, force) {
  const key = `${region}:${id}`;
  const cached = profileCache.get(key);
  const header = (nick) => topbar(`
    <a class="icon-btn" href="#/" aria-label="Back to search">${ICON.back}</a>
    <div class="title-block"><small>${esc(REGIONS[region]?.label || '')} · COMMANDER DOSSIER</small><strong>${esc(nick || 'Loading…')}</strong></div>
    <button class="icon-btn" id="shareBtn" title="Copy link" aria-label="Copy link">${ICON.share}</button>
    <button class="icon-btn" id="refreshBtn" title="Refresh" aria-label="Refresh">${ICON.refresh}</button>`);
  const wire = () => {
    $('#refreshBtn')?.addEventListener('click', () => showPlayer(region, id, currentTab(), true));
    $('#shareBtn')?.addEventListener('click', async () => {
      const url = location.href;
      try {
        if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: 'Tank Intel', url });
        else { await navigator.clipboard.writeText(url); toast('Link copied'); }
      } catch { /* cancelled */ }
    });
    $('#keyBtn')?.addEventListener('click', openSettings);
  };

  if (cached && !force) {
    app.innerHTML = header(cached.info.nickname) + `<main class="shell player" id="player"></main>`;
    wire();
    renderPlayer($('#player'), cached, tab, (t) => { history.replaceState(null, '', `#/${region}/${id}/${t}`); });
    hydrate(app);
    return;
  }
  app.innerHTML = header('') + `<main class="shell" id="player"></main>`;
  wire();
  renderLoading($('#player'));
  mountTankInto($('#player .stage'), { compact: true });
  try {
    const p = await loadProfile(region, id);
    profileCache.set(key, p);
    addRecent(region, id, p.info.nickname);
    if (location.hash.split('/')[2] !== String(id)) return; // navigated away meanwhile
    cleanup();
    showPlayer(region, id, tab, false);
  } catch (e) {
    cleanup();
    renderError($('#player'), e.message || 'Something went wrong.', () => showPlayer(region, id, tab, true), e.code === 'NO_KEY' || e.code === 'INVALID_APPLICATION_ID' ? openSettings : null);
  }
}

const currentTab = () => location.hash.split('/')[3] || 'overview';

// ---------------------------------------------------------------- credits
async function renderCredits(el) {
  const { default: M } = await import('../models/manifest.js');
  const seen = new Set(), rows = [];
  for (const m of Object.values(M.models)) {
    const c = m.credit;
    if (!c?.title || seen.has(c.url)) continue;
    seen.add(c.url);
    rows.push(`<li><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.title)}</a> by <b>${esc(c.author)}</b> · ${esc(c.license)}</li>`);
  }
  el.innerHTML = `<section class="card credits-card">
      <h1 class="stencil">Credits</h1>
      <h3>3D scenery (mini game)</h3>
      <p class="muted">Models from <a href="https://sketchfab.com" target="_blank" rel="noopener">Sketchfab</a>, licensed under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">Creative Commons Attribution 4.0</a>. They were resized, re-centred and compressed for the web; otherwise unchanged.</p>
      <ul class="credit-list">${rows.join('')}</ul>
      <h3>Textures</h3>
      <p class="muted">Terrain, rock and building textures from <a href="https://polyhaven.com" target="_blank" rel="noopener">Poly Haven</a> (CC0).</p>
      <h3>Data</h3>
      <p class="muted">Player and vehicle data from the Wargaming public API. WN8 expected values by XVM. Fan project, not affiliated with Wargaming.net.</p>
    </section>`;
}

// ---------------------------------------------------------------- router
function route() {
  cleanup();
  $('#modal-root').innerHTML = '';
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const [region, id, tab] = parts;
  document.title = 'Tank Intel';
  if (region === 'credits') {
    app.innerHTML = topbar(`<a class="brand" href="#/">${logo} <span>TANK<b>INTEL</b></span></a><div class="spacer"></div>`) + '<main class="shell credits" id="credits"><p class="muted">Loading credits…</p></main>';
    $('#keyBtn')?.addEventListener('click', openSettings);
    renderCredits($('#credits'));
  } else if (region === 'armory') {
    app.innerHTML = topbar(`<a class="brand" href="#/">${logo} <span>TANK<b>INTEL</b></span></a><div class="spacer"></div>`) + '<main class="shell armory" id="armory"></main>';
    $('#keyBtn')?.addEventListener('click', openSettings);
    const mountStage = (el) => el && mountTankInto(el, { compact: true });
    if (/^\d+$/.test(id || '')) renderTank($('#armory'), +id, mountStage);
    else renderArmory($('#armory'), mountStage);
  } else if (REGIONS[region] && /^\d+$/.test(id || '')) {
    showPlayer(region, +id, tab || 'overview');
  } else {
    renderLanding();
    $('#keyBtn')?.addEventListener('click', openSettings);
  }
  scrollTo({ top: 0, behavior: 'instant' });
}

addEventListener('hashchange', route);
startBackground($('#bg'));
initTilt();
route();
