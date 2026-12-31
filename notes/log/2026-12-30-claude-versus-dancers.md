# Dancers back in local versus

- Model and branch: Claude, `claude/versus-dancers`
- Started from `dev` at commit: 3e312f0
- Status: merged into `dev`
- Files this touches: `src/local/split.ts`, `src/local/split.test.ts`

## What changed
Local versus showed no dancers, stage backdrops or full crowd during a song. Since 5678298 a renderer holds its song art until
`armAssets()` is called. The main game calls it on the first tap, but versus makes two renderers of its own and never did.
`sideRenderer()` now builds each side and calls it.

## Measured
481 tests and the build pass. In the built game, both dancers, both backdrops and both crowds load and show during a match.

## Not tested
A slow connection: art may arrive a moment after the count.
