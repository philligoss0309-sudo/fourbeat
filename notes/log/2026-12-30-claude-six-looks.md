# Six looks

- Model and branch: Claude Opus 5.6, `claude/six-looks`
- Started from `dev` at commit: d86b007
- Status: merged into `dev`
- Files this touches: `src/looks/`, `menu-frames.ts`, `render.ts`, `backdrop.ts`, `side-lights.ts`, `cloudy-sidebars.ts`, `stage-menu.ts`, `swipe-view.ts`, `visual-feedback-view.ts`, `unlocks.ts`, `main.ts`, `index.html`, `public/sw.js`

## What changed

- The Looks setting has six entries: Stage, Vector grid, Disc, PC player, Candy phone, Chrome video. Disc and PC player are new. Candy phone and Chrome video replace Flip phone and Chrome and keep their saved ids (`flip`, `chrome`).
- A look now dresses every screen: menu, solo, Tour, Battle, local versus, online, pause and results. All frames go through `drawFrame`, so one kit per look (`src/looks/kits.ts`) covers them.
- Each new look has a moving background (`worlds.ts`), a streak reward at 25, 50 and 100, and its own miss effect (`miss.ts`, at most once every 2.4 seconds, no flicker).
- Disc and PC player keep each dancer's own note shapes. Stage and Vector grid look as before.
- Four fonts added with their licences. The unused Permanent Marker font was removed.
- Service worker cache is v92.

## Measured

- 635 tests, type check and build pass.
- Chromium pictures of every screen above in the four new looks at 1440x900 and 390x844, plus 360x640, 820x1180, 844x390, Focus and Calm: no page errors, no sideways scroll.
- Frame time during a song, no graphics card (mean): phone 16.7 ms Stage, 17.4 to 19.8 ms the others; desktop 33 to 52 ms Stage over three runs, 32 to 50 ms the others.

## Not tested

- Real phones, Safari, Firefox, an online match against another player, sound by ear.

## Next step, if someone else picks this up

- The picture-in-picture window, and the camera moves and dancer echoes from the Chrome video mock-up, are not built.
