# Battle mode against the computer

- Model and branch: Claude, `claude/battle-mode`
- Started from `dev` at commit: c8ef3a3
- Status: approved by Patrick 2026-12-30, merging into `dev` as pull request 27 with the versus and Tour effects (PR 28) and smaller menu frames (PR 26). Not on the test site or `main` yet
- Files this touches: `src/battle/` (new), `src/main.ts`, `src/swipes.ts`, `src/audio.ts`, `src/stage-menu.ts`, `src/stage-menu.css`, `src/backdrop.css`, `index.html`, `public/sw.js` (cache v91) and the tests that name the cache

## What changed

Patrick chose "Versus the computer first" (2026-12-30): turns, attacks and fog on Barefoot Drift, on a separate branch, with no change to the online server.

- Versus > Battle, on phones and desktops. You play your picked dancer against Sage, or against Neon if you are Sage.
- One match is about 65 seconds of Barefoot Drift, bars 7 to 42: eight two-bar turns, the eight bars without drums, then the drop.
- Trade: a turn's notes come from the song's own chart, as taps, and end in a swipe that passes the board. Every turn is worth the same.
- Throw: the winner of the trade throws first, and that attack lasts 16 beats instead of 8. Left Static, up Blackout, down Fog, right Quake. The same swipe within 0.17 s blocks; within 0.055 s it goes back to the thrower.
- Fog hides the far half of the lanes, so notes show for about half the usual time.
- Drop: both boards play, with what got through. Attacks only draw over the board; notes and timing never move.
- `rules.ts` is pure and takes its random numbers from outside, so an online battle can reuse it. `act.ts` draws attacks, `mode.ts` is the screens and input.
- Downward swipes are new, and only Battle reads them (`SwipeTracker.read`, `StickSwipes.read`, key B).

## Measured

- `npm test`: 623 tests pass, 23 of them new. `npm run build` passes.
- Scripted whole matches in headless Chromium: 390x844 and 360x640 with touch events, 1280x760 with keys, 1280x760 with a simulated controller. No page errors. Also checked by screenshot: 844x390, notes that scroll up, pause and resume, and leaving during loading or a match, which puts the player's song back.

## Not tested

- By hand, by ear, on a real phone or with a real controller. Speed on a phone: the drop draws the rival's board a second time for the small live view.
- Whether the computer is a fair rival at each level. Its numbers are in `RIVAL_SKILL` and are guesses.

## Next step, if someone else picks this up

Patrick plays it. After that, only with Patrick's yes: online Battle (the relay needs new messages), and other songs (each needs its own `BattleForm`).
