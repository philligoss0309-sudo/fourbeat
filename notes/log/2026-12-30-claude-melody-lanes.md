# Lanes follow the melody, real beat 1, better charts for players' own songs

- Model and branch: Claude, `claude/melody-lanes` (contains `claude/chart-listening`)
- Started from: `dev` a278b61, later merged with `dev` 49e9925
- Status: pull request into `dev`. Patrick asked for the proposed fixes on 2026-12-30; merging and the test site are theirs to decide.

## Files touched
`src/charts.ts`, `public/charts/*.json`, `src/drifa.ts`, `src/tracks.ts`, `src/chart.ts`, `src/own/`, `src/tour/run.ts`, `src/main.ts` (where it
passes the first beat), `scripts/charts/`, `public/sw.js` (v88).

## What changed
- Built-in charts: only the lanes changed, on all four levels. Every note's time, every double and every hold is where it was. `CHART_VERSION` is 6.
  `scripts/charts/tune.py write <dump>` writes them. It needs the split parts from `split.py` and a dump that includes holds and Expert.
- `barOffset` on every track is a real beat 1, from `BAR_BEATS` (same numbers as `bars.json`, and a test keeps them equal). Bar lines, the pads'
  strongest pulse, beat feedback, menus, the count-in and Tour's starting point use it. `firstBeatOffset` is still the grid the charts and
  move cues count from: do not change it.
- Players' own songs: beat 1 now comes from chord changes with a vote from the drums, and from the drums alone when every bar has the same notes.
  Chill, Normal and Hard keep the strongest, best spread moments of each bar. Expert keeps everything. The pacing reads saved hits, so songs already added get it; hand-drawn
  charts do not change. Beat 1 of a song already added changes only when the player presses "Find the beat again".
- YouTube and SoundCloud charts are unchanged.

## Measured (18 built-in songs, Chill / Normal / Hard / Expert)
| | Before | After |
|---|---|---|
| Built-in: lane moves with the melody (50 is chance) | 50 / 47 / 51 / 49% | 87 / 84 / 83 / 80% |
| Built-in: same, after holds become taps and notes are shared between thumbs | not run | 87 / 84 / 82 / 75% |
| Own path: notes per song (built-in: 109 / 200 / 343 / 450) | 150 / 282 / 386 / 456 | 111 / 203 / 330 / 456 |
| Own path: real beat 1 found | 11 of 18 | 16 of 18 |

- Own path, fit to the strongest moments: .71 / .78 / .78 before, about .71 / .75 / .79 after (Chill was measured at a slightly lower pace, 92 notes).
- The two beat 1 misses are neon-02 and drifa-02. drifa-02 is read at double tempo, so its bars are half as long.
- The beat 1 weights were tuned on these same 18 songs, so expect less on songs it has not met.
- The melody score uses the detector that the writer uses, so it flatters the result.

## Not tested
By hand or by ear. Real phones. Songs outside the game's own. The built game was opened at phone size in Chromium: one built-in song and one
song added from a file both played, with no errors.

## Next step, if someone else picks this up
Patrick plays it. `claude/moves-by-sound` builds on this and should rerun its move placement on the new lanes.
