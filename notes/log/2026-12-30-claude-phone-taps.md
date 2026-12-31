# Taps instead of holds on phones

- Model and branch: Claude, `claude/phone-taps`
- Started from `dev` at commit: 27893dd
- Status: merged into `dev`
- Files this touches: `holds.ts`, `game.ts`, `types.ts`, `settings.ts`, `tutorial.ts`, `main.ts`, `index.html`, `public/sw.js` (v82; v81 is
  `claude/feel`, v83 is meant for `claude/swipes`). New: `thumbs.test.ts`

## What changed
Patrick: "I don't like hold notes for phone. When just using two thumbs it get impossible."
- **Holds are taps when playing by touch**, on every level and in every mode. `playsByTouch` goes by what played the last lane. Before the
  first press, a touch screen without a controller counts as touch. It is decided when a song starts. Switch: Options, "Hold Notes on Touch", off.
- **A tapped hold pays the hold's bonus** (`tail` on the note), so the top score is the same as on a computer.
- **Two thumbs, one per side.** `shareThumbs` moves notes across the board where one thumb would play twice within 0.165 s. Times and note
  counts stay the same. `thinDoubles` then turns a double inside a run into a single note, only in charts made on the spot (YouTube,
  SoundCloud, own songs without a drawn chart). Charts the player drew keep their lanes and notes.
- The tutorial has six lessons on touch, without the hold lesson.
- All of it runs in `forPlayer` in `main.ts`, the last step before `game.load`. The saved charts are untouched, so no `CHART_VERSION` change.

## Measured
- Built-in songs: top score by touch is 99.97 to 100% of the one with holds. No thumb plays twice within 0.15 s. Before, that happened a
  handful of times per song on Expert. Drífa's third song keeps 9 (Hard) and 19 (Expert) at 0.153 s.
- Made charts at 80 to 174 BPM: up to 7% of doubles' notes go on Hard and about 10% on Expert, so the top score there is up to 6% (Hard) and
  11% (Expert) lower by touch. Accuracy and grade are shares, so they don't change. Online versus uses built-in songs only.
- Taking out notes under holds left Chill with a longest gap of 2.0 s on average (1.65 s before holds).

## Not tested
A real phone. At 200 BPM, made charts on Hard and Expert still ask one thumb for hits 0.075 s apart. They do on a keyboard too.
By touch a hold can't be dropped, so touch has slightly less to lose, in Tour and versus as well. The size of that is not measured.

## Next step, if someone else picks this up
When swipes land, `shareThumbs` must leave notes with a `flick` where they are.
