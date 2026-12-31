# Progress backup

- Model and branch: Claude, `claude/progress-backup`
- Started from `dev` at commit: e50446e
- Status: merged into `dev` (pull request 43)
- Files this touches: `src/app/backup.ts`, `backup-panel.ts`, `backup.css` (new); small hooks in `index.html`, `src/main.ts`, `src/menu/stage-menu.ts`, `src/menu/cuts.ts`, `src/own/view.ts`, `src/rules/input.ts`, `src/app/zoom.ts`, `src/style.css`, `src/versions/v12.ts`; cache v102

## What changed

- Menu, **Backup**: save everything as a `.fourbeat` file, or copy a text code. Either one opens on another device. No server, no account.
- The file holds scores, unlocks, streak, Tour, stories, settings, ghosts, own songs and charts, and (a tick box) their music files. The code leaves out ghosts and own songs.
- Restoring merges: the better score, the higher count and every unlock from either side stay. Worn cosmetics and settings come from the backup.
  Sound timing, Lite mode, the Bluetooth setting and touch layout stay as they are on the device.
- A song restored without its music waits in "Your songs" until the same file is added again, then gets its notes and id back.
- A new save key must be added to `BACKED_UP` or `LEFT_OUT` in `src/app/backup.ts`. A test fails otherwise.
- A backup can come from a stranger, so everything read from one goes through the game's own checks.

## Measured

- With 72 best scores the code is about 2,900 characters. With 72 ghosts and a 309 KB song the file is 1.0 MB.
- Chrome, phone and desktop sizes: file to a new browser, code to a new browser, file without music and the music added afterwards, a cut code. The restored song played.

## Not tested

- A real iPhone: the share sheet's "Save to Files", and opening the file from Files. Safari and Firefox.
- A very large music library.

## Next step, if someone else picks this up

- None planned.
