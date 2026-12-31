# Glide: Slide and Sweep as one move

- Model and branch: Claude, `claude/glide`
- Started from `dev` at commit: 123375b
- Status: merged into `dev`
- Files this touches: `src/swipes.ts`, `src/swipe-view.ts`, `src/game.ts`, `src/input.ts`, `src/holds.ts`, `src/haptics.ts`, `src/audio.ts`, `src/render.ts`, `src/tutorial.ts`, `src/main.ts`, `index.html`

## What changed

- A Glide is two to four beads on neighbouring lanes, tied by a band. Nothing is held. `Note.glide` is set on every bead.
- Touch: land on the first and slide across, at any speed. Lanes must be reached in order. Each reached bead sounds on its own beat and scores Perfect.
- Keys: roll across the lane keys, or A / ; for the whole run. Controller: push a stick the way it runs.
- `placeGlides` runs after `placeSwipes` and turns quick runs already in the chart into glides, lining their lanes up. Hard and Expert may lose
  a few neighbours, which the last bead pays for. Same songs as swipes, and the same Options switch.
- `shareThumbs` leaves glides and their close neighbours where they are.
- A ninth How to Play lesson. Cache name v84 (v81 is `claude/feel`).

## Measured

- Chrome, scripted: phone touch, keys and a fake controller hit every note, glides included, when run one at a time. Runs side by side
  had one miss each on phone and keys; the phone's was a note the script never pressed, and neither came back alone.

## Not tested

- A real phone or controller, and the sounds by ear.
- Chill songs have no runs quick enough, so they get no glides.
