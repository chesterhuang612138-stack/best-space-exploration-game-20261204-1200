# ASTRAEA — Deep Field Survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/chesterhuang612138-stack/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/chesterhuang612138-stack/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

make.fun bounty entry: "Make the best space exploration game" (https://make.fun/bounty/best-space-exploration-game-20261204-1200).

ASTRAEA is a complete, original 2D space exploration game that plays offline in a desktop browser from static files. You pilot the survey ship ASTRAEA around the star Helion and chart all eight of its worlds — an ocean world, a desert world, a ringed gas giant, an ice world, a volcanic world, a jungle world, a barren rock and a crystal world — each with its own look, survey value and log entry.

## How it plays

- **Fly:** WASD / arrow keys thrust; the ship drifts with real inertia, so burns must be planned. Click the chart to set a nav target and the ship flies there on its own.
- **Survey:** hold E (or Space) close to a world to scan it. A scan takes 2.5 seconds and costs fuel.
- **Fuel is the route:** thrusting burns fuel. Dock at a waystation to refuel, or salvage fuel cells drifting in the belt. Run dry and you drift — stranded.
- **Hazards:** drifting asteroids, pirate drones that chase and ram, and Helion's solar-flare ring, which burns hull.
- **Salvage:** fuel cells, repair kits and lost data caches are scattered across the chart.
- **Win / lose:** survey all 8 worlds to complete the mission. Lose your hull or your fuel and the mission fails.
- **HUD:** fuel and hull bars, survey count, score, credits and mission time; a live star-chart minimap; and a ship's log of everything found.

Synthesised WebAudio sound (engine hum, scan ticks, discovery chimes) with M to mute; P pauses; R restarts; Enter launches. Best score is kept in local storage.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` directly from any static server — the game makes no network requests.

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the page; `game/src/main.js` — the game loop and screens
- `game/src/config.js` — tuning constants and the star chart (planets, stations)
- `game/src/world.js` — the simulation: physics, scanning, hazards, win/lose
- `game/src/render.js` — all canvas drawing: chart, ship, HUD, minimap, log
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised sound, no audio files
- `game/src/shots.js` — the autopilot that stages the deterministic screenshots (`?shot=start|play|survey|end`)
- `game/src/random.js` — seeded randomness (same seed, same chart)

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
