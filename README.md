# PUSARAN — fly the figure, the smoke you leave is the only score

[![best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/CodingRangga22/pusaran/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/CodingRangga22/pusaran/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

An air display game. You fly an aerobatic monoplane through a programme of figures in front
of a crowd, smoke on. Five judges score the smoke you leave in the sky against the ideal
trace of each figure: its shape, its size, where it sits in the display box, whether it is on
the show axis, and how much of it you painted. Fuel and smoke oil run out, gusts cross the
box, the airframe tires, and every show ends with a graded landing.

**Content in this build:** 6 venues (Teluk Selasih, Pulau Kenari, Lembah Hijau, Tanjung Batu,
Kota Pelabuhan, Sawah Luas), each with its own coast, terrain, light and wind; 24 shows;
20 figures; 4 aircraft; 24 refits (6 per aircraft); 72 medals; 3 programme lengths;
39 decisions across the shows. Special shows: formation pass behind a lead aircraft,
ribbon cut between two masts, night shows with floodlit smoke, and dead-stick demos that
cut the engine at high key and glide to the runway.

![cover](screenshots/1-cover.jpg)

## Play

Open `game/index.html` through any static server, for example:

```
node serve.ts        # then open http://localhost:8080
```

No build step, no libraries, nothing loaded over the network.

| Key | Does |
|---|---|
| W / S or ↑ / ↓ | stick forward / back (pitch) |
| A / D or ← / → | roll |
| Q / E | rudder |
| Shift / Ctrl | throttle up / down (mouse wheel too) |
| X | smoke on / off (right mouse button too) |
| Space | flaps; brakes on the ground |
| T | auto-trim on / off (on by default) |
| J / K | answer the decision box |
| C | chase / cockpit view |
| O | autopilot |
| P · R · M · Esc | pause · restart show · mute · back to the board |

On the board: ↑ ↓ pick a show, 1–6 pick a venue, ← → change the programme length, Tab moves
to the hangar (← → browse aircraft and refits, Enter buys or selects), Enter flies.

The mouse alone also plays: drag to fly, right-click for smoke, wheel for throttle, click a
venue, show, length, aircraft or refit on the board, the decision buttons and the debrief.

## How a show works

1. Pick a show and a programme length on the career board; buy refits with your credits.
2. Fly the run-in to the gold entry ring inside its speed and height window.
3. Fly the figure along the dotted ideal trace with smoke on. Leaving the box, busting the
   hard deck or crossing the crowd line costs marks or voids the figure.
4. The judges' marks, your smoke against the ideal and what cost points appear as you exit.
5. Decisions arrive mid-show: push through a gust or reset, paint or save smoke oil, fly the
   hard figure on a tired airframe or substitute an easier one.
6. Land on runway 09/27. The landing is graded and its points count.
7. Every venue has a home display pilot whose best run is already on the board: the HUD
   shows the live gap ("LEADING ARUM BY 46 PTS") and their best line through each figure
   is drawn as a dashed blue ghost, labelled from the rival panel.
8. Throttle & turn discipline: through every figure the HUD shows a live percentage for how
   steadily power and bank were held (throttle travel beyond a calm rate, and sharp changes in
   roll rate, both cost). Its grade sets the figure's pay: A x1.2, B x1.1, C x1.0, D x0.9.
9. The judges mark as you fly: from a fifth of the way through a figure, the judges' row shows
   their marks for the trace so far against the ideal so far (same judges, same spread as the
   final marks), then switches back to the last figure's marks once it is flown.

## Checks

```
node tools/level-lint.mjs        # every show reachable and flyable, every figure has an ideal trace
node tools/autopilot-check.mjs   # every show at every length flown and scored with no human input
node tools/keyboard-check.mjs    # every show flown through the keyboard input layer alone
node tools/take-screenshots.mjs  # the four screenshots, rendered by the game's own code (Chrome)
python tools/finish-screenshots.py m1
python tools/smoke-check.py with.png nosmoke.png X Y   # cover: brightest smoke within 40 px of the tail
python tools/brightest-check.py shot.png X Y         # brightest pixel of the whole frame within 40 px of the tail (run by take-screenshots)
MAKEFUN_OUTPUT_DIR=out node main.ts   # the hand-in: game/, screenshots/, dossier.json
```

## Layout

`game/src/` holds one file per job: `flight-model.js`, `wind.js`, `figure-trace.js`,
`figure-score.js`, `smoke-trail.js`, `fuel-smoke.js`, `damage.js`, `landing.js`,
`display-box.js`, `terrain.js`, `aircraft.js`, `shows.js`, `career.js`, `rival.js`, `discipline.js`, `show-run.js`,
`repositioning.js`, `autopilot.js`, the renderers (`render-world.js`, `render-aircraft.js`,
`render-hud.js`, `panel.js`, `render-screens.js`, `ui-fit.js` for the text-overflow assert),
`camera.js`, `input.js`, `audio.js` and `main.js`.

Entered in the make.fun [best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200).
MIT licence.
