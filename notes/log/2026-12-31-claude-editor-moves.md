# Swipes, Slams and Glides in the chart editor

- Model and branch: Claude, `claude/editor-moves`
- Started from `dev` at commit: e50446e
- Status: merged into `dev` (pull request 44)
- Files this touches: `src/own/chart.ts`, `editor.ts`, `view.ts`, `songs.ts`, `own.css`, `src/versions/v11.ts` (mirror), `src/main.ts`, cache name

## What changed

- The editor has a row of tools: Tap, Hold, Swipe, Slam, Glide (keys 1 to 5). It replaces the Holds switch.
  - Swipe: tap to place, tap again to turn it, then once more to remove it, or drag sideways. Slam: tap a line. Glide: drag from the first lane to the last.
  - Up and down drags still scroll, except with Hold, where they stretch a note as before.
  - The pads use the same tool, also while the song plays. With Swipe, a flick across the pad aims it.
- `DrawnNote`'s third value is a hold's length, `'left' | 'right' | 'up' | 'slam'`, or `{ to, step }` for a glide. A glide is one item, so its beads can't come apart.
  Older versions read stored moves as plain notes.
- `tidy` keeps slams and glides clear of other notes, and turns outward swipes in the outer lanes inward (a phone reads them as Back).
- A glide's speed is the snap, halved or doubled into `GLIDE_GAP`.
- Links stay in formats 1 and 2. Moves use kinds 2 to 6 of format 2, which were free. Old links open as before (real ones are in the test).
  A version from before this one calls a link with moves broken.
- The notes Fourbeat makes for an own song now show their moves in the editor and keep them in the first edit and in links (`madeChart`).
  Before, changing one note turned the level's moves off.
- Mirror turns drawn moves round too. With Swipe Notes off they are taps, except in the editor's Test.

## Measured

- Chrome with touch at 390x664, 390x844 and 844x390: each move placed, turned, undone and played in with the pads. A link opened in a second browser,
  and its test run was hit without a miss (14 of 14, keys).

## Not tested

- A real iPhone, Safari and the sounds by ear.
- The editor doesn't warn when a move sits too close to other notes for two thumbs.
