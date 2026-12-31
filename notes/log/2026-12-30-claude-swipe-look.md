# Swipes, slams and glides that match the regular notes

- Model and branch: Claude, `claude/swipe-look`
- Started from `dev` at commit: e0a31d9
- Status: merged into `dev`
- Files this touches: `src/swipe-view.ts`, `src/render.ts`, `src/looks/looks.css`, `src/tutorial.ts`, `index.html`

## What changed

- The three moves are built from the regular notes' parts through one `NoteKit`: the same outline (each dancer's, classic, pixel, or the look's
  own), the same material and the same arrows. A new look only needs its case in `body` and `strokeArrow`.
- Swipe: the lane's note with its arrow past the edge and echoes behind. Slam: all four lanes' notes on one beam. Glide: small notes on a tube.
- Hits throw the game's own shards the way of the move. Chrome and Flip phone keep their own stars and dots.
- The streak counter and the AUTO chip now wear the Vector grid, Chrome and Flip phone styles, like the verdict already did.
- Timing, input, placement and scoring are untouched. Cache name v85 (v81 is `claude/feel`).

## Not tested

- A real phone, and how easily swipes stand out at speed on Expert.
