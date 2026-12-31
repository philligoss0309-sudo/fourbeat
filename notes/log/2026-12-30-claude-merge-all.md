# The eight open pull requests, merged together

- Model and branch: Claude Opus 5.6, `claude/merge-all`
- Started from `dev` at commit: c151433
- Status: merged into `dev`
- Files this touches: everything pull requests 10 to 17 touch

Patrick asked on 2026-12-30: "Merge and push together".

## What changed

- Merged in this order: 11, 13, 14, 10 (first version), 17, 10 (refitted for the new charts, holds and Expert), 12, 15, 16.
- `src/main.ts`: 11 and 17 both changed the start of `onlineHost`. Both sides are kept.
- `src/tour/rules.ts`: the version from pull request 10 at 79e18c5.
- One cache name, `fourbeat-shell-v80`, above every branch's own.
- An invite link opened while the timing card is up now says to finish there first, as it does during a song.

## Measured

- 550 tests and the build pass.
- In headless Chrome, with a scripted player, on the combined build: a whole Expert song with all 15 holds kept, results and the unlock
  card, a finger drifting one lane during a hold (the hold survived), a finger sliding across lanes, Tour on Expert, the local versus
  face-off, and online versus on the local relay between a desktop host and a phone-sized guest who joined by link.

## Not tested

- Real phones, controllers, the live relay, sound by ear, and a real Tour.
- `scripts/smoke.mjs`, `iphone.mjs` and `android.mjs` stop at the menu: they wait for `#play-btn`, which the stage menu hides.
  They stop the same way on `dev` before this merge.

## Next step, if someone else picks this up

- Fix those three scripts to press `#sm-play`.
- The relay in `worker/` is not deployed. Expert online and the 10-minute invite hold wait for it, and for Patrick's yes.
