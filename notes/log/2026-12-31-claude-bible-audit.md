# The game bible and the merge audit

- Model and branch: Claude, `claude/bible-audit`
- Started from `dev` at commit: c0b1a5c
- Status: merged, pull request 48
- Files this touches: `GAME_BIBLE.md`, `notes/AUDIT.md`, `scripts/audit.mjs` (all new), `STUDIO_NOTES.md`, `AGENTS.md`, `README.md`,
  `notes/`, `package.json`, `.github/workflows/check.yml`. Nothing in the game.

Patrick asked on 2026-12-31 for a design bible with every version in it, as with Grok, and for a check at merges that the code is
clean and the threads fit together. Rights and operations was added the same day.

## What changed
- `GAME_BIBLE.md`: rules of play, what each mode has, the world as built, and every version since 2026-12-17.
- `notes/AUDIT.md`: when to audit, six specialists, and how to do repeated passes.
- `npm run audit` checks what a script can. It runs in the automatic check and fails a pull request.
- Corrected: seven log statuses, and the release steps in `STUDIO_NOTES.md`, which would have deleted `dev`.

## The first audit, over `dev` c0b1a5c
Findings are for Patrick to decide on; nothing in the game was changed.
- **Sage's menu picture** is cropped too high: her top is out of frame. The picture itself is fine.
- **The game describes itself** as "for YouTube playlists and instant synth tracks" when shared or installed (`index.html`, `public/manifest.webmanifest`).
- **YouTube errors** tell players to switch to "Instant Play Synth Mode". The button says Instant Play (`src/songs/youtube.ts`).
- **Outfit hints** say "clear both Neon OST tracks", and the same for Ginger, Cherry and Sage. Each has three songs; only the first two count
  (`src/dancers/characters.ts`, `src/versions/v13_1.ts`).
- **Encore Headliner** asks for "all 4 flagship vocal anthems". Eight songs are marked vocal now, and nothing says which four. Its finale leaves out
  Cadence and Drífa (`src/versions/v12.ts`, `v13_1.ts`).
- **"Static"** is Tour's villain and also a Battle attack, with no link between them.
- **Screens go by two names:** Options opens "Visuals Menu", Unlocks opens "Cosmetics & Daily Streak". The way back is Close, Back to menu, Menu or Done.
- **Code:** no copied blocks worth merging, and no save left out of the backup. `src/main.ts` is 6,052 lines and nearly every feature edits it.
  The cache name is written out in 16 test files, so every branch that raises it collides with the others. Nine small import loops.

## Measured
- Before the change: 737 tests and the build pass. `scripts/smoke.mjs` and `android.mjs` pass on the built game, except YouTube, which is blocked here.
- Ten menu screens opened at 1280x800 and 390x844 without a page error. The score limits came out unchanged.

## Not tested
- The five other looks on each screen, real phones, Safari, Firefox, a controller, sound by ear, YouTube and SoundCloud playing, a live online match.

## Next step, if someone else picks this up
- Patrick picks which findings to fix. The menu wording belongs with the thread that is condensing the menus.
