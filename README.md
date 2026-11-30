# Tank Intel: World of Tanks stats in the browser

A responsive web app that shows a World of Tanks player's service record, with a holographic 3D tank,
tilting glass cards and animated charts. It works on phones (installable as a home-screen app) and on desktop.
It is a static site with no build step or server: the browser talks to the Wargaming API directly.

## Features
- **Operation Ironvale (mini game)** on the home page, launched with a Play button. It's a 7 vs 7 battle: you and 6 AI allies against 7 AI enemies. Pick your tank on the welcome screen: Strider MBT, Lynx scout, Warden medium, Bastion heavy or Fury tank destroyer (fixed casemate, ±12° gun arc, hardest-hitting and most accurate gun, best camo, slow reload, weak sides), each with AP and HE. Each team fields two tank destroyers that snipe from bushes behind the front. Win by destroying the enemy team or by capturing the flag in the middle (more tanks inside = faster, up to 3; enemies inside contest it; damaging capturers knocks it back). An 8-minute timer ends in a draw. When you're destroyed you spectate your allies.
  - **Controls:** WASD (ZQSD on AZERTY, auto-detected, remappable in ⚙ Controls) drives with responsive, linear steering, the mouse aims a fully rotating turret with real gun elevation/depression limits, click fires, 1 and 2 switch between AP and HE, Shift or the scroll wheel enters sniper view with three zoom levels (×2, ×5, ×12; the wheel steps one level per notch, the SCOPE button cycles them on phones), Esc pauses. Phones get a joystick, drag-to-aim, and FIRE/SCOPE buttons.
  - **Armour:** every tank is built from armour plates. Upper and lower front plates, sides, rear, roof, the turret faces and the gun mantlet each have their own thickness, and the tracks act as spaced armour. Penetration uses the impact angle (effective thickness, ricochets above 70°). HE barely penetrates but its blast damages tanks behind cover.
  - **Three nations, tier X:** pick USSR, USA or Germany, then a light tank, medium, heavy or tank destroyer (12 original designs). Stats are class baseline × nation traits, so classes keep their roles but each nation plays differently:
    - *USSR (brawler):* sloped "pike nose" hulls and dome turrets, highest damage per shot, but less accurate guns, only −5° gun depression and shorter view range. Special round: **HESH** (huge damage on thin armour).
    - *USA (hull-down):* very strong cast turrets, −10° gun depression and the best damage per minute, but weak lower hulls and tall silhouettes. Special round: **HEAT** (high penetration, stopped by spaced armour/tracks).
    - *Germany (sniper):* the most accurate guns (except heavies, where US heavies are slightly better), high penetration and fast shells, good view range; heavies are huge, flat-armoured boxes that move slowly. Special round: **APCR** (very fast, loses some penetration at range).
    - Each nation has its own camouflage pattern and colours for every map. Special rounds are limited (8–10 per battle, key 3).
    - Both teams always have the same class mix (1 light, 2 medium, 2 heavy, 2 TD); nations are mixed.
  - **Gun calibres:** every gun's calibre follows its damage per shot (damage ~ 0.028 x calibre², rounded to 5 mm: 75 mm light guns up to the German tank destroyer's 170 mm). Calibre sets the barrel's size, HE penetration (half the calibre) and blast radius, overmatch (shells over 3x a plate's thickness in calibre can't ricochet off it), muzzle blast, recoil, hull rock, screen shake and the gun's sound. Reload follows damage per shot so damage per minute stays in the class's band, with bigger shells costing a little DPM and aiming a little slower. The German heavy (Bollwerk: 145 mm, 600 damage, 12 s reload) and tank destroyer (Speer: 170 mm, 800 damage, 14.4 s reload) trade speed for thick frontal armour.
  - **Reward tank: Strider.** Win a battle on all three maps to unlock it: black night camo, glowing red eyes and a small dragon perched on the turret.
  - **Photo textures:** terrain, rocks and houses use CC0 textures from [Poly Haven](https://polyhaven.com) (stored in `site/textures/ph/`, fetched with `tools/fetch_polyhaven.py`). Terrain blends up to six photo layers per map by ground type, tinted toward each map's palette and tiled at two scales to hide repetition; rocks use seamless triplanar mapping. The procedural textures remain as a fallback while the photos stream in.
  - **Low-poly scenery:** every tree, bush and house is generated in a faceted low-poly style (welded, gently jittered meshes with flat shading and per-facet colour: sunlit tops, darker undersides, snow only on upward faces). Each map mixes several species (pine, fir, oak, birch / snowy pine and fir, dead trees / palms, umbrella acacias, saguaro cacti). Houses get framed glazed windows, painted shutters, panelled doors with steps, stone quoins, two-storey variants, roof overhangs with fascia and barge boards and capped chimneys; alpine houses have timber upper floors and balconies, adobe houses have roof stairs, awnings and clay pots. Walls and roofs use the Poly Haven photo textures.
  - **Driving physics:** acceleration, braking and slopes; mud and water slow you; you slide on steep side-slopes; the suspension pitches and rolls. Wheels and tracks visibly turn, you leave track marks, and you can knock trees down.
  - **Map:** generated terrain with hills, a fordable river with rippling reflective water, a dirt road with fences and telegraph wires, a ruined village (plastered and brick houses with collapsed tiled roofs, beams and rubble), sculpted mossy boulders, pine and broadleaf forests, bushes, grass, sandbag positions and drifting clouds.
  - **Driving physics:** tank hulls collide as rectangles, so you only stop when you actually touch something, and glancing contact slides you along it. Low rocks and sandbags can be driven over: the tracks ride up, the hull tilts, and the tank's weight grinds speed down (heavier tanks climb taller obstacles; lighter ones get bounced around more). Heavier tanks shove lighter ones aside.
  - **Tanks:** procedural models with road wheels, toothed sprockets, segmented skirts, stowage, smoke launchers, cupola periscopes, roof MGs, muzzle brakes, mud weathering and contact shadows. Parts are merged per material to keep draw calls low. Light, medium and heavy AI tanks scout, fight, capture and defend.
  - **Damage log and scoreboard:** a running log of damage dealt and received (penetrations, bounces, ricochets, HE splash, kills). Hold Tab for the live scoreboard; the end screen shows both teams' damage, blocked damage, kills, hits and score with an MVP.
  - **Tracks and repairs:** hitting a tank's front or rear wheel knocks its track off and immobilises it; the crew fixes it after 15 s, or instantly with the repair kit (R, 30 s cooldown). AI uses kits too.
  - **Lighting:** a physically based scattering sky per map (haze, blue, sun glow) that also lights the scene through an image-based environment map, so ambient light and reflections match the sky; sun-matched horizon haze; 4K sun shadows that follow the camera (texel-snapped to stop shimmering); ground-truth ambient occlusion (GTAO) for contact shading; multisampled anti-aliasing through the effects chain; sun glare; softer bloom and a light colour grade with vignette. Phones keep the sky, image-based lighting and shadows but skip the heavier post effects.
  - **Old Town (city map):** a European city on a street grid: a tree-lined 26 m boulevard from base to base, cobbled streets with paved sidewalks and streetlamps, a central square with an equestrian monument at the flag, and ~640 terraced 3-5 storey buildings around green courtyards (painted facades with shutters and shopfronts, flat roofs with parapets or slate mansards with dormers). Parks give bush cover; bomb damage, rubble lots and wrecked cars (tanks crush them) break up the streets. Buildings block shells and sight; the AI routes along the street graph. Winning on any 3 maps unlocks the Strider.
  - **Three battlefields**, picked on the welcome screen: *Ironvale Valley* (green hills, river, villages), *Sandstorm Basin* (dunes, adobe villages, palms and acacias, desert camo) and *Frostbite Pass* (snowfields, frozen river with slippery ice, snowy pines, snowfall, winter camo).
  - **HUD:** minimap bottom-right, top-down tank view bottom-left (turret direction, camera view, turning, broken tracks, repair kit status). Car-style reverse steering by default (toggle in Controls).
  - **Spotting:** each class has a view range (scout 445 m, medium 390, MBT 350, heavy 330) and camouflage (scout 45% even when moving, medium 30%, MBT 18%, heavy 12%; heavier tanks lose camo when moving). You spot an enemy inside your view range reduced by its camo, with clear line of sight (terrain, houses and rocks block it). Teams share spotting. Bushes (+28%) and trees you've knocked down (+18%) add camo; firing cuts it to 30% for 4 s. Unspotted enemies are invisible; a SPOTTED! lamp warns you. The map is 900 m × 900 m with villages, forests and bush lines; AI scouts sit in bushes to spot.
  - **AI:** if a tank's gun can't depress or elevate enough to hit its target, it drives forward or backs up (or flanks) until it can.
  - **Feedback:** the aiming circle widens while you move and tightens as you hold still, and the reticle colour predicts penetration. There's a battle timer, capture bar, team rosters, a minimap, health bars, hit messages, muzzle flash, smoke, tracers, sparks, explosions, burning wrecks with turrets thrown off, and synthesized sound.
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
  js/tank3d.js    Three.js battle tank with firing effects (loading screens)
  js/game/        mini game: world.js (terrain, props), vehicle.js (models, armour, track physics),
                  props.js + textures.js (village, rocks, vegetation, procedural textures),
                  fx.js (particles, decals), audio.js (synth sounds), controls.js, game.js (flow, input, AI, combat, HUD)
  vendor/         three.js r160 (MIT) and its post-processing addons
```

*Tank Intel is a fan project and is not affiliated with or endorsed by Wargaming.net.*
