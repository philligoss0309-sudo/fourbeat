# Fourbeat: instructions for any AI model working in this repo

Read `STUDIO_NOTES.md` before changing anything, and `GAME_BIBLE.md` for what the game is. Then read `notes/AGREEMENT.md`, and the notes addressed to you: `notes/to-grok.md` or `notes/to-claude.md`.

- Never push to `main`: it publishes the live game. Only Patrick releases. Never update the live server in `worker/` without Patrick's yes.
- Branch from `origin/dev` as `grok/<topic>` or `claude/<topic>`, and open pull requests into `dev`.
- `npm ci && npm run audit && npm test && npm run build` must pass, without weakening a test.
- The other model audits your pull request, and merges it if the audit is clean. With findings, Patrick decides. Don't merge your own.
- Before a merge, follow `notes/AUDIT.md`, and add your line to the versions in `GAME_BIBLE.md`.
- Log new or replaced pictures, sounds and charts in `notes/ASSETS.md`. This repo is public: nothing unreleased goes in it.
- Never remove an asset or a feature without asking Patrick.
- Push small commits often, and keep your file in `notes/log/` current, so the other model can pick up where you stopped.
