# Online Battle, emotes and Expert, and the server update they need

- Model and branch: Claude, `claude/online-battle`
- Started from `dev` at commit: 99eb04d; holds `dev` up to 8c9fb6c (picture-in-picture, special moves)
- Status: merged
- Files this touches: `src/online/`, `src/battle/`, `worker/`, `src/main.ts`, `src/effects/sounds.ts`, `src/rules/game.ts`, `public/sw.js` (v96)

## What changed
- **Battle online**, for two players, picked under Mode in a room. Each game judges its own player and tells the other what
  happened (`src/battle/link.ts`). The player with the first turn settles who throws first; whoever a throw is aimed at settles
  whether it was blocked. Notes, throws and results are told again after a lost connection. Who goes first swaps each rematch.
- **Emotes**: Let's go!, Too slow, No way!, Good game. Keys 1 to 4 or a button; no typing. One each 1.2 s, held to by the relay.
  Hidden during songs in focus mode. Art comes from the cut-in strips and loss frames.
- **Expert** in online rooms.
- **Relay**: passes on battle events and emotes, holds a battle to two, calls one off if a song doesn't load in 20 s, and tells
  games what it can do (`joined.can`). Games say which levels and modes they have (`content.levels`, `content.modes`). A room
  with an older game in it stays off Battle and Expert, and an older game gets the settings it always got.

## Measured
- `worker/protocol-test.mjs`: 49 of 49 on a local copy of the relay and on the live one, 11 of them new.
- Chromium, two pages, local relay: Battles at 1280x800 against 390x844 end with the same scores, throws and judgements on both,
  also after five seconds without a connection and in a rematch. Leaving gives the other player the win.
- Three players on Expert, with special moves, to the results: same table on all three.
- Today's live game (0f10ce6) against this one, each as host: duels finish. This game on the relay from 27893dd: duels play,
  emotes stay hidden, Battle and Expert say the server needs an update.

## Not tested
- Real phones, two real computers, Safari, Firefox, sound by ear.
- Two pages busy on one machine started up to 0.6 s apart. A late start now skips into the empty lead-in instead.

## Choices Patrick has not confirmed
- An equal first trade gives the first throw to whoever went second. The rival's hits are seen, not heard.
- The four emote lines. A battle's results use the usual online results page.

## The live relay
Updated 2026-12-31 on Patrick's yes, one update for Battle, emotes, Expert and special moves. Version
ffd268ce-2ef8-462f-8981-457e314878b7; the one before, to go back to, is 99fe1026-662d-42f9-9935-77a4f7c3c362.
