/** Performance look. 60 is the neutral baseline the songs start on. */

export type VisualTier = 'dismal' | 'neutral' | 'high' | 'peak';

/** Notes stay fully lit at every tier so the highway never becomes the puzzle. */
export const NOTE_READABILITY = 1;

export interface TierLook {
  tier: VisualTier;
  /** Smoothed 0–100 groove the other fields were built from. */
  energy: number;
  /** 0 drains the stage to a cold dim, 1 is full neon. */
  color: number;
  /** How hard the background breathes with the beat. */
  pulse: number;
  /** Rising sparks off hits. */
  trails: number;
  /** Upper-stage fireworks. Quiet until the peak band. */
  fireworks: number;
  /** Extra darkness around the edges. */
  vignette: number;
  /** Lane and receptor brightness. */
  lane: number;
  note: number;
}

function clampGroove(groove: number): number {
  if (!Number.isFinite(groove)) return 0;
  return Math.max(0, Math.min(100, groove));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function visualTier(groove: number): VisualTier {
  const value = clampGroove(groove);
  if (value >= 92) return 'peak';
  if (value >= 72) return 'high';
  if (value >= 40) return 'neutral';
  return 'dismal';
}

export function blankLook(): TierLook {
  return {
    tier: 'neutral',
    energy: 60,
    color: 1,
    pulse: 0.5,
    trails: 0,
    fireworks: 0,
    vignette: 0.2,
    lane: 1,
    note: NOTE_READABILITY,
  };
}

/** Writes the look for a groove into `out` so the frame loop does not allocate. */
export function writeLook(groove: number, out: TierLook): TierLook {
  const energy = clampGroove(groove);
  const unit = energy / 100;
  const color = smoothstep(0.05, 0.6, unit);
  out.tier = visualTier(energy);
  out.energy = energy;
  out.color = color;
  out.pulse = 0.08 + 0.92 * smoothstep(0.2, 0.95, unit);
  out.trails = smoothstep(0.62, 0.9, unit);
  out.fireworks = smoothstep(0.88, 1, unit);
  out.vignette = 0.18 + 0.7 * (1 - smoothstep(0.1, 0.62, unit));
  out.lane = 0.2 + 0.8 * color;
  out.note = NOTE_READABILITY;
  return out;
}

export function lookForGroove(groove: number): TierLook {
  return writeLook(groove, blankLook());
}

/**
 * Ease the shown groove toward the real one. The rate keeps a miss from
 * popping the whole stage, and a climb from flickering on the way to peak.
 */
export function stepEnergy(shown: number, groove: number, dt: number): number {
  const target = clampGroove(groove);
  const current = clampGroove(shown);
  const step = Number.isFinite(dt) ? Math.max(0, Math.min(0.05, dt)) : 0.016;
  const blend = 1 - Math.exp(-step * 2.4);
  return current + (target - current) * blend;
}
