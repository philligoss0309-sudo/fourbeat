# Firefox, Safari and Steam Deck

- Model and branch: Claude Opus 5.6, `claude/browsers`
- Started from `dev` at commit: 96d1d36, with c151433 merged in
- Status: merged into `dev`
- Files this touches: `src/pace.ts`, `src/canvas-filter.ts`, `src/visual-feedback-view.ts`, `src/stage-menu.ts`, `src/side-visualizer.ts`, `src/sidebar-strobe.ts`, `src/audio.ts`, `src/clip-recorder.ts`, `src/tutorial.ts`, `src/main.ts`, `src/style.css`

Patrick asked on 2026-12-29 (Pacific) to check other browsers, Firefox and Steam Deck, and to optimize for them on desktop and phone.

## What changed

- A song started where the browser blocks sound no longer just stands still. Safari and Firefox before 155 do not count a controller button as permission to play sound, and the song runs on the sound clock. A message now asks for a touch or a key, and a key press unlocks sound as a tap does.
- Slow devices draw the art beside the stage every second or third frame (`src/pace.ts`). The notes and the stage draw every frame. The menu already did this; both use the same code now, and a step that did not help is tried again later.
- Firefox: sliders had no track and a small thumb, because only the WebKit rules existed.
- Safari has no canvas `filter`: the side bars kept full color at low groove and the dim side shapes were sharp instead of soft. `src/canvas-filter.ts` does both without it.
- Safari: the timing chart on results stayed empty, because it is drawn before the card is shown. It is drawn again on the next frame.
- Safari reports sound as "interrupted" after a call or an app switch; resuming handles that state too.
- Clips record as MP4 in Safari even where it also offers WebM.
- Controller: after controller input, the focus ring shows at once on the next screen, so one press is enough. Not on results, where a late lane press would restart the song. The tutorial names the controller's buttons when one is connected.
- Cache name raised to v69.

## Measured

Firefox 162, WebKitGTK 2.52 (Safari's engine) and Chrome 159, all without a graphics card, so the frame rates are far below a real computer's. Hyperdrive Neon, auto-play.

- 1280x800, one 10-second run each, before and after: Chrome 25 and 46 fps, Safari's engine 9 and 11, Firefox 29 and 38. In three later Firefox runs it settled at 34 to 44.
- 1920x1080: Firefox 17 and 27 fps.
- Phone size was already light: 60 fps in Chrome and Firefox.

## Not tested

- A real Steam Deck, iPhone, Android phone or Mac. The controller was simulated.
- YouTube, SoundCloud and online versus in these browsers.
- The "interrupted" sound state and MP4 clips in real Safari.

## Next step, if someone else picks this up

- Auto-Play Showcase misses notes when frames are over about 66 ms apart, because `collectAutoPlayHits` only looks 50 ms back.
