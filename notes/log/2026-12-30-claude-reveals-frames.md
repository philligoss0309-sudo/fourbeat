# Unlock reveals, and menu frames for each look

- Model and branch: Claude Opus 5.6, `claude/reveals-and-frames`
- Started from `dev` at commit: c151433
- Status: done, waiting for Patrick
- Files this touches: `src/unlocks.ts`, `src/unlocks.css`, `src/menu-frames.ts`, `src/backdrop.ts`, `src/stage-menu.ts`, `src/tour/view.ts`, `src/tour/tour.css`, `src/main.ts`

The last two items of the art and audio notes that need no painted art or recordings.

## What changed

- Unlocks page: every item has a picture. Locked outfits are silhouettes of the real sprite, other locked items are dimmed. New ones light up when the page opens. Outfit pictures load only when seen.
- After a run, a small card shows what was unlocked, outfits first. It starts 1.8 s after the results, takes no taps, and stops when the results close. It replaces the "Unlocked 3 new cosmetics" message.
- Tour win: the unlocked outfit stands on its bar.
- Menu frames follow the look: wire and lattice for Vector grid, silver with star stickers for Chrome, pink plastic with pixel hearts for Flip phone. Shapes and moving parts stay each dancer's own. Tour, versus, results and pause share it.
- Cache name raised to v70 (v69 is reserved for `claude/browsers`).

## Measured

- Script time per frame on the phone-size menu, median and 95th percentile in ms: Stage 1.0/1.8 and 1.0/2.0, Vector grid 1.7/2.1, Chrome 1.1/2.1, Flip phone 1.0/1.8. One run each. Vector grid also draws its moving grid on the menu, which it did before.

## Not tested

- Real phones, other browsers. The outfit on the Tour win bar was not seen in a capture.
- The reveal is silent. A fanfare waits for recorded sounds.
