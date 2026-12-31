import type { CharacterId } from '../dancers/characters';
import { BASE_SCORE, scoreMultiplier, type RunRules } from '../rules/game';
import { HOLD_BASE } from '../rules/holds';
import { mulberry32 } from '../rules/prng';
import type { Difficulty, JudgementName, Note } from '../rules/types';
import type { UpgradeId } from './catalog';
import { HUM_DRAIN, RESTORE_HEAL, inLane, reachesLane, type Fight } from './fight';

export type Upgrades = Partial<Record<UpgradeId, number>>;

export interface StopSetup {
  lead: CharacterId;
  guest: CharacterId | null;
  upgrades: Upgrades;
  hotLane: number;
  difficulty: Difficulty;
  /** 0-based stop number. */
  stop: number;
  /** The headliner's twist, or null on ordinary stops. */
  headliner: CharacterId | null;
  /** The Static fight at this stop, if there is one. */
  fight?: Fight | null;
  startGroove: number;
  startCombo: number;
  secondWindUsed: boolean;
  /** Song time where this stop ends. */
  end: number;
  start: number;
  seed: number;
}

/** Groove a flawless stop gives back from hits alone, however many notes the chart has. */
export const HEAL_BUDGET = 36;
const HEAL_SHARE: Record<Exclude<JudgementName, 'miss'>, number> = { perfect: 1, great: 0.6, good: 0.2 };
/** Busier charts have more chances to miss, so each miss costs less. */
export const MISS_COST: Record<Difficulty, number> = { chill: 2.9, normal: 2.9, hard: 2.9, expert: 2.9 };
/** Notes per second of a usual chart. A busier song charges less per miss and a sparse one more, so no stop is a wall. */
const USUAL_DENSITY: Record<Difficulty, number> = { chill: 1.4, normal: 2.7, hard: 4.3, expert: 5.5 };
/** Each stop makes misses this much more expensive. */
export const MISS_RAMP = 0.24;
export const MAX_SHIELDS = 3;

export function missCost(difficulty: Difficulty, stop: number): number {
  return MISS_COST[difficulty] * (1 + MISS_RAMP * stop);
}

/** How much a miss in this song costs against a usual one. */
export function missScale(difficulty: Difficulty, notes: readonly Note[]): number {
  const span = (notes[notes.length - 1]?.time ?? 0) - (notes[0]?.time ?? 0);
  if (span < 10) return 1;
  return Math.max(0.75, Math.min(1.25, (USUAL_DENSITY[difficulty] / (chartNotes(notes) / span)) ** 0.6));
}

/** Notes in the chart as it was written. A swipe or slam may stand in for the neighbours that made way for it. */
const chartNotes = (notes: readonly Note[]): number => notes.reduce((sum, note) => sum + (note.worth ?? 1), 0);

/** One stop's scoring, built from the dancer, her guest, the upgrades and the headliner's twist. */
export class TourRules implements RunRules {
  readonly startGroove: number;
  readonly startCombo: number;
  shields = 0;
  secondWindUsed: boolean;
  /** Lane an enemy or the headliner has claimed, or -1. */
  claimedLane = -1;
  /** Called when an upgrade or power visibly does something. */
  onProc: ((label: string, good: boolean) => void) | null = null;

  private healPerNote = 0;
  private missEach = 0;
  private perfects = 0;
  private perfectRow = 0;
  private hitRow = 0;
  private doubles = 0;
  private partners = new Map<Note, Note>();
  private doublesSeen = new Set<Note>();
  private rand: () => number;
  private lastDrainAt = -1;
  private firstNoteAt = 0;

  constructor(private readonly s: StopSetup) {
    this.startGroove = s.startGroove;
    this.startCombo = s.startCombo;
    this.secondWindUsed = s.secondWindUsed;
    this.rand = mulberry32(s.seed);
  }

  private has(id: UpgradeId): number {
    return this.s.upgrades[id] ?? 0;
  }

  /** Her power works whether she leads or guests. */
  private power(id: CharacterId): boolean {
    return this.s.lead === id || this.s.guest === id;
  }

  /** Her drawback only applies when she leads. */
  private leads(id: CharacterId): boolean {
    return this.s.lead === id;
  }

  /** The headliner's twist lifts once her signal is back. */
  private get twist(): CharacterId | null {
    return this.s.fight?.restored ? null : this.s.headliner;
  }

  begin(notes: readonly Note[]): void {
    this.s.fight?.begin(notes);
    this.rand = mulberry32(this.s.seed);
    this.shields = Math.min(MAX_SHIELDS, this.has('velvet-rope'));
    this.perfects = this.perfectRow = this.hitRow = this.doubles = 0;
    this.secondWindUsed = this.s.secondWindUsed;
    this.claimedLane = -1;
    this.lastDrainAt = -1;
    this.partners.clear();
    this.doublesSeen.clear();
    for (let i = 1; i < notes.length; i += 1) {
      const a = notes[i - 1]!;
      const b = notes[i]!;
      if (Math.abs(a.time - b.time) > 0.008) continue;
      this.partners.set(a, b);
      this.partners.set(b, a);
    }
    this.firstNoteAt = notes[0]?.time ?? 0;
    this.missEach = missCost(this.s.difficulty, this.s.stop) * missScale(this.s.difficulty, notes);
    this.healPerNote = HEAL_BUDGET / Math.max(40, chartNotes(notes));
  }

  hit(note: Note, name: Exclude<JudgementName, 'miss'>, combo: number, groove: number): { points: number; groove: number } {
    this.hitRow += 1;
    const perfect = name === 'perfect';
    this.perfectRow = perfect ? this.perfectRow + 1 : 0;
    if (perfect) this.perfects += 1;

    // --- points ---
    const streak = this.power('ginger') ? combo * 2 : combo;
    let points = BASE_SCORE[name] * (note.worth ?? 1) * scoreMultiplier(streak, groove);
    if (this.power('neon')) points *= 1.1;
    if (this.power('drifa')) points *= 1.4;
    if (this.leads('sage')) points *= 0.9;
    if (this.power('cadence') && perfect) points *= 1.2;
    if (this.power('cherry') && this.rand() < 0.1) {
      points *= 5;
      this.proc('Jackpot ×5');
    }
    if (perfect) points *= 1 + 0.25 * this.has('spotlight');
    if (this.has('iron-mic')) points *= 0.85;
    if (this.has('glass-heels')) points *= 1.6;
    if (this.has('no-net')) points *= 2;
    if (this.has('hot-lane') && reachesLane(note, this.s.hotLane)) points *= 3;
    if (this.has('edge-walker') && groove < 40) points *= 1.8;
    if (this.has('fever-pitch') && groove >= 80) points *= 1.35;
    if (this.has('big-finish') && note.time >= this.s.end - 15) points *= 2;
    if (this.has('on-the-one') && this.hitRow % 8 === 0) points *= 4;
    if (this.has('double-dare') && this.partners.has(note)) points *= 3;
    if (this.s.headliner) points *= this.has('top-billing') ? 2.5 : 1.5;

    // --- healing from the hit itself ---
    let heal = this.healPerNote * (note.worth ?? 1) * (this.has('steady-hands') && name === 'great' ? 1 : HEAL_SHARE[name]);
    if (perfect && this.power('cadence')) heal *= 2;
    if (this.leads('drifa')) heal *= 0.7;
    if (this.twist === 'drifa') heal *= 0.5;
    if (this.twist === 'ginger' && combo < 10) heal = 0;
    if (this.has('no-net')) heal *= 0.35;
    if (name === 'good') {
      if (this.leads('cadence')) heal = -1;
      if (this.twist === 'cadence') heal = -2;
    }

    // --- the Static fight ---
    const fight = this.s.fight;
    if (fight) {
      if (fight.foe?.name === 'Mute' && inLane(note, fight.foe.lane)) heal = Math.min(heal, 0);
      const event = fight.hit(note, name);
      if (event === 'pop' || event === 'restore') points *= 5;
      if (event === 'restore') heal += RESTORE_HEAL[fight.boss.headliner ? 'headliner' : 'copy'];
    }

    // --- bonuses on top ---
    const encore = this.has('encore-energy');
    if (encore && perfect && this.perfects % 25 === 0) {
      heal += 5 * encore;
      this.proc(`Encore +${5 * encore}`);
    }
    const surf = this.has('crowd-surf');
    if (surf && this.hitRow % 40 === 0) {
      heal += 12 * surf;
      this.proc(`Crowd Surf +${12 * surf}`);
    }
    if (this.has('metronome') && this.perfectRow > 0 && this.perfectRow % 15 === 0) this.addShield();
    const other = this.partners.get(note);
    if (other && this.has('double-guard') && other.judged && other.judgement !== 'miss' && !this.doublesSeen.has(other)) {
      this.doublesSeen.add(note);
      this.doubles += 1;
      if (this.doubles % 5 === 0) this.addShield();
    }
    return { points, groove: heal };
  }

  miss(note: Note, combo: number, _groove: number): { loss: number; combo: number } {
    const forgiven = this.power('sage') && this.hitRow >= 20;
    this.perfectRow = 0;
    this.hitRow = 0;
    this.s.fight?.miss(note);
    if (forgiven) {
      this.proc('Forgiven');
      return { loss: 0, combo };
    }
    if (this.shields > 0) {
      this.shields -= 1;
      this.proc('Shielded');
      return { loss: 0, combo };
    }
    let loss = this.missEach;
    if (this.leads('cherry')) loss *= 0.4 + this.rand() * 1.2;
    if (this.leads('ginger') && combo >= 25) loss += 2;
    if (this.has('iron-mic')) loss *= 0.75;
    if (this.has('safety-catch')) loss *= 0.85;
    if (this.has('glass-heels')) loss *= 1.3;
    if (this.has('hot-lane') && inLane(note, this.s.hotLane)) loss *= 2;
    if (this.has('double-dare') && this.partners.has(note)) loss *= 1.5;
    if (this.s.headliner && this.has('top-billing')) loss *= 1.25;
    if (this.twist === 'neon') loss *= 1 + this.progress(note.time);
    if (inLane(note, this.claimedLane)) loss *= 2;
    return { loss, combo: this.has('safety-catch') ? Math.floor(combo / 2) : 0 };
  }

  /** Holds pay points only. Shields and healing stay with the hits themselves. */
  holdDone(_note: Note, combo: number, groove: number): { points: number; groove: number } {
    const billing = this.s.headliner ? (this.has('top-billing') ? 2.5 : 1.5) : 1;
    return { points: HOLD_BASE * scoreMultiplier(combo, groove) * billing, groove: 0 };
  }

  /** Letting go early costs half a miss. It never spends a shield and leaves a Perfect streak alone. */
  holdDrop(_note: Note, combo: number): { loss: number; combo: number } {
    if (this.power('sage') && this.hitRow >= 20) {
      this.proc('Forgiven');
      return { loss: 0, combo };
    }
    return { loss: this.missEach * 0.5, combo: this.has('safety-catch') ? Math.floor(combo / 2) : 0 };
  }

  /** Mashing costs a quarter of a miss, and never spends a shield. */
  stray(combo: number, broke: boolean): { loss: number; combo: number } {
    this.perfectRow = 0;
    this.hitRow = 0;
    const kept = this.has('safety-catch') ? Math.floor(combo / 2) : 0;
    return { loss: this.missEach * 0.25, combo: broke ? kept : combo };
  }

  drain(chartTime: number): number {
    const fight = this.s.fight;
    fight?.update(chartTime);
    this.claimedLane = fight?.foe ? fight.claims(chartTime) : -1;
    if (this.twist === 'cherry' && !fight?.foe) {
      const lane = Math.floor(Math.max(0, chartTime - this.s.start) / 12);
      this.claimedLane = (this.s.seed + lane * 3) % 4;
    }
    const last = this.lastDrainAt;
    this.lastDrainAt = chartTime;
    if (last < 0 || chartTime < this.firstNoteAt || chartTime > this.s.end) return 0;
    const rate = (this.twist === 'sage' ? 0.28 : 0) + (fight?.foe?.name === 'Hum' ? HUM_DRAIN : 0);
    return Math.max(0, Math.min(0.5, chartTime - last)) * rate;
  }

  rescue(): number {
    if (!this.has('second-wind') || this.secondWindUsed) return 0;
    this.secondWindUsed = true;
    this.proc('Second Wind');
    return 35;
  }

  private progress(time: number): number {
    return Math.max(0, Math.min(1, (time - this.s.start) / Math.max(1, this.s.end - this.s.start)));
  }

  private addShield(): void {
    if (this.shields >= MAX_SHIELDS) return;
    this.shields += 1;
    this.proc('Shield up');
  }

  private proc(label: string): void {
    this.onProc?.(label, true);
  }
}
