import type { CharacterId } from '../dancers/characters';
import type { Difficulty } from '../rules/types';

/**
 * Tour mode content: dancer powers, headliner twists and upgrades.
 * House rule: nothing here may change the timing windows. Upgrades change rewards, risks and recovery.
 */

export interface DancerPower {
  title: string;
  /** What she gives as the lead, and also as a guest. */
  power: string;
  /** The price of leading with her. Guests come without it. */
  catch: string;
}

export const DANCER_POWERS: Record<CharacterId, DancerPower> = {
  neon: { title: 'All-rounder', power: '+10% points, and one free redraw of your upgrade cards.', catch: 'No weakness, no big trick.' },
  ginger: { title: 'Streak queen', power: 'Your streak bonus grows twice as fast.', catch: 'Breaking a streak of 25 or more costs 2 extra groove.' },
  cherry: { title: 'High roller', power: 'One hit in ten pays 5 times the points.', catch: 'Every miss costs a random amount, from light to brutal.' },
  sage: { title: 'Free spirit', power: 'After 20 hits in a row, your next miss is forgiven.', catch: '10% fewer points.' },
  cadence: { title: 'Counterpuncher', power: 'Perfects heal double and pay 20% more.', catch: 'Goods cost 1 groove.' },
  drifa: { title: 'Heavy hitter', power: '+40% points.', catch: 'Hits heal 30% less.' },
};

export interface HeadlinerTwist {
  name: string;
  text: string;
}

export const HEADLINERS: Record<CharacterId, HeadlinerTwist> = {
  neon: { name: 'Power Surge', text: 'Misses hurt more and more as the song goes on.' },
  ginger: { name: 'Keep It Rolling', text: 'You only heal while your streak is 10 or more.' },
  cherry: { name: 'Stolen Spotlight', text: 'She claims one lane at a time. Misses in it cost double.' },
  sage: { name: 'Slow Drift', text: 'Your groove drains slowly for the whole song.' },
  cadence: { name: 'No Mercy', text: 'Goods cost groove instead of healing it.' },
  drifa: { name: 'Deep Freeze', text: 'Hits heal half as much.' },
};

export type UpgradeId =
  | 'encore-energy' | 'steady-hands' | 'water-break' | 'crowd-surf' | 'merch-table' | 'second-wind'
  | 'velvet-rope' | 'metronome' | 'iron-mic' | 'safety-catch'
  | 'hot-lane' | 'edge-walker' | 'glass-heels' | 'no-net' | 'double-dare'
  | 'spotlight' | 'long-set' | 'big-finish' | 'on-the-one' | 'fever-pitch'
  | 'clean-exit' | 'backstage-pass' | 'top-billing' | 'double-guard';

export type UpgradeKind = 'heal' | 'guard' | 'risk' | 'points';

export const KIND_LABEL: Record<UpgradeKind, string> = { heal: 'Recovery', guard: 'Shield', risk: 'Risk', points: 'Points' };

export interface TourStats {
  tours: number;
  wins: number;
  stopsCleared: number;
  bestStop: number;
  headliners: number;
  perfects: number;
  cleanStops: number;
}

export interface Upgrade {
  id: UpgradeId;
  name: string;
  kind: UpgradeKind;
  text: string;
  /** Text for the second copy, when it can be taken twice. */
  again?: string;
  max: number;
  rare?: boolean;
  /** Only offered on these difficulties (Chill and Normal charts have almost no doubles). */
  only?: readonly Difficulty[];
  /** Absent: available from the first tour. */
  unlock?: { hint: string; met: (stats: TourStats) => boolean };
}

export const UPGRADES: readonly Upgrade[] = [
  { id: 'encore-energy', name: 'Encore Energy', kind: 'heal', text: 'Every 25th Perfect heals 5 groove.', again: 'Every 25th Perfect heals 10 groove.', max: 2 },
  { id: 'steady-hands', name: 'Steady Hands', kind: 'heal', text: 'Greats heal as much as Perfects.', max: 1 },
  { id: 'water-break', name: 'Water Break', kind: 'heal', text: 'Heal 20 now, and 8 more before every stop.', again: 'Heal 20 now, and 16 before every stop.', max: 2 },
  { id: 'crowd-surf', name: 'Crowd Surf', kind: 'heal', text: 'Every 40 hits in a row heals 12 groove.', again: 'Every 40 hits in a row heals 24 groove.', max: 2 },
  { id: 'merch-table', name: 'Merch Table', kind: 'heal', text: 'After each stop, heal 1 for every 5 of your best streak, up to 20.', max: 1 },
  { id: 'second-wind', name: 'Second Wind', kind: 'heal', text: 'Once per tour, running out of groove brings you back at 35.', max: 1, rare: true },
  { id: 'velvet-rope', name: 'Velvet Rope', kind: 'guard', text: 'Start every stop with a shield. A shield absorbs one miss and saves your streak.', again: 'Start every stop with 2 shields.', max: 2 },
  { id: 'metronome', name: 'Metronome', kind: 'guard', text: '15 Perfects in a row build a shield. You can hold 3.', max: 1 },
  { id: 'iron-mic', name: 'Iron Mic', kind: 'guard', text: 'Misses cost 25% less groove. All points drop by 15%.', max: 1 },
  { id: 'hot-lane', name: 'Hot Lane', kind: 'risk', text: 'One lane pays triple, and so do Slams. Misses in it cost double.', max: 1 },
  { id: 'edge-walker', name: 'Edge Walker', kind: 'risk', text: 'While your groove is below 40, hits pay 80% more.', max: 1 },
  { id: 'spotlight', name: 'Spotlight', kind: 'points', text: 'Perfects pay 25% more.', again: 'Perfects pay 50% more.', max: 2 },
  { id: 'long-set', name: 'Long Set', kind: 'points', text: 'Your streak carries over from one stop to the next.', max: 1 },
  { id: 'big-finish', name: 'Big Finish', kind: 'points', text: 'The last 15 seconds of every stop pay double.', max: 1 },
  { id: 'double-guard', name: 'Double Guard', kind: 'guard', text: 'Every 5th double you hit builds a shield. You can hold 3.', max: 1, only: ['hard', 'expert'] },
  {
    id: 'on-the-one', name: 'On the One', kind: 'points', text: 'Every 8th hit in a row pays 4 times the points.', max: 1,
    unlock: { hint: 'Clear 5 stops', met: (s) => s.stopsCleared >= 5 },
  },
  {
    id: 'fever-pitch', name: 'Fever Pitch', kind: 'points', text: 'While your groove is 80 or more, hits pay 35% more.', max: 1,
    unlock: { hint: 'Reach stop 4', met: (s) => s.bestStop >= 4 },
  },
  {
    id: 'clean-exit', name: 'Clean Exit', kind: 'heal', text: 'Finish a stop with 2 misses or fewer to heal 25.', max: 1,
    unlock: { hint: 'Clear a stop without a miss', met: (s) => s.cleanStops >= 1 },
  },
  {
    id: 'glass-heels', name: 'Glass Heels', kind: 'risk', text: 'All points up 60%. Misses cost 30% more groove.', max: 1,
    unlock: { hint: 'Clear 12 stops', met: (s) => s.stopsCleared >= 12 },
  },
  {
    id: 'safety-catch', name: 'Safety Catch', kind: 'guard', text: 'Misses cost 15% less groove, and halve your streak instead of ending it.', max: 1, rare: true,
    unlock: { hint: 'Reach a headliner', met: (s) => s.headliners >= 1 },
  },
  {
    id: 'double-dare', name: 'Double Dare', kind: 'risk', text: 'Doubles pay triple. Missing either half costs 50% more.', max: 1, only: ['hard', 'expert'],
    unlock: { hint: 'Hit 1,000 Perfects on tour', met: (s) => s.perfects >= 1000 },
  },
  {
    id: 'backstage-pass', name: 'Backstage Pass', kind: 'points', text: 'Choose from 4 upgrades instead of 3 from now on.', max: 1, rare: true,
    unlock: { hint: 'Finish a tour', met: (s) => s.wins >= 1 },
  },
  {
    id: 'top-billing', name: 'Top Billing', kind: 'risk', text: 'The headliner pays 2.5 times the points, but every miss there costs 25% more.', max: 1,
    unlock: { hint: 'Reach 3 headliners', met: (s) => s.headliners >= 3 },
  },
  {
    id: 'no-net', name: 'No Net', kind: 'risk', text: 'Points double. Hits heal about a third as much, but other healing still works.', max: 1, rare: true,
    unlock: { hint: 'Finish 2 tours', met: (s) => s.wins >= 2 },
  },
];

const BY_ID = new Map(UPGRADES.map((u) => [u.id, u]));

export function upgrade(id: UpgradeId): Upgrade {
  const found = BY_ID.get(id);
  if (!found) throw new Error(`Unknown upgrade ${id}`);
  return found;
}

export function isUpgradeId(value: unknown): value is UpgradeId {
  return typeof value === 'string' && BY_ID.has(value as UpgradeId);
}

export function isUnlocked(item: Upgrade, stats: TourStats): boolean {
  return !item.unlock || item.unlock.met(stats);
}
