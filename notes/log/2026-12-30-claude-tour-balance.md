# Tour balance

- Model and branch: Claude, `claude/tour-balance`
- Started from `dev` at commit: c151433
- Status: ready for review; numbers to be checked again once `claude/chart-quality` is in `dev`
- Files this touches: `src/tour/rules.ts`, `src/tour/catalog.ts`, `src/tour/tour.test.ts`, `scripts/tour-sim.ts`, `package.json`

## What changed
- `npm run sim:tour` plays whole tours on the real charts through the game's own scoring code. The simulator behind the first
  tuning was never committed; this one is.
- Difficulties are now in order. Before, the same share of missed notes was punished hardest on Chill and least on Hard.
- A miss costs less in a busy song and more in a sparse one (`missScale`), and later stops ramp up more gently. Stop 6, always the
  busiest song, used to end more tours than the headliner.
- Risk cards were traps. Glass Heels: misses +30%, was +50%. No Net: hits heal 35%, was nothing. Safety Catch also takes 15% off a miss.
- The two strongest safe cards are weaker. Encore Energy heals 5, was 8. Iron Mic takes 25% off a miss, was 30%.
- Ginger's broken streak costs 2 extra, was 4. Cherry's misses average the normal price, were 15% more. Sage's drain is 0.28 a second, was 0.35.
- Timing windows, notes, unlock conditions and saved tours are untouched.

## Measured
Share of tours finished, 400 simulated tours per row, everything unlocked, player picks for safety half the time, `--loose 1.25`.

| Difficulty | Notes missed | Before | After |
|---|---|---|---|
| Chill | 5% | 52% | 99% |
| Chill | 8% | 11% | 81% |
| Chill | 12% | 1% | 26% |
| Normal | 3% | 74% | 100% |
| Normal | 6% | 20% | 67% |
| Normal | 8% | 2% | 12% |
| Hard | 3% | 87% | 96% |
| Hard | 4% | 51% | 67% |
| Hard | 6% | 14% | 21% |

The older note's "missing about 3% won 8% on Hard" came from a player model that was not kept, so it can't be compared with these.

### With the new charts (`claude/chart-quality`), on branch `claude/tour-charts`
The new charts are more even, so `TRACK_HEAT`, `USUAL_DENSITY` and `MISS_COST` were set again. Same method as the table above.
Hard: 96 / 66 / 20% for players missing about 3 / 4 / 6%. Normal: 99 / 75 / 14% for 3 / 6 / 9%.
Chill: 99 / 84 / 26% for 5 / 8 / 13%. The test for running out of groove now counts `missScale`, since a miss costs more in its sparse chart.
On Hard the headliner now ends more tours than any other stop. `npm run sim:tour -- --density` prints the chart numbers.

### With hold notes and Expert (`claude/holds-expert`), on branch `claude/tour-expert`
The simulator plays holds and sometimes lets go early. Holds moved win rates by a few points at most, so the other levels keep their numbers.
Expert misses cost 2.9 (it was 2, set against the old numbers): 91 / 50% finished for players missing about 2.5 / 4%, against 93 / 64% on Hard.
A dropped hold now follows `missScale` like a miss. 300 tours per row.

## Not tested
- No real player's tour. The simulated players' timing and misses are guesses, and win rates move a lot with them:
  trust the comparison, not the exact percentages.
- Feel on a phone.

## Next step, if someone else picks this up
Rerun `npm run sim:tour` after chart changes. `USUAL_DENSITY` in `rules.ts` and `TRACK_HEAT` in `run.ts` come from the charts.
