import { isCharacterId, type CharacterId } from '../dancers/characters';
import type { Difficulty } from '../rules/types';
import { UPGRADES, isUnlocked, type TourStats, type Upgrade } from './catalog';
import { parseRun, type TourRun } from './run';

/** Tour progress on this device: totals, unlocks, best tours and the tour in progress. Kept apart from song bests. */

const KEY = 'fourbeat.tour.v1';
export const BOARD_SIZE = 10;

export interface TourScore {
  score: number;
  lead: CharacterId;
  guest: CharacterId | null;
  stops: number;
  won: boolean;
  date: string;
}

export interface TourProfile {
  stats: TourStats;
  wonWith: CharacterId[];
  /** Headliners whose signal you restored. Each can wear her neon sign on tour. */
  signs: CharacterId[];
  /** Dancers currently wearing it. */
  wearing: CharacterId[];
  /** Static fights won, ever. Opens story chapters. */
  restored: number;
  /** Story chapters already read. */
  read: string[];
  boards: Record<Difficulty, TourScore[]>;
  run: TourRun | null;
}

export const EMPTY_STATS: TourStats = { tours: 0, wins: 0, stopsCleared: 0, bestStop: 0, headliners: 0, perfects: 0, cleanStops: 0 };

export function emptyProfile(): TourProfile {
  return { stats: { ...EMPTY_STATS }, wonWith: [], signs: [], wearing: [], restored: 0, read: [], boards: { chill: [], normal: [], hard: [], expert: [] }, run: null };
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function loadProfile(storage: Store | null): TourProfile {
  const base = emptyProfile();
  try {
    const raw = JSON.parse(storage?.getItem(KEY) ?? 'null') as Partial<TourProfile> | null;
    if (!raw || typeof raw !== 'object') return base;
    for (const key of Object.keys(base.stats) as (keyof TourStats)[]) {
      const value = raw.stats?.[key];
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) base.stats[key] = value;
    }
    if (Array.isArray(raw.wonWith)) base.wonWith = raw.wonWith.filter((id) => typeof id === 'string');
    if (Array.isArray(raw.signs)) base.signs = raw.signs.filter(isCharacterId);
    if (Array.isArray(raw.wearing)) base.wearing = raw.wearing.filter((id) => isCharacterId(id) && base.signs.includes(id));
    // Saves from before the story: every sign was at least one signal restored.
    base.restored = typeof raw.restored === 'number' && raw.restored >= 0 && Number.isFinite(raw.restored) ? raw.restored : base.signs.length;
    if (Array.isArray(raw.read)) base.read = raw.read.filter((id) => typeof id === 'string');
    for (const key of Object.keys(base.boards) as Difficulty[]) {
      const rows = raw.boards?.[key];
      if (Array.isArray(rows)) base.boards[key] = rows.filter((r) => r && Number.isFinite(r.score)).slice(0, BOARD_SIZE);
    }
    base.run = parseRun(raw.run ?? null);
  } catch {
    /* damaged or unavailable storage: start fresh */
  }
  return base;
}

export function saveProfile(profile: TourProfile, storage: Store | null): void {
  try {
    storage?.setItem(KEY, JSON.stringify(profile));
  } catch {
    /* private mode or full */
  }
}

export function addToBoard(rows: readonly TourScore[], row: TourScore): { rows: TourScore[]; rank: number } {
  const next = [...rows, row].sort((a, b) => b.score - a.score).slice(0, BOARD_SIZE);
  const at = next.indexOf(row);
  return { rows: next, rank: at < 0 ? 0 : at + 1 };
}

export function newlyUnlocked(before: TourStats, after: TourStats): Upgrade[] {
  return UPGRADES.filter((u) => u.unlock && !isUnlocked(u, before) && isUnlocked(u, after));
}
