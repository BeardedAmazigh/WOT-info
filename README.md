# Tank Intel — World of Tanks stats for Android

A Jetpack Compose app that shows a World of Tanks player's service record with a holographic,
3D-styled UI and animated charts.

## Features
- **Commander search** across EU / NA / ASIA with live autocomplete and recent players.
- **Holographic 3D tank**: a perspective-projected wireframe that rotates and can be spun by dragging.
- **3D tilt glass cards** that react to the phone's gravity sensor and lean toward your finger.
- **WN8 emblem**: a hexagonal badge that flips in, with rotating rings and a glow coloured by rating band.
- **Overview**: animated arc gauges (win rate, survival, hit rate), a W/D/L bar, count-up stat tiles,
  a "Combat DNA" radar (damage/kill/spot/defense/win ratios vs. expected), and recently played vehicles.
- **Garage**: every vehicle with tier, class, WN8, mastery badge and win-rate bar; filter by tier/class/min battles,
  sort by battles/WN8/win %/damage/tier/recent; tap a vehicle to expand it.
- **Analytics**: isometric 3D bar charts (battles and average damage per tier), win rate by tier area chart,
  a rotating 3D donut of class preference, nation breakdown and highlights.
- **Pulse (sessions)**: each time you open a profile a snapshot is saved on the device. Later visits show the
  session's battles, WN8, win rate, damage and per-vehicle results, plus career trend lines.

WN8 uses the community expected-value table from `static.modxvm.com` (cached for 3 days).

## Wargaming API key
Create an application at <https://developers.wargaming.net> (type **Mobile**) and use its `application_id`:

- **At runtime**: tap the key icon on the search screen and paste it (stored only on the device), or
- **At build time**: add `wg.appId=YOUR_ID` to `local.properties`, or set the `WG_APP_ID` environment variable
  (in CI: a repository secret named `WG_APP_ID`).

## Building
- Android Studio (Ladybug or newer): open the project and run the `app` configuration.
- Command line: `./gradlew assembleDebug` → `app/build/outputs/apk/debug/app-debug.apk`.
- GitHub Actions builds the debug APK on every push and attaches it as the `tank-intel-debug-apk` artifact.

Tech: Kotlin 2.0, Compose (Material 3), AGP 8.7, minSdk 26, targetSdk 35, Coil for vehicle images.
No other third-party dependencies: networking uses `HttpURLConnection` with `org.json`.

*Tank Intel is a fan project and is not affiliated with or endorsed by Wargaming.net.*
