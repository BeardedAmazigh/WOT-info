import { DEFAULT_APP_ID, API_PROXY } from '../config.js';
import { store } from './util.js';

export const REGIONS = {
  eu: { label: 'EU', host: 'api.worldoftanks.eu' },
  na: { label: 'NA', host: 'api.worldoftanks.com' },
  asia: { label: 'ASIA', host: 'api.worldoftanks.asia' },
};

export const getAppId = () => (store.get('appId', '') || DEFAULT_APP_ID || '').trim();
/** True when a server-side proxy holds the key, so visitors never need (or see) one. */
export const usesProxy = () => !!API_PROXY && !store.get('appId', '');
export const hasAccess = () => usesProxy() || !!getAppId();
export const setAppId = (v) => store.set('appId', (v || '').trim());

export class ApiError extends Error {
  constructor(message, code = '') {
    super(message);
    this.code = code;
  }
}

const FRIENDLY = {
  INVALID_APPLICATION_ID: 'The Wargaming application ID is invalid.',
  APPLICATION_IS_BLOCKED: 'This application ID is blocked by Wargaming.',
  INVALID_IP_ADDRESS: "This application ID is IP-restricted. Create a 'Mobile' type application instead.",
  REQUEST_LIMIT_EXCEEDED: 'Too many requests. Wait a moment and try again.',
  NOT_ENOUGH_SEARCH_LENGTH: 'Type at least 3 characters.',
  SOURCE_NOT_AVAILABLE: 'The Wargaming API is temporarily unavailable.',
  ACCOUNT_ID_LIST_LIMIT_EXCEEDED: 'Too many accounts requested.',
  PROXY_NOT_CONFIGURED: 'The stats server is missing its Wargaming key.',
  ORIGIN_NOT_ALLOWED: 'This site is not allowed to use the stats server.',
};

async function request(region, path, params = {}, signal) {
  const r = REGIONS[region];
  if (!r) throw new ApiError('Unknown region.');
  let url;
  if (usesProxy()) {
    url = new URL(`${API_PROXY.replace(/\/+$/, '')}/${region}/${path}/`);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  } else {
    const id = getAppId();
    if (!id) throw new ApiError('No Wargaming application ID set. Open settings (key icon) to add yours.', 'NO_KEY');
    url = new URL(`https://${r.host}/wot/${path}/`);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    url.searchParams.set('application_id', id);
  }
  let res;
  try {
    res = await fetch(url, { signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError('Network error. Check your connection and try again.', 'NETWORK');
  }
  let json;
  try {
    json = await res.json();
  } catch {
    throw new ApiError(`Unexpected response from Wargaming (HTTP ${res.status}).`);
  }
  if (json.status !== 'ok') {
    const code = json.error?.message || '';
    // If Wargaming rejects one of the requested fields, ask again for the full record instead of failing.
    if (code === 'INVALID_FIELDS' && params.fields) {
      console.warn(`Wargaming rejected fields for ${path}:`, json.error?.value || params.fields);
      const { fields, ...rest } = params;
      return request(region, path, rest, signal);
    }
    const detail = json.error?.field ? ` (${json.error.field}${json.error.value ? ': ' + json.error.value : ''})` : '';
    throw new ApiError((FRIENDLY[code] || `API error: ${code || 'unknown'}`) + detail, code);
  }
  return json;
}
const call = async (region, path, params, signal) => (await request(region, path, params, signal)).data;

// ---------------------------------------------------------------- stat block
export const STAT_KEYS = ['battles', 'wins', 'losses', 'draws', 'damage_dealt', 'damage_received', 'frags', 'spotted',
  'survived_battles', 'xp', 'shots', 'hits', 'dropped_capture_points'];
// Compact per-vehicle snapshot keys (keeps local storage small).
const TANK_SNAP_KEYS = ['battles', 'wins', 'damage_dealt', 'frags', 'spotted', 'dropped_capture_points', 'survived_battles', 'xp'];

export class Stat {
  constructor(o = {}) {
    for (const k of STAT_KEYS) this[k] = +o[k] || 0;
  }
  static fromArr(a, keys = STAT_KEYS) {
    const s = new Stat();
    keys.forEach((k, i) => (s[k] = +a[i] || 0));
    return s;
  }
  toArr(keys = STAT_KEYS) { return keys.map((k) => this[k]); }
  add(o) { const s = new Stat(); for (const k of STAT_KEYS) s[k] = this[k] + o[k]; return s; }
  sub(o) { const s = new Stat(); for (const k of STAT_KEYS) s[k] = this[k] - o[k]; return s; }
  per(v) { return this.battles ? v / this.battles : 0; }
  get wr() { return this.per(this.wins * 100); }
  get avgDmg() { return this.per(this.damage_dealt); }
  get avgXp() { return this.per(this.xp); }
  get avgFrags() { return this.per(this.frags); }
  get avgSpots() { return this.per(this.spotted); }
  get avgDef() { return this.per(this.dropped_capture_points); }
  get survival() { return this.per(this.survived_battles * 100); }
  get hitRate() { return this.shots ? (this.hits * 100) / this.shots : 0; }
  get kd() { const d = this.battles - this.survived_battles; return d > 0 ? this.frags / d : this.frags; }
  get dmgRatio() { return this.damage_received ? this.damage_dealt / this.damage_received : 0; }
}
export const sumStats = (list) => list.reduce((a, b) => a.add(b), new Stat());

// ---------------------------------------------------------------- endpoints
export async function searchPlayers(region, q, signal) {
  const data = await call(region, 'account/list', { search: q, type: 'startswith', limit: 12 }, signal);
  return (data || []).map((p) => ({ id: p.account_id, nickname: p.nickname }));
}

async function accountInfo(region, id) {
  const data = await call(region, 'account/info', {
    account_id: id,
    fields: 'account_id,nickname,created_at,last_battle_time,global_rating,statistics.all',
  });
  const o = data?.[id];
  if (!o) throw new ApiError('Player not found, or their profile is hidden.', 'NOT_FOUND');
  const all = o.statistics?.all || {};
  return {
    id, nickname: o.nickname, createdAt: o.created_at, lastBattle: o.last_battle_time,
    globalRating: o.global_rating || 0, stats: new Stat(all),
    maxDamage: all.max_damage || 0, maxFrags: all.max_frags || 0, maxXp: all.max_xp || 0,
  };
}

async function tankStats(region, id) {
  const data = await call(region, 'tanks/stats', { account_id: id, fields: 'tank_id,mark_of_mastery,last_battle_time,all' });
  return (data?.[id] || [])
    .map((t) => ({ tankId: t.tank_id, stats: new Stat(t.all), mastery: t.mark_of_mastery || 0, lastBattle: t.last_battle_time || 0 }))
    .filter((t) => t.stats.battles > 0);
}

async function clanInfo(region, id) {
  const data = await call(region, 'clans/accountinfo', { account_id: id });
  const c = data?.[id]?.clan;
  return c ? { tag: c.tag, name: c.name, color: c.color || null } : null;
}

// ---------------------------------------------------------------- vehicle encyclopedia (cached)
async function vehicles(region, ids) {
  const key = 'veh:' + region;
  const cache = store.get(key, {});
  const missing = ids.filter((i) => !cache[i]);
  for (let i = 0; i < missing.length; i += 100) {
    const chunk = missing.slice(i, i + 100);
    try {
      const data = await call(region, 'encyclopedia/vehicles', {
        tank_id: chunk.join(','),
        fields: 'tank_id,name,short_name,tier,type,nation,is_premium,images.small_icon,images.big_icon',
      });
      for (const [k, v] of Object.entries(data || {})) {
        if (!v) continue;
        cache[k] = { n: v.name, s: v.short_name, t: v.tier, y: v.type, na: v.nation, p: v.is_premium ? 1 : 0,
          i: v.images?.small_icon || '', b: v.images?.big_icon || '' };
      }
    } catch (e) {
      if (e.code === 'NO_KEY' || e.code === 'INVALID_APPLICATION_ID') throw e;
    }
  }
  if (missing.length) store.set(key, cache);
  const out = {};
  for (const id of ids) {
    const c = cache[id];
    if (c) out[id] = { name: c.n, short: c.s || c.n, tier: c.t, type: c.y, nation: c.na, premium: !!c.p, icon: c.i, big: c.b };
  }
  return out;
}

// ---------------------------------------------------------------- WN8
const WN8_SOURCES = ['data/wn8exp.json', 'https://static.modxvm.com/wn8-data-exp/json/wn8exp.json'];
let expectedMem = null;

export async function expectedValues() {
  if (expectedMem) return expectedMem;
  const cached = store.get('wn8exp');
  if (cached && Date.now() - cached.t < 3 * 86400e3) return (expectedMem = cached.d);
  for (const src of WN8_SOURCES) {
    try {
      const res = await fetch(src, { cache: 'no-cache' });
      if (!res.ok) continue;
      const json = await res.json();
      const d = {};
      for (const e of json.data || []) d[e.IDNum] = [e.expDamage, e.expFrag, e.expSpot, e.expDef, e.expWinRate];
      if (Object.keys(d).length) {
        store.set('wn8exp', { t: Date.now(), d });
        return (expectedMem = d);
      }
    } catch { /* try next source */ }
  }
  return (expectedMem = cached?.d || {});
}

/** Ratios vs expected over [stat, expected] pairs (weighted by battles). */
export function wn8Ratios(pairs) {
  let eD = 0, eF = 0, eS = 0, eDf = 0, eW = 0, d = 0, f = 0, s = 0, df = 0, w = 0;
  for (const [st, e] of pairs) {
    const b = st.battles;
    if (!b || !e) continue;
    eD += e[0] * b; eF += e[1] * b; eS += e[2] * b; eDf += e[3] * b; eW += e[4] * b;
    d += st.damage_dealt; f += st.frags; s += st.spotted; df += st.dropped_capture_points; w += st.wins * 100;
  }
  if (!(eD > 0 && eF > 0 && eS > 0 && eDf > 0 && eW > 0)) return null;
  return { damage: d / eD, frags: f / eF, spots: s / eS, def: df / eDf, win: w / eW };
}

export function wn8FromRatios(r) {
  if (!r) return null;
  const win = Math.max(0, (r.win - 0.71) / (1 - 0.71));
  const dmg = Math.max(0, (r.damage - 0.22) / (1 - 0.22));
  const frag = Math.max(0, Math.min(dmg + 0.2, (r.frags - 0.12) / (1 - 0.12)));
  const spot = Math.max(0, Math.min(dmg + 0.1, (r.spots - 0.38) / (1 - 0.38)));
  const def = Math.max(0, Math.min(dmg + 0.1, (r.def - 0.1) / (1 - 0.1)));
  return 980 * dmg + 210 * dmg * frag + 155 * frag * spot + 75 * def * frag + 145 * Math.min(1.8, win);
}
export const wn8 = (pairs) => wn8FromRatios(wn8Ratios(pairs));

// ---------------------------------------------------------------- snapshots (local session tracking)
const snapKey = (region, id) => `snap:${region}:${id}`;

function loadSnapshots(region, id) {
  return (store.get(snapKey(region, id), []) || []).map((s) => ({
    time: s.t,
    stats: Stat.fromArr(s.s),
    wn8: s.w ?? null,
    tanks: Object.fromEntries(Object.entries(s.k || {}).map(([tid, a]) => [tid, Stat.fromArr(a, TANK_SNAP_KEYS)])),
  }));
}

function saveSnapshots(region, id, list) {
  let keep = list;
  const ser = (l) => l.map((s) => ({
    t: s.time, s: s.stats.toArr(), w: s.wn8,
    k: Object.fromEntries(Object.entries(s.tanks).map(([tid, st]) => [tid, st.toArr(TANK_SNAP_KEYS)])),
  }));
  // Drop the oldest snapshots until it fits in local storage.
  while (keep.length && !store.set(snapKey(region, id), ser(keep))) keep = keep.slice(1);
}

export function recents() { return store.get('recents', []); }
export function addRecent(region, id, nickname) {
  const list = [{ region, id, nickname }, ...recents().filter((r) => !(r.id === id && r.region === region))].slice(0, 8);
  store.set('recents', list);
}

// ---------------------------------------------------------------- full profile
export async function loadProfile(region, id) {
  const [info, tanks, clan, exp] = await Promise.all([
    accountInfo(region, id),
    tankStats(region, id),
    clanInfo(region, id).catch(() => null),
    expectedValues().catch(() => ({})),
  ]);
  const veh = await vehicles(region, tanks.map((t) => t.tankId));
  const rows = tanks.map((t) => {
    const v = veh[t.tankId];
    const e = exp[t.tankId];
    return {
      ...t,
      vehicle: v || null,
      name: v?.short || v?.name || `Vehicle #${t.tankId}`,
      tier: v?.tier || 0,
      type: v?.type || '',
      nation: v?.nation || '',
      wn8: e ? wn8([[t.stats, e]]) : null,
    };
  });
  const pairs = rows.map((r) => [r.stats, exp[r.tankId]]).filter((p) => p[1]);
  const ratios = wn8Ratios(pairs);
  const rating = wn8FromRatios(ratios);

  let snaps = loadSnapshots(region, id);
  const last = snaps[snaps.length - 1];
  if (!last || last.stats.battles !== info.stats.battles) {
    snaps = [...snaps, {
      time: Date.now(), stats: info.stats, wn8: rating,
      tanks: Object.fromEntries(rows.map((r) => [r.tankId, r.stats])),
    }].slice(-20);
    saveSnapshots(region, id, snaps);
  }
  return { region, info, clan, tanks: rows, wn8: rating, ratios, snapshots: snaps, expected: exp };
}

// ---------------------------------------------------------------- armory (tankopedia)
const num = (x) => (typeof x === 'number' && isFinite(x) ? x : null);

/** Pulls the comparable numbers out of a vehicle's default profile, tolerating missing fields. */
export function compactVehicle(v) {
  const d = v.default_profile || {};
  const gun = d.gun || {};
  const ammo = Array.isArray(d.ammo) ? d.ammo : [];
  const shell = ammo[0] || {};
  const mid = (a) => (Array.isArray(a) ? num(a[1]) ?? num(a[0]) : num(a));
  const dmg = mid(shell.damage);
  const pen = mid(shell.penetration);
  const reload = num(gun.reload_time);
  const rof = num(gun.fire_rate) ?? (reload ? 60 / reload : null);
  const weightKg = num(d.weight);
  const power = num(d.engine?.power);
  const armor = d.armor || {};
  return {
    id: v.tank_id,
    n: v.name || `#${v.tank_id}`,
    s: v.short_name || v.name || `#${v.tank_id}`,
    t: v.tier || 0,
    y: v.type || '',
    na: v.nation || '',
    p: v.is_premium ? 1 : 0,
    g: v.is_gift ? 1 : 0,
    i: v.images?.small_icon || '',
    b: v.images?.big_icon || '',
    pc: num(v.price_credit),
    pg: num(v.price_gold),
    st: {
      hp: num(d.hp),
      dmg,
      pen,
      reload: reload ?? (rof ? 60 / rof : null),
      dpm: dmg && rof ? dmg * rof : null,
      aim: num(gun.aim_time),
      disp: num(gun.dispersion),
      cal: num(gun.caliber),
      view: num(d.turret?.view_range) ?? num(d.view_range),
      signal: num(d.radio?.signal_range) ?? num(d.signal_range),
      speed: num(d.speed_forward),
      back: num(d.speed_backward),
      pw: power && weightKg ? power / (weightKg / 1000) : null,
      trav: num(d.suspension?.traverse_speed),
      ttrav: num(d.turret?.traverse_speed) ?? num(gun.traverse_speed),
      hullF: num(armor.hull?.front),
      turF: num(armor.turret?.front),
      weight: weightKg ? weightKg / 1000 : null,
    },
  };
}

const ARMORY_FIELDS = 'tank_id,name,short_name,tier,type,nation,is_premium,is_gift,images,price_credit,price_gold,default_profile';
let armoryMem = {};
/** True when the vehicle list can be served without hitting the network. */
export function armoryCached(region) {
  if (armoryMem[region]) return true;
  const c = store.get('armory:v1:' + region);
  return !!(c?.v?.length && Date.now() - c.t < 86400e3);
}

/** Every vehicle in the game (all pages), cached in the browser for a day. */
export async function loadArmory(region, onProgress) {
  if (armoryMem[region]) return armoryMem[region];
  const key = 'armory:v1:' + region;
  const cached = store.get(key);
  if (cached?.v?.length && Date.now() - cached.t < 86400e3) return (armoryMem[region] = cached.v);
  const page = (n) => request(region, 'encyclopedia/vehicles', { fields: ARMORY_FIELDS, limit: 100, page_no: n });
  const first = await page(1);
  const raw = Object.values(first.data || {}).filter(Boolean);
  const pages = Math.max(1, first.meta?.page_total || 1);
  onProgress?.(1, pages);
  for (let n = 2; n <= pages; n += 3) {
    const batch = await Promise.all([n, n + 1, n + 2].filter((x) => x <= pages).map(page));
    batch.forEach((j) => raw.push(...Object.values(j.data || {}).filter(Boolean)));
    onProgress?.(Math.min(pages, n + 2), pages);
  }
  const list = raw.map(compactVehicle).sort((a, b) => b.t - a.t || a.s.localeCompare(b.s));
  if (!list.length && cached?.v?.length) return (armoryMem[region] = cached.v);
  store.set(key, { t: Date.now(), v: list });
  return (armoryMem[region] = list);
}

/** Full encyclopedia record for one vehicle (ammo, armour, modules, description…). */
export async function vehicleDetail(region, id) {
  const data = await call(region, 'encyclopedia/vehicles', { tank_id: id });
  const v = data?.[id];
  if (!v) throw new ApiError('Vehicle not found.', 'NOT_FOUND');
  return v;
}
