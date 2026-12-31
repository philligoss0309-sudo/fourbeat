# Lighter on every device

- Model and branch: Claude, `claude/optimize-3`
- Started from `dev` at commit: 5a9a00d
- Status: in progress
- Files this touches: `src/stage/render.ts`, `src/stage/fan-crowd.ts`, `src/stage/layer.ts`, `src/stage/cutin-canvas.ts`,
  `src/stage/visual-feedback-view.ts`, `src/effects/pip.ts`, more to come

## What changed

- The stage's edge shading is painted into the still part of the stage instead of blended over the whole stage every frame.
- The browser no longer blends the stage with the page under it.
- Overlay canvases hidden for two seconds give their pixels back.
- Crowd loops are unpacked when the streak needs them. All of a pair's files still download before the song.
- The picture-in-picture window keeps a 1024 px copy of each stage picture, not the 2048 px original.
