# Chart editor

- Model and branch: Claude, `claude/chart-editor` (on top of `claude/own-music`)
- Started from `dev` at commit: 0f684be
- Status: merged into `dev`
- Files this touches: `src/own/chart.ts`, `src/own/editor.ts` (new), `src/own/view.ts`, `main.ts`, `audio.ts`

## What changed
Patrick asked for a chart editor. Menu, Your songs, pick a song, Edit the notes. A player can also make a new chart for one of
the shipped songs ("Make your own chart for a Fourbeat song"). That is an `OwnSong` with `base` set and no file; the shipped
chart is never touched. Each level starts with the notes the game made and becomes the player's own at the first change.

Notes are `[tick, lane]` with 24 ticks to a beat, counted from the first beat (`chart.ts`). A small tempo or first-beat change
carries them along, while Half, Double and Half a beat keep them on the music (`moveGrid`).

Test plays from the current place through the normal play screen and returns to the editor (`chartTest` in `main.ts`). Tests
never save bests or unlocks. Changing a level clears its old best.

Share makes a link, `#chart=1…`, that holds the notes and names but not the music. Links are checked by `decodeChart`, because
they come from strangers. For the player's own files, the friend picks their copy and `findShift` lines the notes up with it.

## Not tested
A real phone, and the phone's own share sheet.
