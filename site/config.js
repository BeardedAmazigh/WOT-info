// URL of the Tank Intel API proxy (a Cloudflare Worker that holds the Wargaming key server-side).
// Example: "https://tank-intel-api.yourname.workers.dev". When set, the browser never sees the key.
// When empty, visitors can paste their own application ID in the settings dialog instead.
export const API_PROXY = "";

// Deprecated: putting a key here exposes it to every visitor. Use API_PROXY instead.
export const DEFAULT_APP_ID = "";
