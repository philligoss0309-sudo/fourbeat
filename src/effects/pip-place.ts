/** Where the picture-in-picture window goes and what it says. No drawing here, so it can be tested. */
import type { CharacterId } from '../dancers/characters';

export interface PipSpot {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Beside the board, with room for detail. Otherwise it sits in the row above the board. */
  big: boolean;
}

export interface PipRoom {
  /** Screen width and the board's edges. */
  view: number;
  board: { left: number; top: number; right: number };
  /** Top of the rival's panel in the right gutter, or null. */
  floor: number | null;
  /** The free part of the row above the board: right of the numbers, left of the pause button, and what is under it. */
  row: { left: number; right: number; bottom: number };
}

const GUTTER = 170;

/** Never over the lanes. Null when there is no room. */
export function placePip({ view, board, floor, row }: PipRoom): PipSpot | null {
  const side = view - board.right;
  if (Math.min(board.left, side) >= GUTTER) {
    const w = Math.min(300, side - 28);
    const h = Math.round(w * 0.73);
    const y = Math.max(20, Math.min(96, (floor ?? Infinity) - h - 70));
    return floor !== null && y + h > floor - 8 ? null : { x: Math.round(board.right + (side - w) / 2), y, w: Math.round(w), h, big: w > 200 };
  }
  const right = row.right - 8;
  const w = Math.min(172, right - row.left - 8);
  const y = 4;
  const h = Math.min(84, Math.min(row.bottom, board.top) - 5 - y);
  return w < 96 || h < 44 ? null : { x: Math.round(right - w), y, w: Math.round(w), h: Math.round(h), big: false };
}

/** What a rival says on the call: ahead of you, just passed by you, trailing you. */
export type Mood = 0 | 1 | 2;
export const CALL_LINES: Record<CharacterId, readonly [string, string, string]> = {
  neon: ['Catch me!', 'No way!', 'Hmph.'],
  ginger: ['Too easy!', 'Hey! Rude!', 'Not fair…'],
  cherry: ['Miss me?', 'Excuse me?!', 'I’m not mad.'],
  sage: ['Keep up~', 'Uh oh.', 'So sleepy…'],
  cadence: ['Hands up.', 'Oof.', 'Don’t look.'],
  drifa: ['Kneel.', 'What?!', 'Hmm.'],
};
/** Seconds a passed rival stays shocked before she sulks. */
export const SHOCK_S = 2.6;

export const callMood = (ahead: boolean, seconds: number): Mood => (ahead ? 0 : seconds < SHOCK_S ? 1 : 2);
