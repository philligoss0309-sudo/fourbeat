/** Hold notes: hit the start as usual, then keep the lane pressed until the end reaches the target. */
import { hashString, mulberry32 } from './prng';
import type { Difficulty, Note } from './types';

/** Points for a hold kept to its end, before the streak and groove multiplier. A Perfect is 1000. */
export const HOLD_BASE = 600;
export const HOLD_GROOVE = 4;
/** Groove lost by letting go early. A miss costs 24. */
export const DROP_GROOVE = 10;
/** A finger may leave the lane this long without losing the hold. */
export const HOLD_SLIP = 0.18;
/** Letting go this close to the end still counts, so nobody has to time the release. */
export const HOLD_TAIL = 0.2;
export const HOLD_MIN = 0.3;
export const HOLD_MAX = 6;
/** Time to lift the finger and press the same lane again. */
export const HOLD_REST = 0.18;

export const noteEnd = (note: Pick<Note, 'time' | 'hold'>): number => note.time + (note.hold ?? 0);

/** Makes every hold playable: it ends before the next note in its lane, and one too short to notice becomes a plain note. */
export function fitHolds(notes: Note[], end = Infinity): Note[] {
  const next = [Infinity, Infinity, Infinity, Infinity];
  for (let i = notes.length - 1; i >= 0; i -= 1) {
    const note = notes[i]!;
    if (note.hold !== undefined) {
      const room = Math.min(HOLD_MAX, next[note.lane]! - HOLD_REST - note.time, end - note.time);
      const hold = Math.min(note.hold, room);
      if (hold >= HOLD_MIN) note.hold = hold;
      else delete note.hold;
    }
    next[note.lane] = note.time;
  }
  return notes;
}

/** Two thumbs, one per side. Notes closer together than this are too fast for one thumb. */
export const THUMB_REST = 0.165;

/**
 * Which way the player is playing: by touch, holds become taps. `last` is what played the last lane, or null
 * before the first one, when a phone or tablet counts as touch unless a controller is connected.
 */
export function playsByTouch(last: 'keys' | 'pad' | 'touch' | null, controller: boolean, touchScreen: boolean): boolean {
  return last ? last === 'touch' : touchScreen && !controller;
}

/** Holds as plain taps, for two thumbs. Same notes at the same times, so it scores like the original. */
export function forThumbs(notes: readonly Note[]): Note[] {
  return notes.map(({ hold, ...note }) => (hold === undefined ? note : { ...note, tail: true }));
}

/** How many notes back a choice looks. More than this never fall within THUMB_REST. */
const LOOK_BACK = 4;

/** No note moves onto a swipe's thumb closer than this, before and after. It covers the thumb times in every `SWIPE_PLANS`. */
const SWIPE_ROOM = { before: 0.28, after: 0.34 };

/** Swipes stay where they are, since their lane sets their direction, and so do notes that would crowd one by moving. */
function pinnedNotes(notes: readonly Note[]): boolean[] {
  const pinned = notes.map((note) => note.flick !== undefined || note.glide !== undefined);
  notes.forEach((swipe, i) => {
    if (swipe.glide?.i === 0) {
      // A glide crosses both sides, so its neighbours stay put too.
      for (let j = i - 1; j >= 0 && swipe.time - notes[j]!.time < SWIPE_ROOM.before; j -= 1) pinned[j] = true;
      for (let j = i + 1; j < notes.length && notes[j]!.time - swipe.glide.to < SWIPE_ROOM.after; j += 1) pinned[j] = true;
    }
    if (!swipe.flick || swipe.flick === 'slam') return; // a slam is already clear on every lane
    for (const step of [-1, 1]) {
      for (let j = i + step; j >= 0 && j < notes.length && Math.abs(notes[j]!.time - swipe.time) < (step < 0 ? SWIPE_ROOM.before : SWIPE_ROOM.after); j += step) {
        if (notes[j]!.lane < 2 !== swipe.lane < 2) pinned[j] = true;
      }
    }
  });
  return pinned;
}

/**
 * Splits fast runs and same-side doubles between the thumbs by moving notes across the board, as few as it can.
 * Times and note counts stay the same. Run it after `forThumbs`, while no note needs holding.
 */
export function shareThumbs(notes: readonly Note[]): Note[] {
  // For every way the last few notes could have been moved, keep the cheapest way to get there.
  const size = 1 << LOOK_BACK;
  const laneOf = (i: number, moved: number): number => (moved ? 3 - notes[i]!.lane : notes[i]!.lane);
  const pinned = pinnedNotes(notes);
  let costs = new Array<number>(size).fill(Infinity);
  costs[0] = 0;
  const from: Uint8Array[] = [];
  for (let i = 0; i < notes.length; i += 1) {
    const next = new Array<number>(size).fill(Infinity);
    const back = new Uint8Array(size);
    for (let state = 0; state < size; state += 1) {
      if (costs[state] === Infinity) continue;
      for (let moved = 0; moved < (pinned[i] ? 1 : 2); moved += 1) {
        const lane = laneOf(i, moved);
        let cost = costs[state]! + moved;
        for (let k = 1; k <= LOOK_BACK && i - k >= 0; k += 1) {
          const gap = notes[i]!.time - notes[i - k]!.time;
          if (gap >= THUMB_REST) break;
          const before = laneOf(i - k, (state >> (k - 1)) & 1);
          if (before < 2 !== lane < 2) continue;
          cost += before === lane && gap < 0.02 ? 1000 : 4 + 40 * (1 - gap / THUMB_REST);
          break;
        }
        const to = ((state << 1) | moved) & (size - 1);
        if (cost < next[to]!) {
          next[to] = cost;
          back[to] = state;
        }
      }
    }
    from.push(back);
    costs = next;
  }
  let state = costs.indexOf(Math.min(...costs));
  const out = notes.map((note) => ({ ...note }));
  for (let i = out.length - 1; i >= 0; i -= 1) {
    out[i]!.lane = laneOf(i, state & 1);
    state = from[i]![state]!;
  }
  return out;
}

/**
 * For charts made on the spot, which can put a double inside a run: where a thumb still has to hit twice in a
 * rush, the double becomes a single note. No beat loses its last note.
 */
export function thinDoubles(notes: readonly Note[]): Note[] {
  const out = [...notes];
  const inDouble = (i: number): boolean =>
    Math.abs((out[i - 1]?.time ?? -9) - out[i]!.time) < 0.02 || Math.abs((out[i + 1]?.time ?? -9) - out[i]!.time) < 0.02;
  for (let i = 1; i < out.length; i += 1) {
    for (let j = i - 1; j >= 0 && out[i]!.time - out[j]!.time < THUMB_REST; j -= 1) {
      if (out[j]!.lane < 2 !== out[i]!.lane < 2) continue;
      const extra = inDouble(i) ? i : inDouble(j) ? j : -1;
      if (extra < 0) break;
      out.splice(extra, 1);
      i = Math.max(0, i - 2);
      break;
    }
  }
  return out;
}

interface HoldPlan { beats: readonly number[]; every: number; busy: number }
/** Lengths to try, longest first; beats from one hold to the next; and how many other notes may fall under one. */
const PLANS: Record<Difficulty, HoldPlan> = {
  chill: { beats: [2, 1.5], every: 14, busy: 0 },
  normal: { beats: [2, 1.5], every: 12, busy: 2 },
  hard: { beats: [2, 1.5, 1], every: 10, busy: 3 },
  expert: { beats: [3, 2, 1.5, 1], every: 8, busy: 6 },
};

/**
 * Turns some notes of a made chart into holds without moving, adding or removing any note.
 * Never two holds at once and never a double under one, so two thumbs can always play it.
 */
export function placeHolds(notes: Note[], bpm: number, difficulty: Difficulty, seed: string): Note[] {
  const plan = PLANS[difficulty];
  const beat = 60 / bpm;
  const rand = mulberry32(hashString(`${seed}|${difficulty}|holds-v1`));
  let free = -Infinity;
  for (let i = 0; i < notes.length; i += 1) {
    const note = notes[i]!;
    if (note.time < free) continue;
    if (Math.abs((notes[i - 1]?.time ?? -9) - note.time) < 0.02 || Math.abs((notes[i + 1]?.time ?? -9) - note.time) < 0.02) continue;
    for (const beats of plan.beats) {
      const hold = beats * beat;
      if (hold < HOLD_MIN) continue;
      const end = note.time + hold;
      let busy = 0;
      let ok = true;
      for (let j = i + 1; j < notes.length && notes[j]!.time < end + HOLD_REST; j += 1) {
        const other = notes[j]!;
        if (other.lane === note.lane) ok = false;
        if (other.time < end + 0.02) {
          busy += 1;
          if (notes[j + 1] && notes[j + 1]!.time - other.time < 0.02) ok = false;
        }
      }
      if (!ok || busy > plan.busy) continue;
      note.hold = hold;
      free = end + beat * plan.every * (0.5 + rand() * 0.6);
      break;
    }
  }
  return notes;
}
