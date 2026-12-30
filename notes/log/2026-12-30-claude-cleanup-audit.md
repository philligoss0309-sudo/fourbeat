# Clean up, optimize, audit

- Model and branch: Claude Opus 5.6, `claude/cleanup-audit`
- Started from `dev` at commit: 96d1d36
- Status: done, waiting for Patrick
- Files this touches: `src/style.css`, `src/main.ts`, `src/audio.ts`, `src/motion.ts`, `src/online/controller.ts`, small removals in ten others

## What changed

- 26 style rules and 6 animations that nothing on the page can match are gone, with 12 constants, types and functions nothing used. No asset or feature was removed. Kept on purpose: the unused Drífa hooks and the menu line transcript, which describe staged content.
- `src/motion.ts` holds the one check for the device's reduced motion setting. It was written out in 13 places, some of them every frame.
- Each filtered menu track lets go of its filter when it stops. Before, one stayed connected per screen change.
- Online results are put in order once, not every frame.
- Cache name raised to v68.

## Measured

- Styles 156.8 kB to 153.2 kB. Script size is unchanged at 866 kB (293 kB compressed).
- A profile of startup, the menu, Tour and a song in Chrome found no large cost left in game code: drawing dominates. The menu and Tour spend 1 to 3% of the time in it.
- Splitting Tour, versus and Your songs out of the first download would save about 70 kB compressed (estimate from sizes). Not done: it adds a wait on first open and more offline files, next to megabytes of art.
- Eight rounds through Tour, Your songs and local versus: memory 36.4 to 37.2 MB, page elements unchanged at 1426, never more than one menu track playing. Same on phone size, and with Vector grid, Chrome and Flip phone. No errors or missing files.
- Seen for the first time with the new lights: Tour win and online results. Both right.
- Offline after one visit: Tour opens and a song plays.
- Text put into the page: online names can only be the relay's generated guest names, and song names are escaped. No keys or passwords in the repo.

## Not tested

- By ear, real phones, YouTube, SoundCloud. Other browsers are being checked in `claude/browsers`.

## Open

- `npm audit` lists 3 problems (2 critical) in the test tool, vitest. None are in what players download. The fix is a major version change, so it is left for a separate piece of work.
