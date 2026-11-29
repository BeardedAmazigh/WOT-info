// Tank Intel API proxy: a Cloudflare Worker that forwards a small allow-list of read-only
// World of Tanks API calls and adds the Wargaming application_id server-side, so the key is
// never sent to the browser.
//
// Setup: create a Worker, paste this file, then add a secret named WG_APP_ID
// (Settings → Variables and Secrets). Optionally set ALLOWED_ORIGINS to a comma-separated list.

const HOSTS = { eu: 'api.worldoftanks.eu', na: 'api.worldoftanks.com', asia: 'api.worldoftanks.asia' };
const ENDPOINTS = new Set(['account/list', 'account/info', 'tanks/stats', 'clans/accountinfo', 'encyclopedia/vehicles']);
const DEFAULT_ORIGINS = 'https://beardedamazigh.github.io,http://localhost:8080';
// Encyclopedia data rarely changes; cache it at the edge for a day. Player data for one minute.
const CACHE_SECONDS = { 'encyclopedia/vehicles': 86400 };

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map((s) => s.trim());
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    const reply = (obj, status = 200, extra = {}) =>
      new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...cors, ...extra } });

    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'GET') return reply({ status: 'error', error: { message: 'METHOD_NOT_ALLOWED' } }, 405);
    if (origin && !allowed.includes(origin)) return reply({ status: 'error', error: { message: 'ORIGIN_NOT_ALLOWED' } }, 403);
    if (!env.WG_APP_ID) return reply({ status: 'error', error: { message: 'PROXY_NOT_CONFIGURED' } }, 500);

    // Expected path: /{region}/{section}/{method}/
    const url = new URL(request.url);
    const [region, section, method] = url.pathname.split('/').filter(Boolean);
    const endpoint = `${section}/${method}`;
    if (!HOSTS[region] || !ENDPOINTS.has(endpoint)) {
      return reply({ status: 'error', error: { message: 'ENDPOINT_NOT_ALLOWED' } }, 404);
    }

    const upstream = new URL(`https://${HOSTS[region]}/wot/${endpoint}/`);
    for (const [k, v] of url.searchParams) if (k !== 'application_id') upstream.searchParams.set(k, v);
    upstream.searchParams.set('application_id', env.WG_APP_ID);

    const ttl = CACHE_SECONDS[endpoint] ?? 60;
    const res = await fetch(upstream, { cf: { cacheTtl: ttl, cacheEverything: true } });
    const body = await res.text();
    return new Response(body, {
      status: res.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${ttl}`, ...cors },
    });
  },
};
