import type { VisualTier } from './visual';

/** Source art is a 512 square. Grounded feet sit on y=488. Peak frame 1 jumps to y=468. */
export const DANCER_SRC_SIZE = 512;
export const DANCER_GROUNDED_BASELINE = 488;
export const DANCER_PEAK1_BASELINE = 468;
export const DANCER_TORSO_X = 256;
export const BREAK_HOLD_MS = 720;

export const DANCER_SRCS = [
  './dancers/dancer-dismal-1.png',
  './dancers/dancer-dismal-2.png',
  './dancers/dancer-neutral-1.png',
  './dancers/dancer-neutral-2.png',
  './dancers/dancer-high-1.png',
  './dancers/dancer-high-2.png',
  './dancers/dancer-peak-1.png',
  './dancers/dancer-peak-2.png',
] as const;

const POSE_AT: Record<VisualTier, number> = {
  dismal: 0,
  neutral: 2,
  high: 4,
  peak: 6,
};

/** Frame 1 on even beats, frame 2 on odd beats. Held for the whole beat. */
export function dancerStep(beatIndex: number): 1 | 2 {
  const beat = Math.floor(Number.isFinite(beatIndex) ? Math.max(0, beatIndex) : 0);
  return (beat & 1) === 0 ? 1 : 2;
}

/** A live combo break borrows the dismal pair, then the groove tier returns. */
export function dancerPose(tier: VisualTier, now: number, breakUntil: number): VisualTier {
  if (Number.isFinite(breakUntil) && Number.isFinite(now) && now < breakUntil) return 'dismal';
  return tier;
}

export function dancerIndex(pose: VisualTier, step: 1 | 2): number {
  return POSE_AT[pose] + (step === 2 ? 1 : 0);
}

export function dancerSrc(pose: VisualTier, step: 1 | 2): string {
  return DANCER_SRCS[dancerIndex(pose, step)] ?? DANCER_SRCS[0];
}

/**
 * Lift in pixels at this point in the beat (0–1). Downbeat is planted.
 * Dismal barely sways, neutral is a steady arc, high and peak pop faster.
 */
export function dancerBob(tier: VisualTier, cycle: number): number {
  const unit = Number.isFinite(cycle) ? cycle - Math.floor(cycle) : 0;
  const wave = Math.sin(unit * Math.PI);
  if (tier === 'dismal') return wave * 1.6;
  if (tier === 'neutral') return wave * 4.5;
  if (tier === 'high') return wave ** 0.65 * 8;
  return wave ** 0.5 * 12;
}

/** Peak gets a soft second draw. Every other tier stays flat. */
export function dancerGlow(tier: VisualTier): number {
  return tier === 'peak' ? 0.26 : 0;
}

export interface DancerBox {
  x: number;
  y: number;
  size: number;
}

/**
 * One box for every frame. Peak-1's jump is painted inside the PNG
 * (baseline 468 instead of 488), so the destination never shifts on a swap.
 */
export function dancerBox(stageW: number, stageH: number, bob: number): DancerBox {
  const size = Math.min(Math.max(1, stageW) * 0.7, Math.max(1, stageH) * 0.48);
  const baseline = Math.max(1, stageH) * 0.44;
  const lift = Number.isFinite(bob) ? bob : 0;
  return {
    size,
    x: (stageW - size) / 2,
    y: baseline - size * (DANCER_GROUNDED_BASELINE / DANCER_SRC_SIZE) - lift,
  };
}
