import { type FullCharacterId } from './characters';
/**
 * Fourbeat visual-feedback pass (staged, FOU-28). Pure logic, no DOM.
 *
 * - Milestone FEVER words (silent) at combo 50 / 100 / 150 / 200.
 * - Whole-cabinet jostle: translation only, hard cap 3 px.
 * - Crowd milestone jump envelope.
 * - Comet burst timing, counts and travel.
 * - Lower-side visualizer level shaping.
 *
 * Spec: /workspace/fourbeat-visual-feedback/SPEC.md
 */

export type VfTier = 'dismal' | 'neutral' | 'high' | 'peak';

export const FEVER_MILESTONES = [50, 100, 150, 200] as const;

/** FEVER word asset (Image Studio lettering). Swap this one path to change the look. */
export const FEVER_WORD_ASSET = 'fever/fever-disco-rainbow-gutter.png';
/** Visible pill inside FEVER_WORD_ASSET, in source pixels [x0, y0, x1, y1]. Update if the art changes size. */
export const FEVER_WORD_PILL_BOX = { x0: 49, y0: 363, x1: 571, y1: 461, srcW: 616, srcH: 1600 } as const;
/** Visible content (pill + sparkles) inside FEVER_WORD_ASSET, source pixels. */
export const FEVER_WORD_CONTENT_BOX = { x0: 0, y0: 238, x1: 616, y1: 633 } as const;

export const FEVER_SCALE_IN_MS = 120;
export const FEVER_SCALE_FROM = 0.92;
export const FEVER_HOLD_MS = 1200;
export const FEVER_FADE_MS = 120;

export const JOSTLE_CAP_PX = 3;
export const JOSTLE_BEAT_PX = 1;
export const JOSTLE_MILESTONE_PX = 3;
export const JOSTLE_MILESTONE_DECAY_MS = 220;
export const JOSTLE_HIT_PX = 1;
export const JOSTLE_HIT_MS = 80;
/** Beat window for the hit kick: within this fraction of a beat of the nearest groove beat. */
export const JOSTLE_BEAT_WINDOW = 0.2;

export const CROWD_JUMP_PX = 12;
export const CROWD_JUMP_MS = 280;

export const COMET_BURST_MS = 420;
export const COMET_FADE_MS = 140;
export const COMET_TRAVEL_DESKTOP_PX = 36;
export const COMET_TRAVEL_MOBILE_PX = 16;
export const COMET_COUNT_DESKTOP = 6;
export const COMET_COUNT_MOBILE = 4;

/** Desktop cut-in layout applies above this width (same breakpoint the cut-in uses). */
export const VF_NARROW_MAX_WIDTH = 960;

export interface MotionPrefs {
  calmBackground: boolean;
  focusMode: boolean;
  reducedMotion: boolean;
}

export function motionSuppressed(p: MotionPrefs): boolean {
  return Boolean(p.calmBackground || p.focusMode || p.reducedMotion);
}

export function isFeverMilestone(combo: number): boolean {
  return (FEVER_MILESTONES as readonly number[]).includes(combo);
}

export function feverLayoutMode(viewportWidth: number): 'desktop' | 'mobile' {
  return viewportWidth > VF_NARROW_MAX_WIDTH ? 'desktop' : 'mobile';
}

// ---------------------------------------------------------------- jostle

export const TIER_JOSTLE_SCALE: Record<VfTier, number> = {
  dismal: 0.5,
  neutral: 0.75,
  high: 1,
  peak: 1.15,
};

/** Groove-beat dip: 1 px at the beat, recovering before the next groove beat, scaled by tier. */
export function beatDipPx(groovePhase: number, tier: VfTier): number {
  const ph = Number.isFinite(groovePhase) ? Math.min(1, Math.max(0, groovePhase)) : 0;
  return JOSTLE_BEAT_PX * TIER_JOSTLE_SCALE[tier] * Math.exp(-ph * 6);
}

export function milestoneKickPx(elapsedMs: number): number {
  if (!(elapsedMs >= 0) || elapsedMs >= JOSTLE_MILESTONE_DECAY_MS) return 0;
  const u = 1 - elapsedMs / JOSTLE_MILESTONE_DECAY_MS;
  return JOSTLE_MILESTONE_PX * u * u;
}

export function hitKickPx(elapsedMs: number, strength: number): number {
  if (!(elapsedMs >= 0) || elapsedMs >= JOSTLE_HIT_MS || !(strength > 0)) return 0;
  return JOSTLE_HIT_PX * strength * (1 - elapsedMs / JOSTLE_HIT_MS);
}

/** Kick strength for a hit: Perfect 1, Great 0.5, others 0, and only inside the beat window. */
export function hitKickStrength(judgement: string, beatDistance: number): number {
  if (!(beatDistance <= JOSTLE_BEAT_WINDOW)) return 0;
  if (judgement === 'perfect') return 1;
  if (judgement === 'great') return 0.5;
  return 0;
}

/** Distance (in beats, 0..0.5) from a chart time to the nearest beat. */
export function beatDistance(chartTime: number, bpm: number, firstBeatOffset: number): number {
  const beat = 60 / Math.max(1, bpm);
  const pos = (chartTime - firstBeatOffset) / beat;
  const frac = pos - Math.floor(pos);
  return Math.min(frac, 1 - frac);
}

export interface JostleInput {
  prefs: MotionPrefs;
  playing: boolean;
  groovePhase: number;
  tier: VfTier;
  milestoneElapsedMs: number;
  hitElapsedMs: number;
  hitStrength: number;
}

export interface JostleOffset {
  x: number;
  y: number;
}

export function clampJostle(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(-JOSTLE_CAP_PX, Math.min(JOSTLE_CAP_PX, v));
}

/** Whole-cabinet offset. Downward dip (+) on the beat; kicks push the same way. Always |y| <= 3, x = 0. */
export function cabinetJostle(input: JostleInput): JostleOffset {
  if (!input.playing || motionSuppressed(input.prefs)) return { x: 0, y: 0 };
  const total =
    beatDipPx(input.groovePhase, input.tier) +
    milestoneKickPx(input.milestoneElapsedMs) +
    hitKickPx(input.hitElapsedMs, input.hitStrength);
  return { x: 0, y: clampJostle(total) };
}

// ---------------------------------------------------------------- crowd jump

/** Crowd milestone jump: 12 px up and back over 280 ms (returned as a negative y offset). */
export function crowdJumpPx(elapsedMs: number, prefs: MotionPrefs): number {
  if (motionSuppressed(prefs)) return 0;
  if (!(elapsedMs >= 0) || elapsedMs >= CROWD_JUMP_MS) return 0;
  return -CROWD_JUMP_PX * Math.sin((Math.PI * elapsedMs) / CROWD_JUMP_MS);
}

// ---------------------------------------------------------------- FEVER word envelope

export interface FeverEnvelope {
  visible: boolean;
  alpha: number;
  scale: number;
  still: boolean;
}

export function feverEnvelope(elapsedMs: number, prefs: MotionPrefs): FeverEnvelope {
  const still = Boolean(prefs.calmBackground || prefs.reducedMotion);
  if (prefs.focusMode || !(elapsedMs >= 0) || elapsedMs >= FEVER_HOLD_MS + FEVER_FADE_MS) {
    return { visible: false, alpha: 0, scale: 1, still };
  }
  let alpha = 1;
  if (elapsedMs > FEVER_HOLD_MS) alpha = 1 - (elapsedMs - FEVER_HOLD_MS) / FEVER_FADE_MS;
  let scale = 1;
  if (!still && elapsedMs < FEVER_SCALE_IN_MS) {
    const u = elapsedMs / FEVER_SCALE_IN_MS;
    const eased = 1 - (1 - u) * (1 - u);
    scale = FEVER_SCALE_FROM + (1 - FEVER_SCALE_FROM) * eased;
    alpha *= 0.35 + 0.65 * eased;
  }
  return { visible: true, alpha: Math.max(0, Math.min(1, alpha)), scale, still };
}

// ---------------------------------------------------------------- comets

export function cometCount(mode: 'desktop' | 'mobile'): number {
  return mode === 'desktop' ? COMET_COUNT_DESKTOP : COMET_COUNT_MOBILE;
}

export function cometTravelPx(mode: 'desktop' | 'mobile'): number {
  return mode === 'desktop' ? COMET_TRAVEL_DESKTOP_PX : COMET_TRAVEL_MOBILE_PX;
}

/** Comets are allowed only while FEVER shows, and never under Calm, reduced motion or Focus. */
export function cometsAllowed(prefs: MotionPrefs): boolean {
  return !motionSuppressed(prefs);
}

export interface CometState {
  active: boolean;
  progress: number;
  alpha: number;
}

/** burstElapsedMs is measured from the end of the FEVER scale-in. One burst, no loop. */
export function cometState(burstElapsedMs: number, prefs: MotionPrefs, feverVisible: boolean): CometState {
  if (!cometsAllowed(prefs) || !feverVisible) return { active: false, progress: 0, alpha: 0 };
  if (!(burstElapsedMs >= 0) || burstElapsedMs >= COMET_BURST_MS) return { active: false, progress: 0, alpha: 0 };
  const u = burstElapsedMs / COMET_BURST_MS;
  const eased = 1 - (1 - u) * (1 - u);
  const fadeStart = COMET_BURST_MS - COMET_FADE_MS;
  const alpha = burstElapsedMs <= fadeStart ? 1 : 1 - (burstElapsedMs - fadeStart) / COMET_FADE_MS;
  return { active: true, progress: eased, alpha: Math.max(0, Math.min(1, alpha)) };
}

// ---------------------------------------------------------------- milestone tracker

/** Fires once per milestone per streak, independent of Focus (the renderer decides visibility). */
export class FeverMilestoneTracker {
  private fired = new Set<number>();
  private lastCombo = 0;

  /** Returns the milestone reached on this combo change, or 0. */
  onCombo(combo: number): number {
    const c = Number.isFinite(combo) ? combo : 0;
    if (c < this.lastCombo) this.fired.clear();
    this.lastCombo = c;
    let hit = 0;
    for (const m of FEVER_MILESTONES) if (c >= m && !this.fired.has(m)) hit = m;
    if (hit) for (const m of FEVER_MILESTONES) if (m <= hit) this.fired.add(m);
    return hit;
  }

  onBreak(): void {
    this.fired.clear();
    this.lastCombo = 0;
  }

  reset(): void {
    this.onBreak();
  }
}

// ---------------------------------------------------------------- visualizer

export type VisualizerSource = 'analyser' | 'groove';

export interface VisualizerBands {
  bass: number;
  mid: number;
  high: number;
}

export const VISUALIZER_TIER_SCALE: Record<VfTier, number> = {
  dismal: 0.25,
  neutral: 0.45,
  high: 0.7,
  peak: 0.85,
};

/** Groove-clock fallback: pulse on the groove beat, scaled by tier. No fake frequency detail. */
export function grooveFallbackBands(groovePhase: number, tier: VfTier): VisualizerBands {
  const ph = Number.isFinite(groovePhase) ? Math.min(1, Math.max(0, groovePhase)) : 0;
  const pulse = Math.exp(-ph * 4) * VISUALIZER_TIER_SCALE[tier];
  return { bass: pulse, mid: pulse * 0.8, high: pulse * 0.6 };
}

export function visualizerVisible(viewportWidth: number, screen: string, prefs: MotionPrefs): boolean {
  return feverLayoutMode(viewportWidth) === 'desktop' && screen === 'play' && !prefs.focusMode;
}

export type VisualizerFlavor = 'eq' | 'speakers' | 'rose' | 'mint';

export const VISUALIZER_FLAVOR: Record<FullCharacterId, VisualizerFlavor> = {
  neon: 'eq',
  ginger: 'speakers',
  cherry: 'rose',
  sage: 'mint',
};
