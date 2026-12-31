/** What the game and the server agree on: board names, answers and the limits behind them. Nothing here touches the page. */
import { LIMITS, LIMITS_FOR } from './limits';
import type { Shape } from './log';

export const CHARTS = LIMITS_FOR;
/** Rows on a board. */
export const TOP = 50;
/** Longest run log taken. The longest chart is about 2,500 characters, and the rest is room for stray presses. */
export const LOG_MAX = 12_000;
/** Longest list of hit times taken. The longest chart has 569 notes, at up to 5 characters each. */
export const TIMES_MAX = 4_000;

/** One board per song, level and edition of the charts, since other notes have another top score. */
export const boardKey = (track: string, level: string): string => `${track}:${level}:${CHARTS}`;

/** The charts behind a board, or null when there is no such board. */
export function shapesOf(board: string): Shape[] | null {
  const at = board.lastIndexOf(':');
  const key = board.slice(0, at);
  if (board.slice(at + 1) !== String(CHARTS) || !Object.hasOwn(LIMITS, key)) return null;
  return LIMITS[key]!.split('|').map((kind) => {
    const [notes, worth, tails, holds, best] = kind.split(' ').map(Number) as [number, number, number, number, number];
    return { notes, worth, tails, holds, best };
  });
}

export interface BoardRow {
  name: string;
  /** The dancer played with. */
  dancer: string;
  score: number;
  /** Percent, to one decimal place. */
  accuracy: number;
  combo: number;
  /** All perfect, full combo, or neither. */
  clear: 'ap' | 'fc' | null;
}
export interface Placed extends BoardRow {
  rank: number;
}
export interface Board {
  top: BoardRow[];
  total: number;
  you: Placed | null;
}
export interface Posted {
  /** Public id: marks this player's row when a board is read. It can't be used to post. */
  id: string;
  /** False when an earlier run was better, which then stays. */
  better: boolean;
  total: number;
  you: Placed | null;
}
export type ScoreError = 'off' | 'bad-request' | 'old-game' | 'bad-run' | 'slow-down'
  /** Only for players' charts: notes that can't be taken, someone else's notes, a chart that is no longer there. */
  | 'bad-chart' | 'copy' | 'gone';
