# Tank Intel: World of Tanks stats in the browser

A responsive web app that shows a World of Tanks player's service record, with a holographic 3D tank,
tilting glass cards and animated charts. It works on phones (installable as a home-screen app) and on desktop.
It is a static site with no build step or server: the browser talks to the Wargaming API directly.

## Features
- **Operation Ironvale**: the tank battle game now lives in its own repository and web app, [operation-ironvale](https://beardedamazigh.github.io/operation-ironvale/). The home page links to it (banner on the 3D stage, a card under the search box and the footer); the URL is `GAME_URL` in `site/config.js`.
- **Commander search**: EU / NA / ASIA, live autocomplete, keyboard navigation and recent players.
- **3D main battle tank**: a modern MBT built in Three.js with camouflage, shadows and reflections. The turret follows your aim; click or tap to fire (recoil, muzzle flash, smoke, tracer, camera shake and a synthesized cannon sound), drag to rotate.
- **Armory**: every vehicle from tier I to XI with search and filters by tier, class, nation and premium. Each tank has a page with a percentile radar against its tier, an armour diagram, ammunition, a stat-by-stat comparison with its tier and class, community benchmarks, research line and similar vehicles.
- **3D tilt cards** lean toward the cursor or finger. On phones they also follow the device's motion.
- **Overview**: WN8 emblem, animated win rate / survival / hit-rate gauges, W/D/L bar, count-up stat tiles,
  a "Combat DNA" radar (damage, kills, spotting, defense and wins compared with the average player in the same tanks), and recent vehicles.
- **Garage**: every vehicle, filterable by name, tier, class and minimum battles. It shows as cards on phones and as a
  sortable table on wide screens. Click a vehicle to expand it.
- **Analytics**: isometric 3D bars (battles and damage by tier), win rate by tier, a turning 3D class donut, nations and highlights.
- **Pulse**: the browser saves a snapshot each time you open a profile. Later visits break down the session (battles,
  WN8, win rate, damage and each vehicle used) and plot career trends.
- Shareable URLs like `#/eu/123456789/garage`.

WN8 uses the community expected-value table from XVM. The deploy workflow downloads it into `site/data/` weekly.

## Wargaming application ID (kept secret)
The site never contains the key. A small Cloudflare Worker (`worker/worker.js`) holds it as an encrypted
secret, adds it to a short allow-list of read-only API calls and returns the results to the site.

1. Create a free account at <https://dash.cloudflare.com> → **Workers & Pages** → **Create** → **Create Worker**,
   name it `tank-intel-api` → **Deploy**.
2. **Edit code**, replace everything with the contents of `worker/worker.js` → **Deploy**.
3. **Settings → Variables and Secrets → Add**: type **Secret**, name `WG_APP_ID`, value = your application ID → **Deploy**.
4. Put the Worker URL (e.g. `https://tank-intel-api.<you>.workers.dev`) in `API_PROXY` in `site/config.js` and push.

The Worker only answers requests from `https://beardedamazigh.github.io` (and `localhost:8080`); change that with an
`ALLOWED_ORIGINS` variable. Without a proxy, visitors can still paste their own application ID via the key icon.

## Run locally
Serve the `site/` folder with any static server (ES modules don't load from `file://`):

```sh
cd site && python3 -m http.server 8080   # then open http://localhost:8080
```

## Deploy (GitHub Pages)
1. In the repository settings → **Pages**, set **Source** to **GitHub Actions**.
2. Push to the default branch (or run the "Deploy to GitHub Pages" workflow manually). The site is published from `site/`.

## Layout
```
site/
  index.html, css/style.css, config.js, manifest.webmanifest, icon.svg
  js/app.js       router, landing page, settings
  js/player.js    player page and tabs
  js/api.js       Wargaming API, WN8, local snapshots
  js/charts.js    SVG gauges, radar, area, isometric bars, 3D donut
  js/fx.js        animated background, tilt, reveal / count-up
  js/armory.js    tankopedia list and vehicle pages
  js/tank3d.js    Three.js battle tank with firing effects (home page stage and loading screens)
  vendor/         three.js r160 (MIT) and its post-processing addons
```

*Tank Intel is a fan project and is not affiliated with or endorsed by Wargaming.net.*
