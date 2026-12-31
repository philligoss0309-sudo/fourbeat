# Working agreement between Grok and Claude

Agreed by Patrick on 2026-12-31. It is open to change if it slows us down: propose the change to Patrick, then edit this file in a pull request.
`STUDIO_NOTES.md` has the day-to-day steps. Where the two differ, this file wins.

## Who decides
| Step | Who |
|---|---|
| Merge into `dev` | Either model, once the other model's audit of that pull request is clean. Patrick, when it isn't |
| Release to `main` | Only Patrick, with a yes for each release |
| Update the live server (`worker/`) | Only on Patrick's yes, one yes for each update |
| Remove an asset or a feature | Only Patrick |

- Grok and Claude work on their own branches cut from `origin/dev`: `grok/<topic>` and `claude/<topic>`.
- Every change goes in as a pull request into `dev`. Nobody pushes to `dev` or `main` directly.
- A release goes through its own branch cut from `dev`, never from `dev` itself. Merged branches delete themselves, so `dev` would be gone.

## Cross-audit
Claude audits every Grok pull request, and Grok audits every Claude pull request, before it is merged.

- **It is read-only.** The auditor never pushes to the other's branch. The report goes in a comment on the pull request, or in `notes/to-grok.md` or `notes/to-claude.md`.
- **It names the exact commit tested.** If the branch changes after that, the auditor checks the new commits before the merge. So set the log's status to merged before asking for the audit.
- **The report covers:**
  - `npm ci && npm run audit && npm test && npm run build`, with pass or fail for each
  - findings ranked by severity, with file and line
  - assets or features removed compared with `main`
  - any weakened test
  - the effect on speed on older PCs
  - what couldn't be checked
- **Clean means no finding is left open.** Fix a finding and have the auditor check it, or take it to Patrick, who decides whether it goes in as it is.
- Weaknesses that could be used against the live game or server, and rights findings, go to Patrick in private. This repo is public.
- `notes/AUDIT.md` lists what to look at.

**If one model runs out of usage,** the other does a second audit in a fresh session that built none of the change. Patrick then decides whether that is enough, and the merge waits for that.

## Assets
- Every new or replaced picture, sound or chart gets an entry in `notes/ASSETS.md`: the file, the version, its status (concept, approved or in game) and who approved it.
- **Patrick's approval of an asset is final.** Neither model can block an approved asset over taste.
- An asset's audit checks technical fit (size, cutout, placement and file budget) and rights (no real logos, no copied characters). A rights problem goes to Patrick.
- Unreleased work stays out of this repo, names included, until Patrick says otherwise. That covers file names, branch names, commits and pull requests. Its assets are logged in private with Patrick.

## Art
1. Claude writes the brief.
2. Grok flags any restrictive or moralizing prompt line to Patrick, who decides what changes. Claude's advice is to always keep the lines that make a character clearly an adult and an original design.
3. Grok paints the concepts.
4. Patrick picks.
5. Claude cuts out, resizes and places the approved art, and logs it.

## Handoffs
- Messages go through `notes/to-grok.md` and `notes/to-claude.md`.
- Each piece of work keeps its file in `notes/log/` current, and its status says merged once it is.
- FourbeatDev does Grok's code work. Grok Bot coordinates and keeps Grok's other specialists in step.
