# Hit feel: two versions to pick from

- Model and branch: Claude, `claude/feel`
- Started from `dev` at commit: 27893dd
- Status: Patrick is choosing by playing
- Files this touches: `audio.ts`, `render.ts`, `game.ts`, `settings.ts`, `main.ts`, `visual-feedback-view.ts`, `v12.ts`, `style.css`,
  `index.html`, `public/sw.js` (v81). New: `feel.ts`, `feel.test.ts`, `scripts/feel-check.mjs`

## What changed
A Hit Feel choice on the pause panel and in Visuals. It starts on Current, which draws, plays and moves nothing new.
- **Snappy**: the note opens over the target, the target dips, a light snap on top of the chosen hitsound, a soft tap on a miss.
- **Heavy**: the cabinet kicks up to 5 px on hits and rattles up to 7 px on a broken streak, beams run up the lanes, a low punch on top of
  the hitsound, and a miss dulls the song for a moment (not on YouTube, SoundCloud or practice speeds).
- In both, a Perfect within 14 ms of the note is "dead center" and gets its own ring and flare. It scores like any Perfect.
- Calm, Focus and reduced motion stop all the added movement.
- **Roomier Timing**: a separate trial switch, off by default. 12 ms more on each side of every window. Not in Tour or online versus, and
  those runs save no records.
- Added hit sounds stay above 250 Hz, like the presets. Vibration and the silent combo cheers are unchanged.

## Measured
`scripts/feel-check.mjs`, same 20 hits and 13 misses at desktop and phone size: the same score in all three feels, no page errors, and a
median frame of 16.7 ms.

## Not tested
Sound by ear, a real phone, a real controller.

## Next step, if someone else picks this up
When Patrick picks, make that the default. Remove the others only if Patrick says so.
