# Lite mode

- Model and branch: Claude, `claude/lite-mode`
- Started from `dev` at commit: f39f4f5 (the optimization pass, pull request 38)
- Status: merged (pull request 39) and live (pull request 40)
- Files this touches: `src/rules/settings.ts`, `src/rules/lite.test.ts`, `src/main.ts`, `index.html`, `public/sw.js` (cache v99)

## What changed

- A Lite Mode switch in Visuals, off by default. Patrick approved it on 2026-12-30 (Pacific).
- It keeps the dancer, notes and song, and leaves out the crowd, the neon crew and the moving background.
- It works by drawing with Calm Background on and the neon crew off (`drawnVisuals`). The player's own choices for those two are kept.
- Side visualizers stay, still, as they are with Calm Background.

## Measured

No graphics card, two pages at a time, CPU ms per frame, one run each (Tour was only run with Lite on):

| | off | Lite |
|---|---|---|
| Solo, Stage, phone | 36.2 | 13.2 |
| Solo, Stage, computer | 36.5 | 21.3 |
| Disc, phone | 45.6 | 14.9 |
| Chrome video, phone | 41.1 | 15.6 |
| Battle, phone | 29.0 | 18.1 |
| Local versus, computer | 30.3 | 17.7 |
| Menu, phone | 26.0 | 25.3 |
| Tour, phone | not run | 12.0 |

The switch was clicked on and off during a song and kept after a reload.

## Not tested

- Real phones, Safari, online versus.

## Next step, if someone else picks this up

- The menu costs the same with Lite on.
