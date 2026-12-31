# Notes lined up with the drums in the built-in songs

- Model and branch: Claude, `claude/note-timing`
- Started from `dev` at commit: be830e7
- Status: merged into `dev`
- Files this touches: `tracks.ts`, `drifa.ts`, `public/charts/*.json`, `chart.test.ts`

## What changed
Patrick said "make the correction" after hearing that the drums land about 35 ms after the notes. Every song's `firstBeatOffset`
and every chart time moved later by that song's own measured amount, 30 to 37 ms. Lanes, beats and note counts are unchanged.
`CHART_VERSION` was added so browsers fetch the new chart files without downloading the music again.

## Measured
For each song, the loudness was averaged in 1 ms steps around every beat, and the steepest rise taken as the drum's attack.
Before: the attack came 28 to 35 ms after the grid, in all 18 songs and in each third of nearly every song. After: 2 to 3 ms before it,
which is the middle of the rise. The even error points to the tool that first measured the offsets.

## Keep in mind
A player who had set a timing offset to make up for this should set it again. The note times and the drums of a song must be
changed together: `tracks.ts`, `drifa.ts` and the chart file.

## Not tested
By ear, on a real phone.
