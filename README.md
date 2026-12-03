# best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/nindafahila/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/nindafahila/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down 2D canvas racing game built for make.fun's **"Make the best racing
game"** bounty ($100 in USDC). No libraries, no network, no assets — every
pixel is drawn from code.

## Run it

```sh
node serve.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=xqemgw87&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>

## Play

Open `game/index.html` in a browser, or run `node serve.ts` and visit
http://localhost:8080.

- **WASD / arrows** — drive · **Space** — handbrake drift · **P** — pause ·
  **R** — restart · **M** — mute · **Esc** — menu
- Click the circuit and car cards on the title screen, or use keys **1–3**
  (circuit), **4–6** (car), **L** (3/5 laps), **Enter** to race.

## The game

- **3 circuits** — Ember Bay Loop (fast sweepers by the bay), Serpent Cliffs
  (S-curves, grip wins), Harbor Lights (tight street circuit). Each is a
  closed Catmull-Rom spline with its own scenery: lakes and sand, cliff
  rocks, or warehouses, plus trees, tyre stacks and grandstands.
- **3 cars** — Comet Dart (open-wheeler, fastest, loosest), Bulwark GT
  (balanced), Kancil Rally (slowest top speed, sticks like glue).
- **8 cars on the grid** — you start last, P8, against 7 AI rivals with
  distinct pace (Rani 0.97 … Maya 0.85), rubber-banding, overtaking and
  anti-stuck rescue.
- **Racing** — 3 or 5 laps, 3-2-1 start lights, boost pads (+35% for 1.5 s),
  grass that slows you, walls that bounce you, real drift physics
  (velocity-vector slide, tyre smoke and skid marks), car-to-car collisions,
  live position tower with gaps, minimap, lap/best-lap timing saved per
  circuit and car, and synthesised WebAudio (engine, skid, beeps, fanfare).

## Structure

- `main.ts` — submission entry: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` (see the make.fun kit).
- `serve.ts` — tiny static server for local play (port 8080).
- `shots.json` — the four deterministic screenshot scenes (`?shot=…&seed=7`).
- `game/index.html`, `game/style.css` — page and canvas shell.
- `game/src/config.js` — circuits, cars, drivers, constants.
- `game/src/random.js` — seeded PRNG + angle/clamp helpers.
- `game/src/track.js` — spline, resampling, curvature, scenery.
- `game/src/physics.js` — velocity-vector car model, walls, boost, collisions.
- `game/src/ai.js` — rival driving: aim point, corner speed, rubber-band.
- `game/src/race.js` — countdown, laps, positions, results, effects.
- `game/src/render.js` — background, track, cars, HUD, title, results.
- `game/src/input.js` — keyboard + mouse.
- `game/src/sound.js` — synthesised WebAudio.
- `game/src/shots.js` — deterministic screenshot scenes.
- `game/src/main.js` — fixed-step loop and screens.

## Verification

- Headless Node simulation: 54 combinations (3 circuits × 3 cars × 6 seeds),
  3 laps each — all finish, no NaN, no stalls, tight field.
- Screenshots are real renders of the game code (`?shot=start|race|drift|
  finish&seed=7`), 1280×720 JPEG.
- `main.ts` run twice produces byte-identical output.
- `game/` contains no network calls (`http`, `fetch`, `eval`).

## License

MIT — see `LICENSE`.
