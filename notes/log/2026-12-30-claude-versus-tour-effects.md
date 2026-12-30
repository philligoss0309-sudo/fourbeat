# Versus and Tour effects

- Model and branch: Claude, `claude/versus-tour-effects`
- Started from `dev` at commit: c8ef3a3
- Status: ready for review, not merged
- Files this touches: new `src/effects/`; hooks in `src/main.ts`, `src/audio.ts`, `src/render.ts`, `src/face-off.ts`, `src/stage-menu.ts`, `src/local/split.ts`, `src/online/controller.ts`, `src/tour/controller.ts`, `src/tour/stage.ts`, `src/tour/figure.ts`, `src/tour/neon/cast.d.ts`; cache name v89 to v90

Patrick answered "Both!" (2026-12-30) when asked whether the effects from the versus and Tour mock-ups should go into Tour, versus or both.

## What changed

- Versus, online and on one computer: opening splash, streak cut-ins at 50, 100 and so on, lead-change sweep and callout, Comeback, On Fire, Perfect Run, Neck and Neck, Last Chance with a 5-count, result stamp.
- Tour: splash against the taken dancer, cut-ins when an enemy arrives or pops, Static's lines and the freed dancer's line, low-groove burn with heartbeat, Second Wind, Last Chance while enemies are left, result stamp for a cleared stop and for Tour over.
- Sounds are made in code or are the dancers' own recorded lines. The music dips under the big ones.
- Loud pictures draw on the back wall, behind dancer and notes. Desktop cards sit beside the board; phone cards sit in the row above it.
- `src/effects/choices.ts` switches the big streak (`slash` or `classic`) and the results (`stamp` or `classic`). Patrick is still choosing between looks for those two.
- Starting a Tour song no longer shows the menu's frames sliding away for a moment.

## Differences to know about

- The versus splash is timed to the spoken names, so it is about 0.7 s longer than the old face-off (Neon against Sage: 3.39 s, was 2.70 s). In an online match an old cached client would start that much earlier than a new one.
- Three or four players keep the old face-off. A full tie skips the stamp so the dice give the news.
- Left out: emotes (they need a new server message, so a server deploy). The Slam cut-in, because Slams are off in versus and Tour.
- The first Tour stop has no enemy, so it has no splash.

## Measured

MEASURED

## Not tested

- Real phones, Safari and Firefox, two real computers, the live server, and how it sounds to a person.
- Three or four players online with these effects.

## Next step

Patrick plays it, then says whether it goes into `dev`.
