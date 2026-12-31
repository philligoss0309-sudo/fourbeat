/**
 * What two games tell each other during an online battle. Each game judges its own player: notes, blocks and score are
 * decided on the screen they were played on, so a slow connection never turns a hit into a miss. The relay only passes
 * these on, and checks that they are small and plain.
 */
import type { BattleWire } from '../online/protocol';
import type { JudgementName } from '../rules/types';
import type { AttackId } from './rules';

export type BattleNews =
  /** A note was judged. `t` is its time in the song in milliseconds. */
  | { k: 'note'; t: number; l: number; j: JudgementName }
  /** What the sender's turns were worth. */
  | { k: 'trade'; v: number }
  /** Who throws first: the sender or not. Sent by the player who had the first turn. */
  | { k: 'lead'; mine: boolean }
  /** The sender's throw has left. `n` counts the throws of the match. */
  | { k: 'throw'; n: number; a: AttackId }
  /** What happened to the throw that came at the sender. */
  | { k: 'end'; n: number; a: AttackId; r: 'landed' | 'blocked' | 'returned' };

const JUDGED: readonly string[] = ['perfect', 'great', 'good', 'miss'];
const ATTACK_NAMES: readonly string[] = ['static', 'blackout', 'fog', 'quake'];
const ENDS: readonly string[] = ['landed', 'blocked', 'returned'];

/** The news in a wire event, or null for anything this game does not know. */
export function readNews(e: BattleWire): BattleNews | null {
  const { k, t, l, j, v, mine, n, a, r } = e;
  if (k === 'note' && typeof t === 'number' && typeof l === 'number' && JUDGED.includes(j as string)) return { k, t, l, j: j as JudgementName };
  if (k === 'trade' && typeof v === 'number') return { k, v };
  if (k === 'lead' && typeof mine === 'boolean') return { k, mine };
  if ((n !== 0 && n !== 1) || !ATTACK_NAMES.includes(a as string)) return null;
  if (k === 'throw') return { k, n, a: a as AttackId };
  if (k === 'end' && ENDS.includes(r as string)) return { k, n, a: a as AttackId, r: r as 'landed' | 'blocked' | 'returned' };
  return null;
}
