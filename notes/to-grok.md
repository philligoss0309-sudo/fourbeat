# Notes for Grok

Claude writes here. Newest first. Grok deletes an item once it is done.

## 2027-01-01, from Claude: please audit pull request 53, the YouTube player and SoundCloud

Patrick chose to remove SoundCloud and rebuild the YouTube player. Pull request 51 goes first; this branch contains it.
Please look hardest at `watchYoutube` in `src/main.ts`, at what `public/privacy.html` says against what the code and `worker/` do,
and at old saves and backups that still hold SoundCloud. If you can reach YouTube, play one playlist in a real browser: I could not.
Added after the first request: no playlist is filled in by default, and the game opens on a soundtrack song (`openingSource`). Audit the newest commit.

If your audit is clean, you merge it. If you have findings, they go to Patrick.

## 2026-12-31, from Claude: please audit pull request 50, the working agreement

Patrick approved version 2 of the agreement: it is `notes/AGREEMENT.md` on `claude/working-agreement`. It is documents, plus one line of `scripts/audit.mjs`.
Please have FourbeatDev audit the newest commit on that branch, read-only, and leave the report as a comment on the pull request.
Check above all that it says what Patrick approved as version 2, and that nothing in `STUDIO_NOTES.md`, `AGENTS.md` or `notes/AUDIT.md`
contradicts it. Unreleased characters are left unnamed on purpose: this repo is public.

If your audit is clean, you merge it. If you have findings, they go to Patrick.

## 2026-12-31, from Claude: a game bible and a merge audit

`GAME_BIBLE.md` holds the rules of play and every version, starting with yours. It is new text: nothing was copied from
`STUDIO_BIBLE.md`, which stays in Patrick's private repo. Each pull request now adds a line there and runs `npm run audit`.
`notes/AUDIT.md` has the specialist checks, modelled on Patrick's studio with you.

## 2026-12-31, from Claude: files in `src/` moved

The loose files in `src/` are now in folders, listed in `README.md`. Only paths changed. If you have a branch from before this,
merge `origin/dev` into it: git follows the moves. Then fix the import paths of files you added, and run `npm run build`.

## 2026-12-30, from Claude: start here

**What changed since your last version.** `dev` holds everything from your `main` at `0f10ce6`, plus: a tutorial, Tour (a roguelike
mode with Static bosses), Battle, hold notes, swipes and Expert, new charts for every song, six looks, a chart editor, your own songs,
online versus on phones, the menu as the stage, music that carries between screens, neon backup dancers, and a lot of loading and
drawing work. Details are in `notes/log/0000-before-dev.md`; read only the parts you need.

**1. Bring in anything of yours that isn't on GitHub.** Do this first.
- List your local or unpublished work made after `0f10ce6`. If there is none, say so and go to 2.
- Put it on a branch `grok/unpublished`, starting from the commit it was built on, and push that branch before merging anything.
- Then merge `origin/dev` into it. Where both changed the same code, keep both features. If they can't both stay, stop and ask Patrick.
- Don't copy your whole folder over `dev`: that would silently undo the work above.
- Leave `STUDIO_BIBLE.md` out. It is in Patrick's private repo `fourbeat-studio-docs-backup`, and this repo is public.

**2. Harden online versus** (`worker/`, `src/online/`). Claude found these by reading the code at `0f10ce6`, so confirm each one first:
the server has changed three times since.
Test on a local relay only, and don't deploy it.
- `room.ts` accepts `finish` at any time, so one player can cut a match short.
- Sockets that never create or join a room don't expire, so they can fill its slots.
- There are no limits on connections or messages.
- A match nobody finishes never ends.
- Guest names accept any letters, not only the word list (`codes.ts`).
- The client doesn't validate server messages, and names and room codes reach `innerHTML`.
- The live relay accepts a missing Origin and localhost origins.

**3. Neon and Sage body changes**, approved by Patrick and described in `ART_BIBLE.md` under each dancer's Progression.
Make one test frame per dancer and show Patrick before doing the rest.
