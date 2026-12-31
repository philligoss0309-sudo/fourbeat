/** What the game and the server agree on for charts players post. Nothing here touches the page. */
import { countNotes, decodeChart, encodeChart, lastTick, LEVELS, tickTime, type SharedChart } from '../own/chart';
import type { Difficulty } from '../rules/types';
import { LIMITS } from '../scores/limits';

/** Rows in one answer. */
export const PAGE = 30;
/** A level with fewer notes than this is not worth a place on the list. */
export const MIN_NOTES = 20;
/** Longest chart taken, as link text. Four busy levels are about 12,000 characters. */
export const CODE_MAX = 40_000;
/** This many players with a run on a leaderboard reporting a chart hides it until the owner has looked. */
export const REPORTS_TO_HIDE = 3;
/** No song of the game is longer, in seconds. */
const LONGEST = 900;

export type Sort = 'new' | 'top';

export interface ChartRow {
  id: string;
  track: string;
  /** Arcade name of who made it. */
  name: string;
  /** Notes on each level, in the order of LEVELS. 0 for a level that was not drawn. */
  notes: number[];
  likes: number;
  /** When these notes were posted. A new version has a new time. */
  at: number;
  liked: boolean;
  mine: boolean;
  /** Only its maker still sees it: it was reported and waits for a look. */
  hidden: boolean;
}
export interface ChartList {
  charts: ChartRow[];
  more: boolean;
}
export interface ChartNotes {
  code: string;
  at: number;
}
export interface ChartPosted {
  /** Public id of the player. */
  player: string;
  /** A chart of theirs for the same song was replaced. */
  replaced: boolean;
}

export const isSong = (track: string): boolean => Object.hasOwn(LIMITS, `${track}:hard`);
export const enough = (chart: SharedChart['charts'][Difficulty]): boolean => countNotes(chart ?? []) >= MIN_NOTES;

/**
 * A chart ready to post or keep: the notes for one of the game's songs and nothing else. The names are taken out, so no
 * typed word travels with it. Null when there is something wrong with it.
 */
export function cleanChart(raw: SharedChart | null): { track: string; notes: number[]; code: string } | null {
  if (!raw?.base || !isSong(raw.base)) return null;
  const drawn = LEVELS.filter((level) => raw.charts[level]?.length);
  if (!drawn.length) return null;
  for (const level of drawn) {
    const chart = raw.charts[level]!;
    if (!enough(chart) || chart[0]![0] < 0 || chart.some((note) => tickTime(raw, lastTick(note)) > LONGEST)) return null;
  }
  const code = encodeChart({ ...raw, title: '', artist: '' });
  return code.length <= CODE_MAX ? { track: raw.base, notes: LEVELS.map((level) => countNotes(raw.charts[level] ?? [])), code } : null;
}
export const readPosted = (code: unknown) => (typeof code === 'string' && code.length <= CODE_MAX + 1000 ? cleanChart(decodeChart(code)) : null);
