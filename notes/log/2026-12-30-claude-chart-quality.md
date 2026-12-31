# Better charts for the built-in songs

- Model and branch: Claude, `claude/chart-quality`
- Started from `dev` at commit: c151433
- Status: merged into `dev`
- Files this touches: `public/charts/*.json`, `src/charts.ts` (new), `tracks.ts`, `drifa.ts`, `main.ts` (where a chart is picked),
  `v11.ts` and `v12.ts` (bests and ghosts), `scripts/charts/` (new), `public/sw.js` (cache name v69)

## What changed
Of 54 charts (18 songs, Chill, Normal and Hard), 35 are new, 12 had weak sections replaced, 7 stayed.

- The eight songs without a chart file used a drum pattern made from the tempo alone, so the notes ignored the song. All 24 are
  new and live in `src/charts.ts`, in the code because these songs work offline from the first visit.
- Six of those eight Chill charts never, or almost never, used one of the four lanes. All charts now use all four.
- Their Chill and Normal charts were up to twice as busy as the other songs'. All songs now sit at 1.1 to 1.7 notes a second on
  Chill, 2.3 to 3.2 on Normal, and 3.2 to 5.1 on Hard.
- The ten songs with a chart file keep what was good. A level was replaced when the new one fits the music clearly better,
  otherwise only its weak blocks.
- `chartFromAccents` is unchanged. It still serves YouTube, SoundCloud and players' own songs. Its Chill rule can leave a lane
  empty there too.
- The Expert blocks are untouched. `type: hold` and `durationSec` were kept wherever the note survived.
- Bests and ghosts remember the chart edition (`CHART_VERSION`). A chart with fewer notes has a lower top score, so against a best
  from another edition the better accuracy wins. Nothing is deleted.
- `TRACK_HEAT` in Tour still holds the old densities; the Tour balance work updates it.

## Measured
`fit` is how much of the music's strongest moments a chart catches, against the best possible with that many notes. It uses a
different onset detector from the one that writes the charts. Weak = share of 4-bar blocks with a flagged problem.

| Level | Fit before | Fit now | Weak before | Weak now |
|---|---|---|---|---|
| Chill | 0.69 | 0.74 | 46% | 9% |
| Normal | 0.73 | 0.82 | 58% | 7% |
| Hard | 0.67 | 0.77 | 45% | 3% |

Fit fell on five of the new charts: Barefoot Drift Chill (-0.09), Hyperdrive Neon Normal (-0.05), and by 0.02 or less on three
others. They were replaced anyway for the empty lane, the density or the repeats.
In the built game, all 54 charts load with the right notes. Three ran to the results screen with no input, and autoplay
hit 180 of 180 in the first 40 seconds of Overclocked Rush on Hard. A test plays every chart without a miss.

## Not tested
By hand or by ear. The measurements can't say whether a pattern is fun.

## Next step, if someone else picks this up
How to run the check is at the top of `scripts/charts/charts.py`.
