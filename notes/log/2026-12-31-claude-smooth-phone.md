# Smooth songs on an iPhone without Lite mode

- Model and branch: Claude, `claude/smooth-phone`
- Started from `dev` at commit: 0bac641
- Status: merged (pull request 42)
- Files this touches: `src/stage/` (`off-thread` new, `fan-crowd`, `render`, `neon-burst`, `neon-crew`), `src/effects/pip.ts`,
  `src/tour/neon/takes.js`, `public/sw.js` (cache v101)

Patrick, on an iPhone 14: songs still have moments of lag and stutter, and Lite mode has none.

## Cause found

Safari unpacks an image bitmap on the page's own thread. The crowd loops are unpacked during the song since pull request 38, as groove or the
streak gets near them. In Safari's engine (WebKitGTK 2.52, a cloud machine) one loop's sheet blocked the page for 178 ms, and cutting 8 of its 48
frames for another 65 ms. Chromium blocked for 4 to 5 ms. Lite mode shows no crowd, so it never unpacks one.

## What changed

- `off-thread.ts` unpacks and cuts pictures in a worker: the same work then blocks Safari's engine for 8 ms. Without a worker the page does it as before.
- The firework pictures and the picture-in-picture stage go through it too. The fireworks load before the song.
- The stage's still picture was repainted at every small step of the shading, about ten times a second while groove moved. Now the shading is
  blended while it moves, and painted in once it has held still for 0.6 s.
- The Overdrive outline rings (streak 100) take 7 shapes instead of 18. One dancer repaint: about 15 to 12 ms in Chromium, no clear change in WebKitGTK.
- The neon crew already repaints half as often on a slow device until the next song. About 8 missed frames within a second or so now also count as slow.

## Checked

- Pictures at the same song moments match the live build exactly (Stage, Neon and Sage, 18.03 s and 38.2 s). At 5 s the crowd's next level is
  up sooner than before. The neon dancers match exactly in all takes used here.
- Songs, Battle and local versus in Chromium, and a song in WebKitGTK, without page errors.

Tried and left out: sprites for sparks, firework dots, snow and charm straps, and neon lines with fewer points. No clear gain, and small pixel changes.

## Not tested

- A real iPhone. The average frame cost in Chromium is unchanged: this removes pauses, it does not make every frame lighter.
