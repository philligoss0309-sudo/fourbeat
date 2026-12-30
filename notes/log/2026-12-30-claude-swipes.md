# Swipe and Slam notes

- Model and branch: Claude, `claude/swipes`
- Started from `dev` at commit: 27893dd
- Status: merged with `claude/phone-taps` on Patrick's word, 2026-12-30
- Files this touches: `src/swipes.ts`, `src/swipe-view.ts`, `src/game.ts`, `src/input.ts`, `src/haptics.ts`, `src/audio.ts`, `src/render.ts`, `src/tutorial.ts`, `src/main.ts`, `src/settings.ts`, `index.html`

## What changed

- `Note.flick` is `left`, `right`, `up` or `slam`. A press never plays one. `Run.swipe(dir, time)` does, and a swipe that fits nothing costs nothing.
- Touch: a flick of 24 px or more. Keys: A, ; and Space, or a quick roll across two neighbouring lane keys. Controller: either stick.
- Space is the swipe up only while a song with swipes is playing. P and Esc still pause, and Space still resumes.
- `placeSwipes` runs on the finished chart, in built-in, YouTube and SoundCloud songs. Not in Tour, versus, the chart test or hand-drawn charts.
  Chill only converts notes. On the other levels up to `thin` neighbours give way, and the swipe pays for them (`Note.worth`).
- Sideways swipes in the outer lanes always go inward, so a phone does not read them as Back.
- The song dulls for two beats before a Slam and opens on the hit (built-in and own songs only, not YouTube or SoundCloud).
- A new How to Play lesson, and a Swipe Notes switch under Options.
- Cache name v83 (v81 is `claude/feel`, v82 is `claude/phone-taps`).

## Measured

- Scripted play in Chrome for 45 s each: phone touch on Normal, keys on Hard and a fake controller on Normal hit every note, no misses.
- Swipes and slams per built-in song: about 14 to 24 on Chill, 17 to 25 on Normal, 15 to 18 on Hard. Expert has 0 to 22: the fast Neon songs get none.

## Not tested

- A real phone, a real controller, the sounds by ear, YouTube and SoundCloud playback, the pixel board and other looks.

## Next step, if someone else picks this up

- Combined with `claude/phone-taps`: `shareThumbs` leaves swipes where they are and moves no note onto a swipe's thumb. Checked on every song in `src/thumbs.test.ts`.
- Slide and Sweep come next. Scratch is dropped.
