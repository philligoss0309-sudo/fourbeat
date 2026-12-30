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
