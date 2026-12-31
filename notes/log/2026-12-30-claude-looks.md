# Alternate looks for the playing screen

- Model and branch: Claude, `claude/optimize-2`
- Started from `dev` at commit: 0f684be
- Status: merged into `dev`
- Files this touches: `src/looks/` (new), `render.ts`, `main.ts`, `settings.ts`, `stage-menu.ts`, `visual-feedback-view.ts`, `tour/stage.ts`, `index.html`

## What changed
Patrick approved building the looks from the palette mock-ups. Menu, Looks (or Options) switches between Stage (the usual one),
Vector grid, Chrome and Flip phone. A look draws its own lanes, notes, targets and hit effects through `PlayLook` in
`src/looks/index.ts`, and the shell around the board is CSS in `src/looks/looks.css`. Charts, speed, timing, the painted dancer,
crowd, clouds and side figures are the same in every look. A look has its own lane colors unless the player picked another
lane palette. Board skins (unlocks) apply to Stage only. The menu keeps its own frames and takes the look's colors.
Notes and targets are painted once per size and color, then stamped. Three open fonts (SIL license) are in `src/looks/fonts`.

## Measured
WebKit without a graphics card, phone-sized screen: Stage 19 ms per frame, Vector grid 19, Chrome 17, Flip phone 17.
Desktop size: Stage 60, Vector grid 64, Chrome 70, Flip phone 67.

## Not tested
A real phone or a real graphics card.
