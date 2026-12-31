# Your own music files

- Model and branch: Claude, `claude/own-music` (on top of `claude/optimize-2`, the looks)
- Started from `dev` at commit: 0f684be
- Status: merged into `dev`
- Files this touches: `src/own/` (new), `main.ts`, `stage-menu.ts`, `tracks.ts`, `audio.ts`, `index.html`

## What changed
Patrick asked for songs from the player's own files. Menu, Your songs (also the page before Neon's songs, or drop files on the
menu) adds MP3, M4A, WAV and so on. `src/own/tempo.ts` finds the tempo, the first beat and the hits, and the normal chart
maker turns those into notes. The setup page plays the song with clicks and lets the player change the tempo and first beat.

An added song becomes a normal `Track` with an id that starts with `own:` (`setOwnTracks` in `tracks.ts`), so counts, rewind,
practice sections, bests and looks work on it. It is not in `TRACK_LIST`, so Tour, versus and unlock progress ignore it.
Files stay in this browser (IndexedDB) and are never sent anywhere. `OwnSong.charts` is reserved for the chart editor.

## Measured
On the game's 18 songs the tempo is right on all 18 (the 88 BPM one reads as its double, 176), and the beat is on
the right half on 16. A 90 second song takes about 0.9 s to read in Chrome and 1.2 s in WebKit.
WebKit: a failed write to two stores at once blocks the database for good, so each write uses one store.

## Found on the way, not changed
In the shipped songs the kick lands about 35 ms after the grid that the charts use, in all 18 songs. Ask Patrick before
changing it: it moves every note.

## Not tested
A real phone. Songs whose tempo drifts (live recordings) get notes on a steady grid, and the page warns about them.
