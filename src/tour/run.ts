import { CHARACTER_LIST, isCharacterId, type CharacterId } from '../characters';
import { hashString, mulberry32 } from '../prng';
import { TRACK_LIST, isTrackId, trackMeta } from '../tracks';
import type { Difficulty, TrackId } from '../types';
import { UPGRADES, isUnlocked, isUpgradeId, type TourStats, type UpgradeId } from './catalog';
import type { Upgrades } from './rules';

export const TOUR_STOPS = 7;
export const GUEST_AFTER_STOP = 3;
export const START_GROOVE = 80;
/** Every stop cleared gives a little back before upgrades. */
export const REST_HEAL = 8;
/** Leaving a song part-way costs this much, so quitting is never the safe play. */
export const LEAVE_COST = 15;
const STOP_SECONDS = 60;

/** Notes per second of each Normal chart, measured from the shipped charts. Tours build from calm to busy. */
export const TRACK_HEAT: Record<TrackId, number> = {
  'neon-01': 3.83, 'neon-02': 4.02, 'neon-03': 2.08,
  'ginger-01': 2.66, 'ginger-02': 3.09, 'ginger-03': 1.67,
  'cherry-01': 2.55, 'cherry-02': 2.33, 'cherry-03': 1.26,
  'sage-01': 3.31, 'sage-02': 2.91, 'sage-03': 2.19,
  'cadence-01': 2.23, 'cadence-02': 2.35, 'cadence-03': 2.39,
  'drifa-01': 2.25, 'drifa-02': 1.86, 'drifa-03': 2.42,
};

/** The song each dancer closes a tour with. */
export const HEADLINER_SONG: Record<CharacterId, TrackId> = {
  neon: 'neon-03', ginger: 'ginger-03', cherry: 'cherry-03', sage: 'sage-03', cadence: 'cadence-01', drifa: 'drifa-03',
};

export interface TourStop {
  trackId: TrackId;
  start: number;
  end: number;
}

export interface StopResult {
  trackId: TrackId;
  score: number;
  accuracy: number;
  maxCombo: number;
  misses: number;
  cleared: boolean;
  /** The Static fight here: won, or she got away. Absent when there was none. */
  restored?: boolean;
}

export type Offer = { kind: 'upgrade'; ids: UpgradeId[] } | { kind: 'guest'; ids: CharacterId[] };

export interface TourRun {
  v: 1;
  seed: number;
  difficulty: Difficulty;
  lead: CharacterId;
  guest: CharacterId | null;
  headliner: CharacterId;
  stops: TourStop[];
  stop: number;
  groove: number;
  combo: number;
  score: number;
  upgrades: Upgrades;
  hotLane: number;
  redraws: number;
  redrawsUsed: number;
  secondWindUsed: boolean;
  phase: 'stop' | 'pick' | 'over';
  won: boolean;
  offer: Offer | null;
  /** A song has started and not finished: leaving or reloading now costs groove. */
  inSong: boolean;
  results: StopResult[];
}

function shuffled<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** A bar-aligned slice of the song, placed so the chorus lands inside it when we know where it is. */
export function songSection(id: TrackId, rand: () => number): TourStop {
  const meta = trackMeta(id);
  const bar = 240 / meta.bpm;
  const latest = Math.max(0, meta.duration - 4 - STOP_SECONDS);
  const chorus = meta.chorusPreview?.[0];
  const want = chorus !== undefined ? chorus - STOP_SECONDS * 0.4 : latest * rand();
  const bars = Math.floor(Math.max(0, Math.min(latest, want) - meta.firstBeatOffset) / bar);
  const start = bars > 0 ? meta.firstBeatOffset + bars * bar : 0;
  return { trackId: id, start, end: Math.min(meta.duration - 1, start + STOP_SECONDS) };
}

export function newTour(seed: number, lead: CharacterId, difficulty: Difficulty): TourRun {
  const rand = mulberry32(seed);
  const rivals = CHARACTER_LIST.filter((id) => id !== lead);
  const headliner = rivals[Math.floor(rand() * rivals.length)]!;
  const closer = HEADLINER_SONG[headliner];
  const pool = shuffled(TRACK_LIST.filter((id) => id !== closer), rand);
  // Open on one of the lead's own songs, then never more than two songs by one dancer.
  const opener = pool.filter((id) => id.startsWith(lead)).sort((a, b) => TRACK_HEAT[a] - TRACK_HEAT[b])[0]!;
  const count = new Map<string, number>([[lead, 1]]);
  const middle: TrackId[] = [];
  for (const id of pool) {
    const owner = id.split('-')[0]!;
    if (id === opener || (count.get(owner) ?? 0) >= 2) continue;
    count.set(owner, (count.get(owner) ?? 0) + 1);
    middle.push(id);
    if (middle.length === TOUR_STOPS - 2) break;
  }
  middle.sort((a, b) => TRACK_HEAT[a] - TRACK_HEAT[b]);
  const stops = [opener, ...middle].map((id) => songSection(id, rand));
  stops.push({ trackId: closer, start: 0, end: trackMeta(closer).duration - 1 });
  return {
    v: 1, seed, difficulty, lead, guest: null, headliner, stops, stop: 0,
    groove: START_GROOVE, combo: 0, score: 0, upgrades: {}, hotLane: Math.floor(rand() * 4),
    redraws: lead === 'neon' ? 1 : 0, redrawsUsed: 0, secondWindUsed: false,
    phase: 'stop', won: false, offer: null, inSong: false, results: [],
  };
}

function clampGroove(value: number): number {
  return Math.max(0, Math.min(100, value));
}

/** Upgrade cards depend only on the tour's seed and progress, so reloading the page never redraws them. */
export function makeOffer(run: TourRun, stats: TourStats): Offer {
  const rand = mulberry32(hashString(`${run.seed}|offer|${run.stop}|${run.redrawsUsed}`));
  if (run.stop === GUEST_AFTER_STOP - 1 && !run.guest) {
    const open = CHARACTER_LIST.filter((id) => id !== run.lead && id !== run.headliner);
    return { kind: 'guest', ids: shuffled(open, rand).slice(0, 3) };
  }
  const size = run.upgrades['backstage-pass'] ? 4 : 3;
  const pool = UPGRADES.filter(
    (u) =>
      (run.upgrades[u.id] ?? 0) < u.max &&
      isUnlocked(u, stats) &&
      (!u.only || u.only.includes(run.difficulty)) &&
      !(u.id === 'steady-hands' && run.upgrades['no-net']) &&
      !(u.id === 'no-net' && run.upgrades['steady-hands']),
  );
  const ids: UpgradeId[] = [];
  const kinds = new Set<string>();
  while (ids.length < size && ids.length < pool.length) {
    const left = pool.filter((u) => !ids.includes(u.id));
    // Prefer kinds not on the table yet, so a hand is a real choice.
    const fresh = left.filter((u) => !kinds.has(u.kind));
    const from = fresh.length > 0 ? fresh : left;
    const total = from.reduce((sum, u) => sum + (u.rare ? 0.4 : 1), 0);
    let roll = rand() * total;
    let pick = from[from.length - 1]!;
    for (const u of from) {
      roll -= u.rare ? 0.4 : 1;
      if (roll <= 0) {
        pick = u;
        break;
      }
    }
    ids.push(pick.id);
    kinds.add(pick.kind);
  }
  return { kind: 'upgrade', ids };
}

export function beginSong(run: TourRun): TourRun {
  return { ...run, inSong: true };
}

export interface SongOutcome {
  score: number;
  accuracy: number;
  maxCombo: number;
  misses: number;
  strays: number;
  combo: number;
  groove: number;
  failed: boolean;
  secondWindUsed: boolean;
  restored?: boolean;
}

export interface Healed {
  label: string;
  amount: number;
}

export function finishSong(run: TourRun, out: SongOutcome, stats: TourStats): { run: TourRun; healed: Healed[] } {
  const current = run.stops[run.stop]!;
  const cleared = !out.failed && out.groove > 0;
  const next: TourRun = {
    ...run,
    inSong: false,
    score: run.score + out.score,
    groove: clampGroove(out.groove),
    combo: run.upgrades['long-set'] ? out.combo : 0,
    secondWindUsed: out.secondWindUsed,
    results: [
      ...run.results,
      { trackId: current.trackId, score: out.score, accuracy: out.accuracy, maxCombo: out.maxCombo, misses: out.misses, cleared, ...(out.restored === undefined ? {} : { restored: out.restored }) },
    ],
  };
  if (!cleared) return { run: { ...next, phase: 'over', won: false, offer: null, groove: 0 }, healed: [] };
  if (run.stop >= run.stops.length - 1) return { run: { ...next, phase: 'over', won: true, offer: null }, healed: [] };
  const healed: Healed[] = [{ label: 'Rest', amount: REST_HEAL }];
  if (run.upgrades['merch-table']) healed.push({ label: 'Merch Table', amount: Math.min(20, Math.floor(out.maxCombo / 5)) });
  if (run.upgrades['clean-exit'] && out.misses <= 2) healed.push({ label: 'Clean Exit', amount: 25 });
  next.groove = clampGroove(next.groove + healed.reduce((sum, h) => sum + h.amount, 0));
  next.phase = 'pick';
  next.offer = makeOffer(next, stats);
  return { run: next, healed: healed.filter((h) => h.amount > 0) };
}

export function redraw(run: TourRun, stats: TourStats): TourRun {
  if (run.phase !== 'pick' || run.offer?.kind !== 'upgrade' || run.redraws <= 0) return run;
  const next = { ...run, redraws: run.redraws - 1, redrawsUsed: run.redrawsUsed + 1 };
  return { ...next, offer: makeOffer(next, stats) };
}

export function pick(run: TourRun, id: string): TourRun {
  if (run.phase !== 'pick' || !run.offer || !(run.offer.ids as string[]).includes(id)) return run;
  const next: TourRun = { ...run, phase: 'stop', stop: run.stop + 1, offer: null };
  if (run.offer.kind === 'guest') {
    next.guest = id as CharacterId;
    if (id === 'neon') next.redraws += 1;
  } else {
    const chosen = id as UpgradeId;
    next.upgrades = { ...run.upgrades, [chosen]: (run.upgrades[chosen] ?? 0) + 1 };
    if (chosen === 'water-break') next.groove = clampGroove(next.groove + 20);
  }
  next.groove = clampGroove(next.groove + 8 * (next.upgrades['water-break'] ?? 0));
  return next;
}

/** Left or closed part-way through a song: the stop is replayed with less groove. */
export function leaveSong(run: TourRun, grooveNow: number): TourRun {
  const groove = Math.min(run.groove, grooveNow) - LEAVE_COST;
  if (groove <= 0) return { ...run, inSong: false, phase: 'over', won: false, groove: 0 };
  return { ...run, inSong: false, groove };
}

const DIFFICULTIES: readonly Difficulty[] = ['chill', 'normal', 'hard'];

/** Saved tours come from storage, so anything unexpected is dropped rather than trusted. */
export function parseRun(raw: unknown): TourRun | null {
  const r = raw as TourRun | null;
  if (!r || typeof r !== 'object' || r.v !== 1) return null;
  const num = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
  if (![r.seed, r.stop, r.groove, r.combo, r.score, r.hotLane, r.redraws, r.redrawsUsed].every(num)) return null;
  if (!DIFFICULTIES.includes(r.difficulty) || !isCharacterId(r.lead) || !isCharacterId(r.headliner)) return null;
  if (r.guest !== null && !isCharacterId(r.guest)) return null;
  if (!Array.isArray(r.stops) || r.stops.length !== TOUR_STOPS || r.stop < 0 || r.stop >= TOUR_STOPS) return null;
  if (!r.stops.every((s) => s && isTrackId(s.trackId) && num(s.start) && num(s.end) && s.end > s.start)) return null;
  if (!Array.isArray(r.results) || !r.upgrades || typeof r.upgrades !== 'object') return null;
  if (!Object.keys(r.upgrades).every(isUpgradeId)) return null;
  if (r.phase !== 'stop' && r.phase !== 'pick') return null;
  if (r.phase === 'pick') {
    if (!r.offer || !Array.isArray(r.offer.ids) || r.offer.ids.length === 0) return null;
    const ok = r.offer.kind === 'guest' ? r.offer.ids.every(isCharacterId) : r.offer.ids.every(isUpgradeId);
    if (!ok) return null;
  }
  return r;
}
