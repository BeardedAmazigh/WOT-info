# Tank Intel: World of Tanks stats in the browser

A responsive web app that shows a World of Tanks player's service record, with a holographic 3D tank,
tilting glass cards and animated charts. It works on phones (installable as a home-screen app) and on desktop.
It is a static site with no build step or server: the browser talks to the Wargaming API directly.

## Features
- **Commander search**: EU / NA / ASIA, live autocomplete, keyboard navigation and recent players.
- **3D hologram tank**: an original Three.js model with bloom, a scanning ring and sparks. Drag to spin it; it follows the mouse on desktop.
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

## Wargaming application ID
Create a free application at <https://developers.wargaming.net/applications/> with type **Mobile**
(Server-type IDs are IP-restricted and won't work from browsers). Then do either of these:
- Paste it in the app via the key icon. It is stored only in that browser.
- Add a repository secret `WG_APP_ID`. The deploy workflow writes it into `site/config.js`, so visitors don't need their own.
  The ID is visible to anyone who opens the site, which is normal for client-side apps.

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
  js/tank3d.js    Three.js hologram tank
  vendor/         three.js r160 (MIT) and its post-processing addons
```

*Tank Intel is a fan project and is not affiliated with or endorsed by Wargaming.net.*
