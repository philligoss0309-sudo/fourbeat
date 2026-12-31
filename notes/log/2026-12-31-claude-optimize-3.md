# Lighter on every device

- Model and branch: Claude, `claude/optimize-3`
- Started from `dev` at commit: 5a9a00d
- Status: merged (pull request 38) and live (pull request 40)
- Files this touches: `src/stage/` (`render`, `fan-crowd`, `layer`, `cutin-canvas`, `visual-feedback-view`, `backdrop`), `src/looks/`
  (`worlds`, `scenes`, `shiny`, `grid`, `sprites`, `index`), `src/effects/pip.ts`, `src/menu/stage-menu.ts`, `src/local/split.ts`,
  `src/battle/mode.ts`, `src/main.ts`, `public/sw.js` (cache v98)

## What changed

- The stage's edge shading is painted into its still part instead of blended over the whole stage every frame.
- Each look is split into `floor` (still, under), `backdrop` (moves) and `shade` (still, over). The still parts are painted once and copied.
  The painted stage is no longer drawn under the four looks that hide it.
- The disc's label is a small hub and 24 marks, not a second full-size picture. Lane fades and the crowd's flash rim are copied pixel for pixel.
- Overlay canvases hidden for two seconds give their pixels back.
- Crowd loops are unpacked when groove or the streak gets near them. All of a pair's files still download before the song.
- The main stage and the menu let go of their pictures while Battle or local versus plays, and a finished match is freed at once.
- The picture-in-picture window keeps a 1024 px copy of each stage picture, not the 2048 px original.

## Measured

No graphics card, two pages at a time, `dev` against this branch. CPU ms per frame:

| | dev | here |
|---|---|---|
| Solo, Stage, phone (mean of 2) | 34.9 | 30.8 |
| Solo, Stage, computer (mean of 2) | 34.8 | 32.5 |
| Tour, phone (mean of 2) | 20.2 | 17.9 |
| Battle, phone (mean of 2) | 29.9 | 25.3 |
| Local versus, computer (mean of 2) | 33.4 | 30.3 |
| Menu, phone (mean of 2) | 25.2 | 25.5 |
| Vector grid, phone | 47.5 | 41.2 |
| Disc, phone | 53.7 | 41.3 |
| PC player, phone | 47.2 | 36.8 |
| Candy phone, phone | 48.7 | 35.7 |
| Chrome video, phone | 44.3 | 34.3 |
| Disc, computer | 47.6 | 36.1 |

Memory on a phone-sized page, from Chromium's own report: 45 s into a song, heap 284 to 170 MB and graphics memory 116 to 26 MB.
Battle, heap 328 to 268 MB and graphics memory 144 to 80 MB.

Pictures at the same moments on both builds: Stage differs by at most 3 of 255 levels, the other looks by at most 10, except the edges of the
disc's marks (up to 24, on 0.02% of pixels) and the picture-in-picture window (up to 25, on 0.03%).

Tried and left out: fonts served by the game (first paint 1.7 s against 1.6 s on a slowed phone connection), and sprites for the crowd glow (more memory,
nothing gained on a real graphics chip). Splitting the script was not tried: small gain expected, and an old page could ask for a file a new release removed.

Checked: menu, Battle, menu, local versus, menu, song in Chromium, and menu, song, pause, Battle, menu in Firefox 162, without page errors.
`smoke` and `android` scripts pass. `iphone` stops at Safari's engine, which is not installed here.

## Not tested

- Safari, any real phone, online versus, sound by ear.

## Next step, if someone else picks this up

- The software-drawn cost left in a song is spread thin: nothing but the dancer and the neon bursts is above 1.5 ms on Stage besides the crowd glow.
