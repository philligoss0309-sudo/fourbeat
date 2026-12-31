# Touch, keyboard and controller improvements

- Model and branch: Claude, `claude/controls`
- Started from `dev` at commit: c151433
- Status: merged into `dev`
- Files this touches: `input.ts`, `settings.ts`, `game.ts` (`slideInto`), `main.ts`, `style.css`, `index.html`, `public/sw.js` (v70; v69 is
  `claude/browsers`), `scripts/`. New: `haptics.ts`, `timing-setup.ts`, `controls.test.ts`

## What changed
Patrick liked five suggested improvements ("I like your suggestions for improvements"):
- **Vibration on hits.** Phones that can vibrate and controllers with motors. It follows whatever played last. Off switch in Options.
- **Touch pad size and height.** Two sliders: 60 to 180 percent, and up to 120 px off the bottom edge.
- **Sliding a thumb between lanes.** The finger must go 22 percent of a lane past the edge. An empty slide costs no groove or streak, but
  counts as a stray press, so rubbing can't play a song. Off switch in Options. A finger on a hold note (`held === 'on'`) never switches.
- **Timing setup before the first song.** Eight taps with touch, keys or a controller, then it sets the audio offset. Asked once per browser.
- **Button hints** on the pads follow the last device: lane keys, or the names printed on Xbox, PlayStation and Nintendo controllers.

## Measured
In Chrome with no real devices: taps sent 92 ms after each beat gave a 93 ms shift. One finger dragged across the pads lit lanes 1 to 4 in turn.

## Not tested
A real phone, a real controller, how the vibration feels, or sound by ear. iPhone browsers have no vibration at all.

## Next step, if someone else picks this up
Swipe, slide, sweep, slam and scratch notes are a separate mock-up (project file `swipe-lab`). None of it is in the game.
