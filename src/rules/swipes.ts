/**
 * Swipe and Slam notes. A plain press never plays one: it takes a quick move in its direction.
 * Touch flicks a finger, keys use A, ; and Space or a roll across two lanes, and a controller uses a stick.
 */
import { noteEnd } from './holds';
import { hashString, mulberry32 } from './prng';
import type { Difficulty, Flick, Note, Windows } from './types';

export type SwipeDir = 'left' | 'right' | 'up';
/** Battle mode also throws and blocks downward. No note is a downward swipe. */
export type Move = SwipeDir | 'down';

/** A swipe starts before it can be recognised and has no sharp moment, so it gets a little more room than a press. */
export const SWIPE_WINDOWS: Readonly<Windows> = { perfect: 0.06, great: 0.11, good: 0.15 };
export const SLAM_WINDOWS: Readonly<Windows> = { perfect: 0.07, great: 0.12, good: 0.17 };

export function flickWindows(flick: Flick, base: Windows): Windows {
  const own = flick === 'slam' ? SLAM_WINDOWS : SWIPE_WINDOWS;
  return { perfect: Math.max(base.perfect, own.perfect), great: Math.max(base.great, own.great), good: Math.max(base.good, own.good) };
}

/** A slam is an upward swipe anywhere on the board. */
export const flickTakes = (flick: Flick, dir: SwipeDir): boolean => (flick === 'slam' ? 'up' : flick) === dir;

/** Screen direction of each move. */
export const FLICK_VECTOR: Readonly<Record<Flick, readonly [number, number]>> = { left: [-1, 0], right: [1, 0], up: [0, -1], slam: [0, -1] };

// ---------- placing them in a song ----------

interface SwipePlan {
  /** Fewest beats from one swipe to the next, and from one slam to the next. */
  every: number;
  slam: number;
  /** Clear seconds around a swipe: to any other note, then to the last and next note for the same thumb. */
  any: number;
  before: number;
  after: number;
  /** Clear seconds around a slam on every lane, because it covers the whole board. */
  board: number;
  /** How many plain notes may make way for one swipe. Busy charts have no gaps, so the move takes the place of its neighbours. */
  thin: number;
}
export const SWIPE_PLANS: Readonly<Record<Difficulty, SwipePlan>> = {
  chill: { every: 8, slam: 32, any: 0.2, before: 0.28, after: 0.34, board: 0.38, thin: 0 },
  normal: { every: 7, slam: 32, any: 0.2, before: 0.28, after: 0.34, board: 0.38, thin: 1 },
  hard: { every: 8, slam: 32, any: 0.17, before: 0.24, after: 0.3, board: 0.3, thin: 3 },
  expert: { every: 8, slam: 32, any: 0.15, before: 0.22, after: 0.28, board: 0.27, thin: 4 },
};
/** No swipes this early, so a song starts on plain notes. */
const WARMUP_BEATS = 12;

/** Lanes 1 and 2 belong to the left thumb, 3 and 4 to the right. */
const thumb = (lane: number): number => lane >> 1;

/** Sideways swipes never start toward the near edge of the phone, where they would trigger the browser's Back. */
function direction(lane: number, roll: number): SwipeDir {
  if (roll < 0.25) return 'up';
  if (lane === 0) return 'right';
  if (lane === 3) return 'left';
  // Outward or inward for that thumb, so a mirrored song mirrors its swipes too.
  const outward = roll < 0.6;
  return (lane === 1) === outward ? 'left' : 'right';
}

/**
 * Turns some notes of a finished chart into swipes and slams. It moves and adds nothing. Where a chart is too busy for the
 * move, up to `thin` plain neighbours give way, and the swipe pays for them so the song's top score stays about the same.
 * Only notes on a beat qualify, and never one during a hold.
 */
export function placeSwipes(notes: readonly Note[], bpm: number, difficulty: Difficulty, seed: string, firstBeat = 0): Note[] {
  const out = notes.map((note) => ({ ...note }));
  if (!out.length || !(bpm > 0)) return out;
  const plan = SWIPE_PLANS[difficulty];
  const beat = 60 / bpm;
  const rand = mulberry32(hashString(`${seed}|${difficulty}|swipes-v1`));
  const start = out[0]!.time + WARMUP_BEATS * beat;
  const gone = new Set<Note>();
  let nextSwipe = start;
  let nextSlam = start + plan.slam * 0.5 * beat;
  let heldUntil = -Infinity;

  /** The notes in the way of a move at `i`, or null when one of them has to stay. */
  const inTheWay = (i: number, slam: boolean): Note[] | null => {
    const note = out[i]!;
    const found: Note[] = [];
    for (const step of [-1, 1]) {
      for (let j = i + step; j >= 0 && j < out.length; j += step) {
        const other = out[j]!;
        const gap = Math.abs(other.time - note.time);
        if (gap > 1) break;
        const same = thumb(other.lane) === thumb(note.lane);
        const need = slam ? plan.board : same ? Math.max(plan.any, step < 0 ? plan.before : plan.after) : plan.any;
        if (gap >= need - 0.001 || gone.has(other)) continue;
        if (other.hold || other.flick) return null;
        found.push(other);
      }
    }
    return found.length <= plan.thin + (slam ? 1 : 0) * Math.sign(plan.thin) ? found : null;
  };

  for (let i = 0; i < out.length; i += 1) {
    const note = out[i]!;
    const free = !note.hold && !gone.has(note) && note.time > heldUntil + plan.before;
    heldUntil = Math.max(heldUntil, noteEnd(note));
    if (!free || note.time < start) continue;
    const at = (note.time - firstBeat) / beat;
    if (Math.abs(at - Math.round(at)) > 0.1) continue;
    const slam = note.time >= nextSlam && note.time >= nextSwipe - plan.every * 0.5 * beat && Math.round(at) % 4 === 0;
    let flick: Flick | null = null;
    let clear = slam ? inTheWay(i, true) : null;
    if (clear) flick = 'slam';
    else if (note.time >= nextSwipe && (clear = inTheWay(i, false))) flick = direction(note.lane, rand());
    if (!flick || !clear) continue;
    note.flick = flick;
    if (clear.length) note.worth = 1 + clear.length;
    for (const other of clear) gone.add(other);
    if (flick === 'slam') nextSlam = note.time + plan.slam * beat;
    nextSwipe = note.time + plan.every * beat * (0.7 + rand() * 0.6);
  }
  return out.filter((note) => !gone.has(note));
}

// ---------- glides ----------

/** Seconds from bead to bead. Slower than this reads as separate notes, and faster is a blur. */
export const GLIDE_GAP = { min: 0.08, max: 0.27 };
/** Clear seconds before the first bead and after the last, for both thumbs, since the run crosses the board. */
export const GLIDE_ROOM = { before: 0.24, after: 0.24 };
/** A finger may reach the first bead this early, and any bead this late. Later beads count as soon as the run may start. */
export const GLIDE_EARLY = 0.2;
export const GLIDE_LATE = 0.16;

const GLIDE_EVERY = 12;
/** How many neighbours may give way, as with swipes. The last bead pays for them. */
const GLIDE_THIN: Record<Difficulty, number> = { chill: 0, normal: 0, hard: 2, expert: 4 };

/** Links notes in a row into one glide. They must be in time order, on neighbouring lanes. */
export function linkGlide(run: Note[]): void {
  const dir = run[1]!.lane > run[0]!.lane ? 1 : -1;
  run.forEach((note, i) => {
    note.glide = { from: run[0]!.time, to: run[run.length - 1]!.time, dir, i, n: run.length };
  });
}

/**
 * Turns quick runs of two to four single notes into glides. Their times stay, and their lanes line up side by side.
 * On a phone that makes one easy move out of the runs two thumbs find hardest.
 */
export function placeGlides(notes: readonly Note[], bpm: number, difficulty: Difficulty): Note[] {
  const out = notes.map((note) => ({ ...note }));
  if (!out.length || !(bpm > 0)) return out;
  const beat = 60 / bpm;
  const gone = new Set<Note>();
  /** The notes crowding a run, or null when they can't make way. */
  const inTheWay = (i: number, n: number): Note[] | null => {
    const found: Note[] = [];
    for (let j = i - 1; j >= 0 && out[i]!.time - out[j]!.time < GLIDE_ROOM.before - 0.001; j -= 1) if (!gone.has(out[j]!)) found.push(out[j]!);
    for (let j = i + n; j < out.length && out[j]!.time - out[i + n - 1]!.time < GLIDE_ROOM.after - 0.001; j += 1) found.push(out[j]!);
    return found.length <= GLIDE_THIN[difficulty] && !found.some((note) => note.hold || note.flick || note.glide) ? found : null;
  };
  let next = out[0]!.time + WARMUP_BEATS * beat;
  let heldUntil = -Infinity;
  for (let i = 0; i < out.length; i += 1) {
    const first = out[i]!;
    heldUntil = Math.max(heldUntil, i ? noteEnd(out[i - 1]!) : -Infinity);
    if (gone.has(first) || first.time < next || first.time < heldUntil + GLIDE_ROOM.before - 0.001) continue;
    for (const n of [4, 3, 2]) {
      const run = out.slice(i, i + n);
      if (run.length < n || run.some((note) => note.hold || note.flick)) continue;
      const gap = run[1]!.time - first.time;
      if (gap < GLIDE_GAP.min || gap > GLIDE_GAP.max || run.some((note, k) => k > 0 && Math.abs(note.time - run[k - 1]!.time - gap) > 0.012)) continue;
      const clear = inTheWay(i, n);
      if (!clear) continue;
      const rises = first.lane < 2;
      // Two beads only where the chart already steps to the lane next door.
      if (n === 2 && run[1]!.lane - first.lane !== (rises ? 1 : -1)) continue;
      const start = rises ? Math.min(first.lane, 4 - n) : Math.max(first.lane, n - 1);
      run.forEach((note, k) => { note.lane = rises ? start + k : start - k; });
      linkGlide(run);
      for (const note of clear) gone.add(note);
      if (clear.length) run[n - 1]!.worth = (run[n - 1]!.worth ?? 1) + clear.length;
      next = run[n - 1]!.time + GLIDE_EVERY * beat;
      i += n - 1;
      break;
    }
  }
  return out.filter((note) => !gone.has(note));
}

/** 0 to 1 over the two beats before the next Slam still to play. */
export function windUpTo(notes: readonly Note[], bpm: number, chartTime: number): number {
  const span = 120 / bpm;
  const slam = notes.find((note) => note.flick === 'slam' && !note.judged && !note.skipped);
  if (!slam) return 0;
  const left = slam.time - chartTime;
  return left < span && left > -0.2 ? 1 - Math.max(0, left) / span : 0;
}

// ---------- reading the moves ----------

const LOOK_BACK_MS = 90;
const MIN_PX = 24;
const MIN_SPEED = 0.38;
const REARM_SPEED = 0.18;

/** Spots flicks in one finger's path. A finger can swipe again without lifting once it slows down or turns. */
export class SwipeTracker {
  private log: Array<[ms: number, x: number, y: number]> = [];
  private fired: Move | null = null;

  constructor(ms: number, x: number, y: number) {
    this.log.push([ms, x, y]);
  }

  move(ms: number, x: number, y: number): SwipeDir | null {
    const dir = this.read(ms, x, y);
    return dir === 'down' ? null : dir;
  }

  /** The same, with downward swipes too. */
  read(ms: number, x: number, y: number): Move | null {
    this.log.push([ms, x, y]);
    while (this.log.length > 2 && ms - this.log[0]![0] > LOOK_BACK_MS) this.log.shift();
    const [t0, x0, y0] = this.log[0]!;
    const dx = x - x0;
    const dy = y - y0;
    const far = Math.max(Math.abs(dx), Math.abs(dy));
    const speed = far / Math.max(8, ms - t0);
    if (speed < REARM_SPEED) this.fired = null;
    if (far < MIN_PX || speed < MIN_SPEED) return null;
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    if (dir === this.fired) return null;
    this.fired = dir;
    this.log = [[ms, x, y]];
    return dir;
  }
}

/** Physical keys, so they sit in the same place on every keyboard layout. A key bound to a lane stays a lane key. */
export const SWIPE_KEYS: Readonly<Record<string, SwipeDir>> = { KeyA: 'left', Semicolon: 'right', Space: 'up' };
export type SwipeKeyLabels = Readonly<Record<Flick, string>>;
export const SWIPE_KEY_LABELS: SwipeKeyLabels = { left: 'A', right: ';', up: 'SPACE', slam: 'SPACE' };

const ROLL_MS = 130;
/** Two neighbouring lane keys in quick succession also swipe that way. */
export class KeyRoll {
  private lane = -1;
  private at = -Infinity;

  press(lane: number, ms: number): SwipeDir | null {
    const step = ms - this.at <= ROLL_MS && this.lane >= 0 ? lane - this.lane : 0;
    this.lane = lane;
    this.at = ms;
    return step === 1 ? 'right' : step === -1 ? 'left' : null;
  }
}

const STICK_ON = 0.65;
const STICK_OFF = 0.35;
/** Either stick of any controller, pushed from near its middle. */
export class StickSwipes {
  private out = new Map<string, boolean>();

  poll(pads: Parameters<StickSwipes['read']>[0]): SwipeDir[] {
    return this.read(pads).filter((dir): dir is SwipeDir => dir !== 'down');
  }

  /** The same, with downward pushes too. */
  read(pads: readonly ({ connected: boolean; index?: number; axes?: readonly number[] } | null | undefined)[]): Move[] {
    const dirs: Move[] = [];
    pads.forEach((pad, i) => {
      if (!pad?.connected || !pad.axes) return;
      for (const axis of [0, 2]) {
        const x = pad.axes[axis] ?? 0;
        const y = pad.axes[axis + 1] ?? 0;
        const far = Math.max(Math.abs(x), Math.abs(y));
        const key = `${i}:${axis}`;
        if (far < STICK_OFF) this.out.set(key, false);
        else if (far > STICK_ON && !this.out.get(key)) {
          this.out.set(key, true);
          if (Math.abs(x) > Math.abs(y)) dirs.push(x < 0 ? 'left' : 'right');
          else dirs.push(y < 0 ? 'up' : 'down');
        }
      }
    });
    return dirs;
  }
}
