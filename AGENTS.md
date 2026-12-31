# Fourbeat: instructions for any AI model working in this repo

Read `STUDIO_NOTES.md` before changing anything, and `GAME_BIBLE.md` for what the game is. Then read the notes addressed to you: `notes/to-grok.md` or `notes/to-claude.md`.

- Never push to `main`: it publishes the live game. Only Patrick releases.
- Branch from `origin/dev` as `grok/<topic>` or `claude/<topic>`, and open pull requests into `dev`.
- `npm ci && npm run audit && npm test && npm run build` must pass, without weakening a test.
- Before a merge, follow `notes/AUDIT.md`, and add your line to the versions in `GAME_BIBLE.md`.
- Never remove an asset or a feature without asking Patrick.
- Push small commits often, and keep your file in `notes/log/` current, so the other model can pick up where you stopped.
