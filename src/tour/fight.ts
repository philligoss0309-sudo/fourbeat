import { CHARACTER_LIST, type CharacterId } from '../dancers/characters';
import { hashString, mulberry32 } from '../rules/prng';
import type { JudgementName, Note } from '../rules/types';

/**
 * Static fights. A Static copy of a dancer turns up at most stops and sends out small enemies, one at a time.
 * Each enemy claims a lane: hits there wear it down, misses there cost double. Pop them all and the signal is restored.
 * The headliner is the real rival, half taken over, and fights with all four.
 */

export type FoeId = 'Skip' | 'Mute' | 'Hum' | 'Clip';
export const FOE_IDS: readonly FoeId[] = ['Skip', 'Mute', 'Hum', 'Clip'];

export const FOE_TEXT: Record<FoeId, string> = {
  Skip: 'jumps to another lane partway through.',
  Mute: 'hits in its lane don’t heal you.',
  Hum: 'drains your groove until you pop it.',
  Clip: 'Goods don’t hurt it.',
};

/** What each dancer says while Static has her signal, and once it is back. */
export const FIGHT_LINES: Record<CharacterId, readonly [string, string]> = {
  neon: ['Nobody is listening. I turned the volume down myself.', 'Whoa. Was I flat that whole time?'],
  ginger: ['No bass. No bounce. No you.', 'There’s my low end! I missed it.'],
  cherry: ['This spotlight only has room for one of me.', 'Finally. My good light is back.'],
  sage: ['Shh. It’s calmer with the signal off.', 'Mm. I can hear the crowd breathing again.'],
  cadence: ['I rang the bell. You just didn’t hear it.', 'Good round. Glad you kept swinging.'],
  drifa: ['Silence is the heaviest sound there is.', 'The ice sings again. Well fought.'],
};

export interface Boss {
  id: CharacterId;
  headliner: boolean;
  foes: FoeId[];
}

export const FOE_HITS = 5;
const FOE_HITS_MIN = 3;
/** Notes already on screen when an enemy lands are not held against you. */
export const FOE_GRACE = 1.4;
const FOE_REST = 2.5;
/** Drain while Hum is out, in groove per second. */
export const HUM_DRAIN = 0.22;
export const RESTORE_HEAL = { copy: 8, headliner: 15 } as const;
/** Enemies at each stop. The opener is a clean warm-up. */
export const FOES_PER_STOP: readonly number[] = [0, 1, 1, 2, 2, 3, 4];

function shuffled<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export interface FightRoute {
  seed: number;
  headliner: CharacterId;
  stops: readonly { trackId: string }[];
}

/** Everyone you meet on this tour. Worked out from the tour itself, so tours saved before fights existed get them too. */
export function bossesFor(run: FightRoute): (Boss | null)[] {
  const rand = mulberry32(hashString(`${run.seed}|static`));
  const open = shuffled(CHARACTER_LIST.filter((id) => id !== run.headliner), rand);
  const order = shuffled(FOE_IDS, rand);
  let next = 0;
  return run.stops.map((stop, i) => {
    const count = FOES_PER_STOP[i] ?? 0;
    if (count === 0) return null;
    const foes = Array.from({ length: count }, () => order[next++ % order.length]!);
    if (i === run.stops.length - 1) return { id: run.headliner, headliner: true, foes: shuffled(FOE_IDS, rand) };
    // Her own song if she hasn't appeared yet, otherwise whoever is left.
    const owner = open.findIndex((id) => stop.trackId.startsWith(id));
    const [id] = open.splice(owner < 0 ? 0 : owner, 1);
    return { id: id!, headliner: false, foes };
  });
}

/** A Slam covers the whole board. It counts as a hit in every lane, and its miss belongs to none, since no lane is shown on it. */
export const reachesLane = (note: Note, lane: number): boolean => note.flick === 'slam' || note.lane === lane;
export const inLane = (note: Note, lane: number): boolean => note.flick !== 'slam' && note.lane === lane;

export interface LiveFoe {
  name: FoeId;
  lane: number;
  hits: number;
  /** Hits it takes to pop. Fewer on sparse charts. */
  need: number;
  /** Song time when it showed up in this lane. */
  since: number;
}

export type FightEvent = 'arrive' | 'hit' | 'jump' | 'pop' | 'restore';

export class Fight {
  foe: LiveFoe | null = null;
  /** Enemies popped so far. */
  popped = 0;
  restored = false;
  onEvent: ((event: FightEvent, foe: LiveFoe) => void) | null = null;
  private notes: readonly Note[] = [];
  private rand: () => number;
  private readyAt = 0;
  /** The lane the next enemy takes, once its warning has shown it. */
  private planned = -1;

  constructor(
    readonly boss: Boss,
    private readonly start: number,
    private readonly end: number,
    private readonly seed: number,
  ) {
    this.rand = mulberry32(seed);
  }

  begin(notes: readonly Note[]): void {
    this.notes = notes;
    this.rand = mulberry32(this.seed);
    this.foe = null;
    this.popped = 0;
    this.restored = false;
    this.readyAt = 0;
    this.planned = -1;
  }

  /** 1 while Static has all of her it can hold, 0 once her signal is back. */
  get hold(): number {
    return this.restored ? 0 : 1 - this.popped / this.boss.foes.length;
  }

  /** The lane where misses cost double right now, or -1. */
  claims(time: number): number {
    return this.foe && time >= this.foe.since + FOE_GRACE ? this.foe.lane : -1;
  }

  /** When the next enemy shows up. */
  private get due(): number {
    const span = this.end - this.start;
    return Math.max(this.start + span * (0.1 + (0.68 * this.popped) / this.boss.foes.length), this.readyAt);
  }

  /** Within `ahead` seconds of the next enemy: its lane, and the seconds left. Null otherwise. */
  warning(time: number, ahead: number): { lane: number; left: number } | null {
    const { due } = this;
    if (this.foe || this.restored || due >= this.end || time < Math.max(this.start, due - ahead)) return null;
    if (this.planned < 0) this.planned = this.pickLane(due, -1);
    return { lane: this.planned, left: Math.max(0, due - time) };
  }

  update(time: number): void {
    if (this.foe || this.restored || time >= this.end) return;
    const span = this.end - this.start;
    if (time < this.due) return;
    const lane = this.planned < 0 ? this.pickLane(time, -1) : this.planned;
    this.planned = -1;
    // Its share of the song left: half the notes in its lane there should be enough.
    const until = time + Math.min((span * 0.68) / this.boss.foes.length, this.end - time);
    const there = this.notes.filter((n) => n.lane === lane && n.time > time && n.time < until).length;
    const need = Math.max(FOE_HITS_MIN, Math.min(FOE_HITS, Math.floor(there * 0.5)));
    this.foe = { name: this.boss.foes[this.popped]!, lane, hits: 0, need, since: time };
    this.onEvent?.('arrive', this.foe);
  }

  hit(note: Note, name: Exclude<JudgementName, 'miss'>): FightEvent | null {
    const foe = this.foe;
    if (!foe || !reachesLane(note, foe.lane)) return null;
    if (foe.name === 'Clip' && name === 'good') return null;
    foe.hits += 1;
    let event: FightEvent = 'hit';
    if (foe.hits >= foe.need) {
      this.foe = null;
      this.popped += 1;
      this.readyAt = note.time + FOE_REST;
      this.restored = this.popped >= this.boss.foes.length;
      event = this.restored ? 'restore' : 'pop';
    } else if (foe.name === 'Skip' && foe.hits === 2) {
      foe.lane = this.pickLane(note.time, foe.lane);
      foe.since = note.time;
      event = 'jump';
    }
    this.onEvent?.(event, foe);
    return event;
  }

  /** A miss in its lane lets the enemy recover one hit. */
  miss(note: Note): void {
    if (this.foe && inLane(note, this.foe.lane) && this.foe.hits > 0) this.foe.hits -= 1;
  }

  /** One of the two busiest lanes coming up, so there is always something to hit it with. */
  private pickLane(time: number, avoid: number): number {
    const soon = [0, 0, 0, 0];
    for (const n of this.notes) {
      if (n.time > time + 0.3 && n.time < Math.min(this.end, time + 16)) soon[n.lane]! += 1;
    }
    const lanes = [0, 1, 2, 3].filter((l) => l !== avoid).sort((a, b) => soon[b]! - soon[a]!);
    return lanes[this.rand() < 0.5 && soon[lanes[1]!]! >= FOE_HITS + 2 ? 1 : 0]!;
  }
}
