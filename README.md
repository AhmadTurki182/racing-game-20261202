[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/AhmadTurki182/racing-game-20261202/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/AhmadTurki182/racing-game-20261202/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Lumen Circuit

A top-down 2D canvas racing game for make.fun's **best-racing-game-20261202-2000**
bounty: three laps of a floodlit circuit against three AI rivals, with a countdown
start, checkpoints, lap and total times, and a finish screen. The whole circuit fits
on screen at once — one screenshot shows the track, the cars, the lap counter, the
speed readout and the chequered start/finish line.

The circuit is a sweeping loop with a fast right-hand sweeper, an S-section across
the top, and a tight hairpin down the left side. Corners reward braking early: the
rivals brake for each bend by its radius, and so should you.

## How to play

- **Arrow keys / WASD** — up accelerates, down brakes (and reverses), left/right steer.
- **Mouse** — hold the button to steer toward the pointer and floor the throttle.
- **P** pauses, **M** mutes, **R** restarts, **Space** starts / races again.
- 3 laps. A lap counts only after every checkpoint on the loop is passed, so cutting
  across the infield never fakes a lap. Off the asphalt the car slows down; the
  kerbs and walls are hard — rubbing them costs speed and leaves sparks.
- Beat **Mira Sol**, **Kip Vane** and **Dara Quinn**. They drive the same rules you
  do, brake for corners by radius, and stay close for the whole race.

## Run it

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Open `game/index.html` in desktop Chrome. No build step, no network requests:
every asset is drawn in code and every sound is synthesized with WebAudio.

## Structure

- `game/index.html` — the page: a full-screen canvas and a screen-reader status line.
- `game/src/config.js` — tuning numbers, colours, the track's control points, the drivers.
- `game/src/track.js` — the circuit: Catmull-Rom centreline, nearest-point lookup,
  curvature and checkpoints.
- `game/src/world.js` — the race: car physics, wall and car collisions, the AI
  rivals, lap counting by checkpoints, sparks, smoke and skid marks.
- `game/src/render.js` — everything the eye sees: grass, stands, kerbs, the
  chequered line, four cars told apart by silhouette, and the HUD.
- `game/src/input.js` — keyboard and mouse (steer + hold-to-drive).
- `game/src/sound.js` — synthesized engine, scrape, beeps and finish fanfare.
- `game/src/random.js` — the seeded generator behind repeatable races.
- `game/src/shots.js` — the screenshot scenes: each plays the real rules forward
  with an autopilot (`?shot=start|play|battle|end&seed=1`).
- `game/src/main.js` — boot and the fixed-step loop; title, countdown, race,
  paused and finished screens.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output`
  and writes `dossier.json`.
