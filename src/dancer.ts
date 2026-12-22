import type { JudgementName } from './types';
import type { VisualTier } from './visual';
import { FRAME_TIERS, characterTierFrameSrcs } from './characters';

/** Each sheet cell is a 512 square. Feet share y=488 and the torso sits on x=256. */
export const DANCER_SRC_SIZE = 512;
export const DANCER_GROUNDED_BASELINE = 488;
export const DANCER_TORSO_X = 256;
/** 3072×1024 sheet: 6 columns by 2 rows, 12 cyclic frames. */
export const SHEET_FRAMES = 12;
export const SHEET_COLS = 6;
export const SHEET_CELL = 512;
export const BREAK_HOLD_MS = 720;
/** Hit spring settles inside this window. */
export const IMPACT_MS = 180;
export const WINK_MS = 700;
export const JUMP_MS = 1100;

/** Neon HD v4 ships as 24 individual 512x512 PNG frames (6 per tier). */
export const DANCER_SRCS: readonly string[] = FRAME_TIERS.flatMap((tier) => characterTierFrameSrcs('neon', tier));

const SHEET_AT: Record<VisualTier, number> = {
  dismal: 0,
  neutral: 1,
  high: 2,
  peak: 3,
};

/** Frames of the 12-frame loop advanced per beat. */
const FRAME_RATE: Record<VisualTier, number> = {
  dismal: 2,
  neutral: 4,
  high: 6,
  peak: 6,
};

const BREATH: Record<VisualTier, number> = {
  dismal: 1.5,
  neutral: 2.8,
  high: 3.8,
  peak: 4.6,
};

const SWAY: Record<VisualTier, number> = {
  dismal: 1.2,
  neutral: 2.2,
  high: 3.1,
  peak: 3.8,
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

export type Cheer = 'none' | 'wink' | 'jump';

export interface SheetSample {
  frameA: number;
  frameB: number;
  alphaA: number;
  alphaB: number;
  sxA: number;
  syA: number;
  sxB: number;
  syB: number;
}

/** Continuous frame in [0, 12). Dismal advances 2 per beat, neutral 4, high and peak 6. */
export function dancerPhase(pose: VisualTier, beatPos: number): number {
  const pos = Number.isFinite(beatPos) ? Math.max(0, beatPos) : 0;
  let raw = (pos * FRAME_RATE[pose]) % SHEET_FRAMES;
  if (raw < 0) raw += SHEET_FRAMES;
  if (raw >= SHEET_FRAMES) raw = 0;
  return raw;
}

function fadeStep(t: number): number {
  const x = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return x * x * (3 - 2 * x);
}

/** Writes the two cells and the smoothstep blend for a fractional frame. */
export function writeSheetSample(phase: number, out: SheetSample): SheetSample {
  let frame = Number.isFinite(phase) ? phase % SHEET_FRAMES : 0;
  if (frame < 0) frame += SHEET_FRAMES;
  const frameA = Math.floor(frame) % SHEET_FRAMES;
  const frac = frame - frameA;
  const frameB = (frameA + 1) % SHEET_FRAMES;
  const alphaB = fadeStep(frac);
  out.frameA = frameA;
  out.frameB = frameB;
  out.alphaB = alphaB;
  out.alphaA = 1 - alphaB;
  out.sxA = (frameA % SHEET_COLS) * SHEET_CELL;
  out.syA = Math.floor(frameA / SHEET_COLS) * SHEET_CELL;
  out.sxB = (frameB % SHEET_COLS) * SHEET_CELL;
  out.syB = Math.floor(frameB / SHEET_COLS) * SHEET_CELL;
  return out;
}

/** A miss or a live combo break borrows the dismal loop, then the groove tier returns. */
export function dancerPose(tier: VisualTier, now: number, breakUntil: number): VisualTier {
  if (Number.isFinite(breakUntil) && Number.isFinite(now) && now < breakUntil) return 'dismal';
  return tier;
}

export function sheetIndex(pose: VisualTier): number {
  return SHEET_AT[pose];
}

/** First Neon PNG frame of a pose tier. */
export function sheetSrc(pose: VisualTier): string {
  return characterTierFrameSrcs('neon', pose)[0] as string;
}

/** Backdrop presence. She stays behind the highway, never fully opaque. */
export function dancerPresence(tier: VisualTier): number {
  if (tier === 'dismal') return 0.7;
  if (tier === 'neutral') return 0.76;
  if (tier === 'high') return 0.8;
  return 0.84;
}

/** Gentle vertical breath, one cycle per beat. Positive lifts the sprite. */
export function breathBob(tier: VisualTier, beatPos: number): number {
  const pos = Number.isFinite(beatPos) ? beatPos : 0;
  return Math.sin(pos * Math.PI * 2) * BREATH[tier];
}

/** Gentle side sway, one cycle every two beats. */
export function breathSway(tier: VisualTier, beatPos: number): number {
  const pos = Number.isFinite(beatPos) ? beatPos : 0;
  return Math.sin(pos * Math.PI) * SWAY[tier];
}

export function breathPulse(tier: VisualTier, beatPos: number): number {
  const pos = Number.isFinite(beatPos) ? beatPos : 0;
  const amp = tier === 'dismal' ? 0.006 : tier === 'peak' ? 0.016 : 0.01;
  return 1 + (0.5 + 0.5 * Math.sin(pos * Math.PI * 2)) * amp;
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

/** One box for every frame. The sheet cells already share a baseline, so the box never moves with the frame. */
export function writeDancerBox(stageW: number, stageH: number, out: DancerBox): DancerBox {
  const size = Math.min(Math.max(1, stageW) * 0.7, Math.max(1, stageH) * 0.48);
  out.size = size;
  out.x = (stageW - size) / 2;
  out.y = Math.max(1, stageH) * 0.44 - size * (DANCER_GROUNDED_BASELINE / DANCER_SRC_SIZE);
  return out;
}

/** Perfects climb. Great, good, miss, and a combo break all plant the streak at zero. */
export function nextPerfectStreak(streak: number, judgement: JudgementName, broken: boolean): number {
  if (broken || judgement !== 'perfect') return 0;
  const current = Number.isFinite(streak) ? Math.max(0, Math.floor(streak)) : 0;
  return current + 1;
}

/** Ten perfects wink. Every hundred is the bigger jump instead. */
export function cheerFor(streak: number): Cheer {
  if (!Number.isFinite(streak) || streak <= 0) return 'none';
  const count = Math.floor(streak);
  if (count % 100 === 0) return 'jump';
  if (count % 10 === 0) return 'wink';
  return 'none';
}

function cheerSpan(kind: Cheer): number {
  if (kind === 'jump') return JUMP_MS;
  if (kind === 'wink') return WINK_MS;
  return 0;
}

/** 0 outside the celebration, rising and falling once inside it. */
export function cheerEnvelope(elapsedMs: number, kind: Cheer): number {
  const span = cheerSpan(kind);
  if (span <= 0 || !Number.isFinite(elapsedMs) || elapsedMs <= 0 || elapsedMs >= span) return 0;
  return Math.sin((elapsedMs / span) * Math.PI);
}

/** Parabolic hop in pixels. Zero at the start and the landing. */
export function jumpLift(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0 || elapsedMs >= JUMP_MS) return 0;
  const t = elapsedMs / JUMP_MS;
  return 4 * t * (1 - t) * 26;
}

/** Squash that arrives with the landing of the joyful jump. */
export function jumpSquash(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0 || elapsedMs >= JUMP_MS) return 0;
  const t = elapsedMs / JUMP_MS;
  if (t < 0.72) return 0;
  const u = (t - 0.72) / 0.28;
  return Math.sin(u * Math.PI) * 0.09;
}

/** Edge, center, edge. The center is the bright accent. */
export function hitZoneStops(tier: VisualTier): readonly [string, string, string] {
  if (tier === 'dismal') return ['#243049', '#8ea0c4', '#243049'];
  if (tier === 'neutral') return ['#2ee9ff', '#b07cff', '#2ee9ff'];
  if (tier === 'high') return ['#ff3d8a', '#2ee9ff', '#ff3d8a'];
  return ['#ffe56a', '#ff4fd8', '#2ee9ff'];
}

export function hitZoneAccent(tier: VisualTier): string {
  return hitZoneStops(tier)[1];
}

export function hitPulse(judgement: JudgementName): number {
  if (judgement === 'perfect') return 1;
  if (judgement === 'great') return 0.72;
  if (judgement === 'good') return 0.42;
  return 0.9;
}

/** 0 at no streak, 1 once a hundred perfects are in a row. */
export function streakGlow(streak: number): number {
  if (!Number.isFinite(streak) || streak <= 0) return 0;
  return Math.min(1, streak / 100);
}

// ============================================================================
// Fourbeat v15 — Hybrid 2D Beat-Locked Stage Blocking (Spec §1.2–1.4)
// ============================================================================

export interface BlockingSample {
  /** Horizontal offset in stage CSS px (clamped to safe travel bounds). */
  dx: number;
  /** Vertical depth offset in stage CSS px (+ = forward/down on screen). */
  dy: number;
  /** Perspective scale around the foot point (0.94–1.08 in peak, 0.95–1.05 in high). */
  scale: number;
  /** Contact shadow alpha (0..0.28). */
  shadowAlpha: number;
}

export function emptyBlocking(): BlockingSample {
  return { dx: 0, dy: 0, scale: 1, shadowAlpha: 0 };
}

/**
 * Mode amplitude k per Spec §1.3:
 * - Standard: 1.0
 * - calmBackground: 0.45
 * - focusMode or prefers-reduced-motion: 0 (pinned center)
 */
export function blockingAmplitudeForMode(opts: {
  focusMode: boolean;
  reducedMotion: boolean;
  calmBackground: boolean;
}): number {
  if (opts.focusMode || opts.reducedMotion) return 0;
  if (opts.calmBackground) return 0.45;
  return 1.0;
}

/**
 * Allocation-free Hybrid 2D beat-locked stage blocking curve.
 * Keyed to normalized loop phase p in [0, 1) so steps land on painted footfalls.
 * Pass converge01 in [0, 1] (0 = full solo blocking, 1 = converged at Duo center).
 */
export function sampleBlocking(
  pose: VisualTier,
  phase: number,
  stageW: number,
  dancerSize: number,
  amplitude: number,
  out: BlockingSample,
  converge01 = 0,
): BlockingSample {
  const k = Math.max(0, Math.min(1, amplitude)) * (1 - Math.max(0, Math.min(1, converge01)));
  if (k <= 0.0001 || (pose !== 'high' && pose !== 'peak')) {
    out.dx = 0;
    out.dy = 0;
    out.scale = 1;
    out.shadowAlpha = 0;
    return out;
  }

  const p = ((phase / 12) % 1 + 1) % 1;
  const twoPiP = Math.PI * 2 * p;
  let bx = 0;
  let by = 0;
  let rawScale = 1;

  if (pose === 'high') {
    bx = Math.sin(twoPiP);
    by = 0.5 - 0.5 * Math.cos(twoPiP); // 0..1
    const bySigned = by * 2 - 1; // -1..1
    rawScale = 1 + 0.05 * bySigned; // 0.95..1.05
  } else {
    // peak: full L -> R -> forward -> back stage route
    bx = (Math.sin(twoPiP) + 0.35 * Math.sin(twoPiP * 2)) / 1.35;
    by = 0.5 - 0.5 * Math.cos(twoPiP - Math.PI * 0.5); // offset 1/4 from bx
    rawScale = 0.94 + 0.14 * by; // 0.94..1.08
  }

  const isDesktop = stageW >= 500;
  const axCap = isDesktop ? Math.min(56, dancerSize * 0.2) : Math.min(32, dancerSize * 0.122);
  // Hard clamp keeping widest silhouette (Sage ~0.46*size*1.08) >= 12 px inside stage edge
  const halfSilhouette = dancerSize * 0.46 * 1.08;
  const maxSafeAx = Math.max(0, stageW * 0.5 - halfSilhouette - 12);
  const ax = Math.min(axCap, maxSafeAx);

  const ayUp = isDesktop ? 14 : 12;
  const ayDown = isDesktop ? 18 : 16;
  const bySigned = by * 2 - 1; // -1 (back/up) .. +1 (forward/down)
  const dy = bySigned >= 0 ? bySigned * ayDown * k : bySigned * ayUp * k;
  const dx = clampAbs(bx * ax * k, maxSafeAx);

  // Interpolate scale toward 1 as k decreases (and squeeze range in calm mode)
  const scale = 1 + (rawScale - 1) * k;
  const shadowNorm = Math.max(0, Math.min(1, (scale - 0.9) / 0.18));
  out.dx = dx;
  out.dy = dy;
  out.scale = scale;
  out.shadowAlpha = 0.28 * shadowNorm * k;
  return out;
}
