# Hit feel: Heavy by default, Snappy and Classic as choices

- Model and branch: Claude, `claude/feel`
- Started from `dev` at commit: 27893dd
- Status: ready for review; brought up to date with `dev` 99eb04d on 2026-12-31
- Files this touches: `audio.ts`, `render.ts`, `game.ts`, `settings.ts`, `main.ts`, `visual-feedback-view.ts`, `v12.ts`, `style.css`,
  `index.html`, `public/sw.js` (v93). New: `src/stage/feel.ts`, `src/stage/feel.test.ts`, `scripts/feel-check.mjs`

## What changed
Patrick played all three and picked Heavy (2026-12-30, Pacific), called it possibly polarizing, and asked for Snappy to stay a choice.
Hit Feel is on the pause panel and in Visuals.
- **Heavy** (default): the cabinet kicks up to 5 px on hits and rattles up to 7 px on a broken streak, beams run up the lanes, a low punch on
  top of the hitsound, and a miss dulls the song for a moment (not on YouTube, SoundCloud or practice speeds).
- **Snappy**: the note opens over the target, the target dips, a light snap on top of the hitsound, a soft tap on a miss.
- **Classic**: the game before the feels. It draws, plays and moves nothing new.
- **Board Shake**: Full, Light (40 percent) or Off. It scales Heavy's kicks and the shove from swipes and Slams, in every feel. The small
  beat bob stays. Claude's addition, for players who find Heavy too much. Calm, Focus and reduced motion still stop Heavy's kicks.
- In Heavy and Snappy, a Perfect within 14 ms of the note gets its own ring and flare. It scores like any Perfect.
- **Roomier Timing**: a trial switch, off by default. 12 ms more on each side. Not in Tour or online versus, and those runs save no records.
- The Slam wind-up filter now runs through the song bus, so effects that lower the song still do so after a Slam.

## Measured
`scripts/feel-check.mjs` at desktop and phone size, no page errors. Mean frame on phone size without a graphics card, two runs each:
Classic 22.1 and 22.7 ms, Heavy 23.3 and 23.5 ms. Auto-played a song with Slams on Stage and Disc: 9 px was the most the board moved,
and none of the kick or shove was left with Board Shake off. 640 tests, type check and build pass.

## Not tested
Battle, local and online versus by hand in Heavy, a real phone, a real controller, sound by ear on this build.

## Next step, if someone else picks this up
Decide whether Roomier Timing stays.
