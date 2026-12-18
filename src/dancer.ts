import type { JudgementName } from './types';
import type { VisualTier } from './visual';

/** Source art is a 512 square. Feet share y=488. Peak's jump is painted into the frames. */
export const DANCER_SRC_SIZE = 512;
export const DANCER_GROUNDED_BASELINE = 488;
/** Peak loop: crouch, launch, rising, apex, descent, sparkle landing. Drawn in the same box. */
export const PEAK_ARC = [488, 482, 472, 462, 474, 484] as const;
export const DANCER_TORSO_X = 256;
export const DANCER_FRAME_COUNT = 6;
export const BREAK_HOLD_MS = 720;
/** Hit spring settles inside this window. */
export const IMPACT_MS = 180;

export type DancerFrame = 1 | 2 | 3 | 4 | 5 | 6;

export const DANCER_SRCS = [
  './dancers/dancer-dismal-1.png',
  './dancers/dancer-dismal-2.png',
  './dancers/dancer-dismal-3.png',
  './dancers/dancer-dismal-4.png',
  './dancers/dancer-dismal-5.png',
  './dancers/dancer-dismal-6.png',
  './dancers/dancer-neutral-1.png',
  './dancers/dancer-neutral-2.png',
  './dancers/dancer-neutral-3.png',
  './dancers/dancer-neutral-4.png',
  './dancers/dancer-neutral-5.png',
  './dancers/dancer-neutral-6.png',
  './dancers/dancer-high-1.png',
  './dancers/dancer-high-2.png',
  './dancers/dancer-high-3.png',
  './dancers/dancer-high-4.png',
  './dancers/dancer-high-5.png',
  './dancers/dancer-high-6.png',
  './dancers/dancer-peak-1.png',
  './dancers/dancer-peak-2.png',
  './dancers/dancer-peak-3.png',
  './dancers/dancer-peak-4.png',
  './dancers/dancer-peak-5.png',
  './dancers/dancer-peak-6.png',
] as const;

const POSE_AT: Record<VisualTier, number> = {
  dismal: 0,
  neutral: 6,
  high: 12,
  peak: 18,
};

/** Frames advanced per beat. Dismal is a quarter note, neutral an eighth, high and peak a triplet. */
const FRAME_RATE: Record<VisualTier, number> = {
  dismal: 1,
  neutral: 2,
  high: 3,
  peak: 3,
};

const POP: Record<Exclude<JudgementName, 'miss'>, number> = {
  perfect: 0.18,
  great: 0.11,
  good: 0.06,
};
const SQUASH: Record<Exclude<JudgementName, 'miss'>, number> = {
  perfect: 0.11,
  great: 0.07,
  good: 0.038,
};
const LEAN: Record<Exclude<JudgementName, 'miss'>, number> = {
  perfect: 0.1,
  great: 0.068,
  good: 0.042,
};
const NUDGE: Record<Exclude<JudgementName, 'miss'>, number> = {
  perfect: 14,
  great: 9,
  good: 5.5,
};
const GLOW: Record<Exclude<JudgementName, 'miss'>, number> = {
  perfect: 1,
  great: 0.62,
  good: 0.36,
};

export interface DancerMotion {
  pop: number;
  squash: number;
  lean: number;
  nudge: number;
  glow: number;
  drop: number;
}

export interface DancerImpulse extends DancerMotion {
  at: number;
}

export interface DancerBox {
  x: number;
  y: number;
  size: number;
}

interface TimedNote {
  time: number;
  lane: number;
  judged: boolean;
  skipped: boolean;
}

/**
 * Dismal steps one frame per beat (a full loop every six beats).
 * Neutral steps on eighth notes (a full loop every three beats).
 * High and peak step on triplets (a full loop every two beats).
 */
export function dancerFrame(pose: VisualTier, beatPos: number): DancerFrame {
  const pos = Number.isFinite(beatPos) ? Math.max(0, beatPos) : 0;
  const steps = Math.floor(pos * FRAME_RATE[pose] + 1e-8);
  const slot = ((steps % DANCER_FRAME_COUNT) + DANCER_FRAME_COUNT) % DANCER_FRAME_COUNT;
  return (slot + 1) as DancerFrame;
}

/** A miss or a live combo break borrows the dismal loop, then the groove tier returns. */
export function dancerPose(tier: VisualTier, now: number, breakUntil: number): VisualTier {
  if (Number.isFinite(breakUntil) && Number.isFinite(now) && now < breakUntil) return 'dismal';
  return tier;
}

export function dancerIndex(pose: VisualTier, frame: DancerFrame): number {
  return POSE_AT[pose] + (frame - 1);
}

export function dancerSrc(pose: VisualTier, frame: DancerFrame): string {
  return DANCER_SRCS[dancerIndex(pose, frame)] ?? DANCER_SRCS[0];
}

/** Peak keeps a soft halo. The hit ring is separate and fades with the impact. */
export function dancerGlow(tier: VisualTier): number {
  return tier === 'peak' ? 0.2 : 0;
}

/** Notes are time-sorted. Counts the chord that contains the latest hit in `lane`. */
export function chordCountForLane(notes: ArrayLike<TimedNote>, lane: number): number {
  let time = Number.NaN;
  for (let i = notes.length - 1; i >= 0; i--) {
    const note = notes[i];
    if (!note || note.skipped || !note.judged || note.lane !== lane) continue;
    time = note.time;
    break;
  }
  if (!Number.isFinite(time)) return 1;
  let count = 0;
  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    if (!note || note.skipped) continue;
    const delta = note.time - time;
    if (delta > 0.021) break;
    if (delta >= -0.021) count += 1;
  }
  return count > 0 ? count : 1;
}

function clampAbs(value: number, limit: number): number {
  if (value > limit) return limit;
  if (value < -limit) return -limit;
  return value;
}

function clampRange(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

/**
 * 1 at the hit, a small negative settle, then 0 at IMPACT_MS.
 * The negative lobe is the spring coming back through center.
 */
export function impactEnvelope(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 1;
  if (elapsedMs >= IMPACT_MS) return 0;
  const t = elapsedMs / 160;
  return Math.exp(-2.1 * t) * Math.cos(t * Math.PI * 0.72);
}

/** Lanes 0–1 lean left. Lanes 2–3 lean right. */
export function laneSign(lane: number): number {
  return lane < 2 ? -1 : 1;
}

/**
 * Adds a hit into `out`. A second hit inside 48ms stacks.
 * A miss clears the pop and plants a downward recoil.
 */
export function writeImpulse(
  out: DancerImpulse,
  judgement: JudgementName,
  lane: number,
  chords: number,
  now: number,
): DancerImpulse {
  const sign = laneSign(lane);
  const stamp = Number.isFinite(now) ? now : 0;
  if (judgement === 'miss') {
    out.pop = 0;
    out.squash = 0;
    out.glow = 0;
    out.drop = 18;
    out.lean = sign * 0.05;
    out.nudge = sign * 8;
    out.at = stamp;
    return out;
  }
  const count = Math.max(1, Math.min(4, Math.floor(Number.isFinite(chords) ? chords : 1)));
  const boost = 1 + (count - 1) * 0.28;
  const stack = stamp - out.at < 48 && out.drop === 0;
  if (!stack) {
    out.pop = 0;
    out.squash = 0;
    out.lean = 0;
    out.nudge = 0;
    out.glow = 0;
    out.drop = 0;
  }
  out.pop = Math.min(0.3, out.pop + POP[judgement] * boost);
  out.squash = Math.min(0.18, out.squash + SQUASH[judgement] * boost);
  out.lean = clampAbs(out.lean + LEAN[judgement] * sign, 0.16);
  out.nudge = clampAbs(out.nudge + NUDGE[judgement] * sign, 22);
  out.glow = Math.min(1, Math.max(out.glow, GLOW[judgement] * Math.min(boost, 1.3)));
  out.at = stamp;
  return out;
}

/** Writes the spring at `now` into `out`. Positive pop stretches up. Positive drop moves down. */
export function sampleMotion(impulse: DancerImpulse, now: number, out: DancerMotion): DancerMotion {
  const elapsed = Number.isFinite(now) ? now - impulse.at : 0;
  const env = impactEnvelope(elapsed);
  const fall = env > 0 ? env : 0;
  out.pop = impulse.pop * env || 0;
  out.squash = impulse.squash * env || 0;
  out.lean = impulse.lean * env || 0;
  out.nudge = impulse.nudge * env || 0;
  out.glow = impulse.glow * fall || 0;
  out.drop = impulse.drop * fall || 0;
  return out;
}

export function motionScaleX(squash: number): number {
  return clampRange(1 - squash, 0.78, 1.28);
}

export function motionScaleY(pop: number): number {
  return clampRange(1 + pop, 0.78, 1.28);
}

/** One box for every frame. Peak's airborne frames are already lifted inside the PNG. */
export function writeDancerBox(stageW: number, stageH: number, out: DancerBox): DancerBox {
  const size = Math.min(Math.max(1, stageW) * 0.7, Math.max(1, stageH) * 0.48);
  out.size = size;
  out.x = (stageW - size) / 2;
  out.y = Math.max(1, stageH) * 0.44 - size * (DANCER_GROUNDED_BASELINE / DANCER_SRC_SIZE);
  return out;
}
