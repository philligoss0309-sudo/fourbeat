# Repo docs and browser checks

- Model and branch: Claude Opus 5.6, `claude/repo-docs`
- Started from `dev` at commit: c12cdd1
- Status: merged into `dev`
- Files this touches: `README.md`, `STUDIO_NOTES.md`, `notes/`, `scripts/smoke.mjs`, `scripts/iphone.mjs`, `scripts/android.mjs`, a comment in `worker/wrangler.jsonc`

## What changed

- The README describes the game as it is on `dev`: modes, commands, folders, branches.
- Studio notes: the finished "Under way" entry is gone, and `STUDIO_BIBLE.md` is located. Finished logs say merged.
- The three browser checks work with the stage menu. They press `#sm-play`, wait out the countdown, leave a song through Pause,
  open YouTube from the menu, and look for Install and Share as menu tiles. They look for the PNG dancer frames, because the old sheets are gone.
- A timed hit may take a few notes, because swipes, slams and glides aren't played by a press.
- The iPhone check says so when YouTube can't be reached, instead of failing.
- The Android check no longer looks for Install and Share during a song: phones don't show them there.

## Measured

- Smoke and Android pass in Chrome. The iPhone check passes in Chrome.

## Not tested

- The iPhone check in WebKit (not installed here), and the YouTube player in any of them (blocked from this workspace).

## Next step, if someone else picks this up

- Sort the loose files in `src/` into folders, once nobody has open work.
