/** Winner by score, then accuracy, then max combo. A full tie for the win goes to a dice roll. */
import { rollDice, type DiceRoll } from '../menu/dice';
export interface Rankable {
  score: number;
  accuracy: number;
  maxCombo: number;
}

export type Decider = 'score' | 'accuracy' | 'maxCombo';

/** Accuracy is compared at the one decimal place players see on screen. */
export const tenth = (accuracy: number): number => Math.round(accuracy * 10);

/** Negative when a ranks above b. Zero when the rule does not separate them. */
export function compareStats(a: Rankable, b: Rankable): number {
  return b.score - a.score || tenth(b.accuracy) - tenth(a.accuracy) || b.maxCombo - a.maxCombo;
}

export function decidedBy(a: Rankable, b: Rankable): Decider | null {
  if (a.score !== b.score) return 'score';
  if (tenth(a.accuracy) !== tenth(b.accuracy)) return 'accuracy';
  if (a.maxCombo !== b.maxCombo) return 'maxCombo';
  return null;
}

/** Players who finished come first: leaving while ahead does not win the match. */
export function rankRows<T extends { stats: Rankable; dnf?: string | null }>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => Number(Boolean(a.dnf)) - Number(Boolean(b.dnf)) || compareStats(a.stats, b.stats));
}

export interface Settled<T> {
  /** Ranked rows with the winner first. */
  rows: T[];
  /** Set when a dice roll chose the winner. */
  dice: DiceRoll | null;
  /** True when the top stats were equal but only one of those players finished. */
  forfeit: boolean;
}

/**
 * Break a full tie for first. `seed` must be data every client shares. Players who did not finish
 * only take part when nobody tied at the top finished.
 */
export function settleTop<T extends { id: string; stats: Rankable; dnf?: string | null }>(rows: readonly T[], seed: string): Settled<T> {
  const ranked = rankRows(rows);
  const top = ranked.filter((r) => compareStats(r.stats, ranked[0]!.stats) === 0);
  if (top.length < 2) return { rows: ranked, dice: null, forfeit: false };
  const finished = top.filter((r) => !r.dnf);
  const contenders = finished.length ? finished : top;
  const s = ranked[0]!.stats;
  const dice = contenders.length > 1 ? rollDice(`${seed}|${s.score}|${tenth(s.accuracy)}|${s.maxCombo}`, contenders.map((r) => r.id)) : null;
  const winner = dice ? contenders.find((r) => r.id === dice.winner)! : contenders[0]!;
  return { rows: [winner, ...ranked.filter((r) => r !== winner)], dice, forfeit: !dice };
}
