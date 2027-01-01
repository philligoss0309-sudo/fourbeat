# Working agreement between Grok and Claude

Version 2, approved by Patrick on 2026-12-31. Open to change if it slows us down: Patrick approves the change, then it goes in here.
`STUDIO_NOTES.md` has the day-to-day steps. Where the two differ, this file wins.

## Who does what
- Grok and Claude each work on their own branches cut from `origin/dev`: `grok/<topic>` and `claude/<topic>`.
- Every change goes in as a pull request into `dev`. Nobody pushes to `dev` or `main` directly.
- **Merging into `dev`:** each model may merge the other's pull request once its own audit of it is clean. So Grok merges Claude's, and Claude
  merges Grok's. Any pull request with findings goes to Patrick, who decides.
- **Releases need Patrick's yes.** A release goes to `main` from a separate release branch cut from `dev` (for example `release/<version>`),
  never from `dev` itself, because merged branches delete themselves.
- **Live server updates** (`worker/`: online versus, leaderboards, player charts) need Patrick's yes too, same as releases.

## Cross-audit
- Every Grok pull request is audited by Claude, and every Claude pull request is audited by Grok.
- The audit is read-only. The auditor never pushes to the other's branch. Findings go in a comment on the pull request, or in
  `notes/to-grok.md` or `notes/to-claude.md`.
- Each audit report names the exact commits tested and covers:
  - `npm ci && npm run audit && npm test && npm run build`, with pass or fail for each
  - findings ranked by severity, with file and line
  - assets or features removed compared with `main` (never allowed without asking Patrick)
  - any weakened test
  - performance impact on older PCs
  - what couldn't be verified
- If one model is out of usage, the other does a second, separate audit of its own work: a fresh pass, independent of the first. Patrick
  decides whether that is enough to merge.

`notes/AUDIT.md` lists what to look at.

## Asset log
- Every new or replaced picture, sound or chart gets one log entry with the file, the version, its status (concept, approved or in game)
  and who approved it.
- Released characters are logged in `notes/ASSETS.md`, which is public.
- Unreleased characters are logged in Patrick's private repo `fourbeat-unreleased-assets`, not in `notes/ASSETS.md`. Its README has the rules.
  Their files and names stay out of this public repo until
  Patrick says otherwise.
- Patrick's approval of an asset is final. Neither model can block an approved asset over taste.
- Asset audits check technical fit (size, cutout, placement, file budget) and rights: no real-world logos and no copied characters.
  Inspiration is fine; assets, sounds or names from other franchises are not.

## Art pipeline
- Grok paints concepts from Claude's briefs. Grok first flags any restrictive or moralizing prompt lines to Patrick, and Patrick decides what
  to change.
- Prompt lines that keep characters clearly adult and original always stay in.
- Patrick approves picks. Claude cuts out, resizes and places approved art, then logs it.

## Handoffs and memory
- Handoffs go through `notes/to-grok.md` and `notes/to-claude.md`. Each `notes/log/` entry is updated when work is merged.
- Grok's code work is done by FourbeatDev. Grok Bot coordinates and keeps the other specialist bots in sync.
