# Art and audio flourish across modes

- Model and branch: Claude Opus 5.6, `claude/flourish-music`
- Started from `dev` at commit: 916782e
- Status: in progress
- Files this touches: `src/audio.ts`, `src/main.ts`, `src/room-music.ts`, `src/local/`, `src/online/`, `src/tour/`, `src/own/view.ts`, `src/stage-menu.ts`, results and pause styles

Patrick asked on 2026-12-29 (Pacific) for the art and audio work Claude can do without new painted art or recordings.

## What changed

- Tour, versus and Your songs keep music on. It is the song that belongs to the screen, through a low-pass filter whose edge depends on the moment (`src/room-music.ts`): nearly shut before a stop, open after a win. The menu's Music on/off switch covers it.
- Local versus opens with both dancers and their recorded names, then a spoken 3, 2, 1, GO.

## Measured

## Not tested

## Next step, if someone else picks this up
