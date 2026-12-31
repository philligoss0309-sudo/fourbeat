# Hold notes and Expert difficulty

- Model and branch: Claude, `claude/holds-expert`
- Started from `dev` at commit c151433, with `claude/chart-quality` (PR 14) merged in. Merge that one first.
- Status: merged into `dev`
- Files this touches: `src/holds.ts` (new), `game.ts`, `types.ts`, `render.ts`, `main.ts`, `grade.ts`, `v11.ts`, `v12.ts`, `v15.ts`, `chart.ts`,
  `charts.ts`, `tracks.ts`, `drifa.ts`, `tutorial.ts`, `stage-menu.ts`, `index.html`, `own/`, `local/split.ts`, `tour/`, `public/charts/`,
  `scripts/charts/holds.py` (new), `public/sw.js` (cache name v70)

## What changed
- **Holds.** Hit the start as usual, then stay down to the end. Letting go in the last 0.2 s counts, and a slip under 0.18 s is
  forgiven. A finished hold pays 600 points before the multiplier. Letting go early ends the streak, takes 10 groove (a miss
  takes 24), counts as half a miss in accuracy, and rules out a full combo. A missed start asks for nothing more.
- After a pause the player has a second to press the lane again.
- **Tour.** Holds pay points only. They don't build or spend shields, and don't touch a Perfect streak. Letting go costs half a miss.
- **Expert** is a fourth level everywhere except online versus. Its timing windows are the same as on Hard.
- All 18 songs have a new Expert chart, 4.7 to 6.7 notes a second. All 72 charts have holds, 5 to 28 each, on notes where a new
  tone starts and rings on. One hold at a time, no double under it, and no other notes at all under a Chill hold. Chill, Normal and
  Hard lost a few notes that would have left no free thumb.
- Made charts (YouTube, SoundCloud, own songs) get holds and Expert from rules in `holds.ts` and `chart.ts`.
- The chart editor draws holds: turn on Holds and drag up, or keep a pad down while playing a note in.
- Chart links with holds or Expert start with 2. Links without them keep the old format, which older versions can read.
- The tutorial has a seventh lesson, on holds. The clean player in its test now keeps holds down.
- `song-end.test.ts` measures from the end of a last hold instead of its start.

## Measured
In the built game with a scripted player: holds kept on phone and desktop sizes, in all four looks, with the keyboard, in
local versus, and with a real touch that drifted off its lane. The editor draws, undoes and plays in holds.
A test holds every hold in all 72 charts and gets a full combo.

## Not tested
By hand or by ear. Controllers with holds. Cost per frame. Tour balance on Expert: the cost of a miss there (2.0) is a guess.

## Next step, if someone else picks this up
Expert in online versus: add `expert` to `DIFFICULTIES` in `src/online/room.ts`, `OnlineDifficulty` and the picker, and hide it while the relay or
another player's game doesn't know it. It needs a relay deploy, which needs Patrick's yes. Until then Expert becomes Hard there.
