# Menu transitions

- Model and branch: Claude, `claude/menu-cuts`
- Started from `dev` at commit: 0bac641 (Lite mode, pull request 39)
- Status: mock-up. Patrick has not picked a style yet, so don't merge
- Files this touches: `src/menu/cuts.ts`, `src/menu/cuts.css`, `src/main.ts` (one import, one block at the end)

## What changed

- A cut covers the screen, changes the page while it is hidden, and opens on the new page. Three styles to compare: `slash`, `lanes`, `shape`.
- Tour, Battle, Online, Local versus and Your songs have a word and the dancer. The way back is shorter, without them.
- Sheets, Options, Unlocks and pause open at once, with four lane colours running ahead of them.
- A tap or key during a cut finishes it. Lite mode, Calm Background, Focus Mode and reduced motion get a 0.14 s fade with no wait.
- Play, How to Play and results are untouched.

## Next step, if someone else picks this up

- Keep the style Patrick picks and remove the other two. Raise the cache name in `public/sw.js`.
