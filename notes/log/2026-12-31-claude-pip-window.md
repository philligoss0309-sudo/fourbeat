# Picture-in-picture window

- Model and branch: Claude Opus 5.6, `claude/pip-window`
- Started from `dev` at commit: 99eb04d, then merged 4772f2e (pull request 32)
- Status: merged into `dev` (pull request 33)
- Files this touches: `src/effects/` (new `pip.ts`, `pip-place.ts`), `src/tour/fight.ts`, `src/tour/controller.ts`, `src/stage/neon-crew.ts`, `src/stage/render.ts`, `src/rules/settings.ts`, `src/main.ts`, `index.html`, the cache name

## What changed

One small window that opens during a song, with three uses. The frame matches the look.

- Dancer cam: after the streak cut-in at 50, 100, 150 and 200. Your dancer live, then close up. A miss shuts it. Solo, Tour and online versus.
- Rival call: online versus, after the lead changes. The rival gloats, is shocked, then sulks.
- Static hijack: Tour, up to eight beats before an enemy arrives. It shows the lane the enemy will take, and `Fight.warning` picks that lane early so the two always agree.

Static comes before a call, and a call before the cam. The window waits for a cut-in or panel to finish.

Place: beside the board on a wide screen, where the right neon dancer shrinks to make room. On a phone, the row above the board between the combo and Pause, where accuracy and the badges fade while it is open. `placePip` returns null when there is no room.

Not in local versus or Battle. Off in Focus. Calm and reduced motion only fade it. Switch: Visuals, "Picture-in-Picture", on by default. The old streak cut-in is kept. Cache name v94.

## Measured

- 646 tests, type check and build pass.
- Looked at in Chromium: all three uses in all six looks at 1440x900 and 390x844; real streaks at 360x640 and 844x390; real Tour stops; an online lead change on the local relay at 1440x900.
- Drawing time per frame while open, in script: 0.1 ms median, 0.3 to 0.4 ms at the 95th percentile, in this container.

## Not tested

Real phones, Safari, Firefox, the live server. A real lead change on a phone-sized screen (the window was opened by hand there).

## Next step, if someone else picks this up

Battle and local versus have no spare room for it yet.
