// URL of the Tank Intel API proxy (a Cloudflare Worker that holds the Wargaming key server-side).
// Example: "https://tank-intel-api.yourname.workers.dev". When set, the browser never sees the key.
// When empty, visitors can paste their own application ID in the settings dialog instead.
export const API_PROXY = "";

// Wargaming application ID used by the site. It is visible to visitors; use API_PROXY to hide it.
export const DEFAULT_APP_ID = "4edaf52a2e75a0e5be9a3ac83871f124";

// The tank battle game, a separate web app (its own repository): linked from the home page.
export const GAME_URL = "https://beardedamazigh.github.io/operation-ironvale/";
