# Online versus on phones, and invite links

- Model and branch: Claude, `claude/phone-versus`
- Started from `dev` at commit: 96d1d36
- Status: ready for review. Contains `claude/online-effects` (pull request 11), so merge that one first.
- Files this touches: `src/online/` (new `phone.ts`, `phone.css`, `invite.ts`; edits in `controller.ts`, `hud.ts`, `view.ts`, `room.ts`), `src/main.ts` (online section, hash links)

## What changed
- Online versus shows on every screen size where a relay is set. Below 72% of the desktop canvas, `phone.ts` draws the screens.
- During a song, rivals sit in one row above the lanes, or beside the lanes when the phone is sideways.
- Invite links: `<game address>#room=CODE`. Opening one joins the room. Phones get the share sheet; desktop copies the link.
- The screen stays on while in a room, where the browser allows it.
- The song list keeps its scroll position when a song is picked.
- `room.ts` (also run by the relay): a room nobody has joined yet is held for 10 minutes instead of 45 seconds when its host drops,
  because the host leaves the game to send the link. **Works only once the relay is deployed, which needs Patrick's yes.**

- The face-off, lead changes and combo cheers from online versus have phone versions.
- A player who looks at another app mid-song comes back to where the others are, instead of starting again where they left.
- Cache name is v71.

## Measured
- Guest away for 25 s with its sound stopped, once during the countdown and once mid-song: both players finished within 0.1 s of each other.
- In emulated Chrome phones on the local relay: full 2-player match upright and 4-player match sideways, with rematch and leaving.
- Desktop host with a phone guest: joined by link, scores matched on both sides.
- Closed room, full room, room mid-match and damaged link each give a clear answer.

## Not tested
- Real phones, Safari, the live relay, sound timing on phones.

## Next step, if someone else picks this up
- Ask Patrick about deploying the relay, for the 10-minute invite hold.
- `room.ts` also accepts `expert`, so the same deploy covers it. The game does not offer it online yet.
- Relay hardening in `notes/to-grok.md` item 2 is still open.
