# Art and audio flourish across modes

- Model and branch: Claude Opus 5.6, `claude/flourish-music`
- Started from `dev` at commit: 916782e
- Status: done, waiting for Patrick
- Files this touches: `src/audio.ts`, `src/main.ts`, `src/room-music.ts`, `src/local/`, `src/online/`, `src/tour/`, `src/own/view.ts`, `src/stage-menu.ts`, results and pause styles

Patrick asked on 2026-12-29 (Pacific) for the art and audio work Claude can do without new painted art or recordings.

## What changed

- Tour, versus and Your songs keep music on. It is the song that belongs to the screen, through a low-pass filter whose edge depends on the moment (`src/room-music.ts`): nearly shut before a stop, open after a win. The menu's Music on/off switch covers it.
- Local versus opens with both dancers and their recorded names, then a spoken 3, 2, 1, GO.
- `src/side-lights.ts` holds the menu's grid and equalizers, taken out of `src/stage-menu.ts` unchanged. `src/backdrop.ts` puts them, and the menu's metal frames, behind Tour, Your songs, results, pause and versus.
- Each Tour stop plays in its dancer's own hall (backdrop and side art). Static tears the side art until her signal is restored, and restored signs light on the route.
- Local versus: the score plate takes the leader's color and jumps when the lead changes hands.
- The pads light up once a beat, strongest on the first beat of a bar.
- Online: the neon side dancer stands on the opponent panel instead of behind it.
- Unlocks text said five dancers; there are six.
- Cache name raised to v67.

## Measured

- Script time per frame, headless Chrome with no graphics card, median and 95th percentile in ms. In a song on desktop, three runs each: before 4.6/9.8, 4.7/9.2, 4.0/9.8; after 5.0/9.9, 4.3/9.9, 3.9/10.4. Phone size, one run: before 1.7/5.1, after 1.8/5.1.
- New screens, which drew almost nothing before (0.1 ms): Tour home 1.4/1.7 desktop and 0.9/1.4 phone size. The menu is 1.3/2.6 and 1.0/2.1.
- With Calm Background or reduced motion the new lights did not move at all on Tour home and a stop (0% of pixels over 0.7 s; 9% and 6% without).

## Not tested

- By ear, and on a real phone or a computer with a graphics card.
- The Tour win screen (the test player lost the final; the loss screen was seen), online results with the new lights, and YouTube or SoundCloud songs.

## Next step, if someone else picks this up

- Needs painted art or recordings: see the art and audio notes Patrick has. Ask Patrick before adding any combo crowd sound (`src/barks.ts` calls those strictly silent).
- Not started: silhouettes and a reveal for locked items, and frames that change with the chosen look.
