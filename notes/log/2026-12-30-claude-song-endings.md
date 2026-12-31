# Songs that end in silence

- Model and branch: Claude, `claude/song-endings`
- Started from `dev` at commit: 916782e
- Status: merged into `dev`
- Files this touches: `game.ts`, `own/tempo.ts`, `own/songs.ts`, `audio.ts` (`fadeOutFile`), a few lines in `main.ts`,
  `local/split.ts` and `tour/controller.ts` (`frame`)

## What changed
Patrick asked for one answer to songs whose file goes on in silence, which left a long empty chart.
- Every run now ends at most 4 s after its last note (`runEnd` in `game.ts`), whatever the file's length. All modes use `Run`,
  so built-in songs, own songs, drawn charts, Tour and both versus modes follow it. A gap in the middle never ends a song.
- The music fades out as the results come, also at practice speeds and in versus, because it can still be playing now.
- Reading an own song stops at the end of the music (`musicEnd`), so hiss or a click in the silence gets no notes.
  Own songs added earlier lose such stray notes when they load (`dropStrays`).

## Measured
In Chrome, a 40 s cut with 60 s of silence or hiss added ended at 43.7 s and 43.6 s (file: 100 s). Local versus on Hyperdrive
Neon ended at 88.6 s, last note 84.8 s.

## Not tested
A real phone, online versus against another player, and a Tour stop played to its end in a browser.

## Known limits
- An outro with music but no notes is also faded after 4 s.
- YouTube and SoundCloud: the game can't hear them, so the made-up beat, and the notes, run through a silent ending.
- Dense notes already saved in loud hiss stay until the song is added again or its tempo is changed.
