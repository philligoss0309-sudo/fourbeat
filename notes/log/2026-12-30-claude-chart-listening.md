# How charts follow the music: what helps and what doesn't

- Model and branch: Claude, `claude/chart-listening`
- Started from `dev` at commit: a278b61
- Status: research, done. Patrick chose the fixes; they were built in `claude/melody-lanes` (pull request 24)
- Files this touches: `scripts/charts/` only

## What is here
- `split.py` splits a song into vocals, drums, bass and other. `listen.py` finds each part's hits and the melody.
- `score.py` scores charts. `compose.py` writes trial charts, one idea per word, into a dump.
- `bars.json`: 16th steps from each song's grid to the real beat 1. `own.dump.ts` runs songs through the players' own-music path.
- `charts.py`: `audit` reads dumps with holds again, and `lanes` can take a melody (`br`, `pull`). Its own output is unchanged.

## Measured (18 songs, mean, Chill / Normal / Hard)
| | Today | Same notes, melody lanes | One part at a time | Own-music path |
|---|---|---|---|---|
| Lane moves with the melody (50 is chance) | 50 / 47 / 51% | 87 / 84 / 84% | 86 / 85 / 86% | 48 / 52 / 48% |
| Fit to the strongest moments | .73 / .79 / .76 | same | .68 / .77 / .76 | .76 / .77 / .73 |
| Notes where nothing plays | 3 / 3 / 4% | 3 / 2 / 4% | 1 / 1 / 2% | 3 / 6 / 7% |
| Notes per song | 109 / 200 / 343 | same | 108 / 203 / 343 | 150 / 282 / 386 |
| Busy where the song is loud (correlation) | .55 / .72 / .74 | same | .78 / .71 / .71 | .53 / .45 / .47 |

- Melody lanes heard from the whole mix instead of the split parts: 60 / 57 / 60%.
- The writer and the score share one melody detector. Against pYIN on the voice it agrees on direction 79 to 85% of the time in
  neon-03, cherry-03 and sage-03, and 47% in cadence-01 (15 moves only).
- Beat 1: a beat tracker (Beat This, MIT) and chord changes show the grid's bar starts on the real beat 1 in 2 of 18 songs. In 10
  the grid starts one beat into the file, which starts on beat 1. cherry-03, sage-02 and cadence-02 are half a beat out.
  neon-01, cherry-01 and the Drífa songs are less sure.
- Corrected later the same day: the own-music column was first run at 44.1 kHz, but the game reads files at 11,025 Hz. The note counts and the
  beat 1 line are now from 11,025 Hz. The other own-music rows are still from 44.1 kHz; see the melody lanes log for a full rerun.
- The own-music path finds the real beat 1 in 11 of 18. Chord changes alone find it in 16 of 18, if the beat itself is right.
- Moving the writer's bar 1, or splitting the parts, changed the scores by little on their own.
- Drum hits stay within a few ms of the grid. sage-02 has swung 16ths, about 22 ms late, and drifa-02 is loose, up to 20 ms.

## Not tested
By ear or by hand. Holds, swipes, slams, glides and Expert were left out of the trial charts.

## Next step, if someone else picks this up
Built on `claude/melody-lanes`, see `2026-12-30-claude-melody-lanes.md`. Melody lanes need `holds.py` run again and `CHART_VERSION` raised.
