import { hasFullKit, type FullCharacterId } from './characters';
import type { CharacterId } from './characters';
import type { VisualTier } from './visual';

// ============================================================================
// 1. Matched-Entity Duo Choreography FSM (Neon + Ginger Flagship, 768x512)
// ============================================================================

export type DuoPairId =
  | 'neon-ginger'
  | 'cherry-sage'
  | 'neon-cherry'
  | 'ginger-sage'
  | 'neon-sage'
  | 'ginger-cherry'
  | 'cadence-neon'
  | 'cadence-ginger'
  | 'cadence-cherry'
  | 'cadence-sage'
  | 'drifa-neon'
  | 'drifa-ginger'
  | 'drifa-cherry'
  | 'drifa-sage'
  | 'drifa-cadence';

export type DuoFsmState = 'SOLO' | 'ARMED' | 'LOAD_IN' | 'COMBINED_LOOP' | 'LOAD_OUT';

export interface DuoPairSpec {
  id: DuoPairId;
  members: readonly [CharacterId, CharacterId];
  /** Approved pairing name. */
  name: string;
  /** 'live' = shipped art; 'final' = finished production frames (no badge); 'draft' = draft frames. */
  art: 'live' | 'final' | 'draft';
  width: number;
  height: number;
  baselineY: number;
  /** Highest opaque row across the 16 frames. Set only where the art is tall enough to need a headroom clamp. */
  artTopY?: number;
  version: number;
  inFrames: number;
  loopFrames: number;
  outFrames: number;
}

export const DUO_PAIRS: Record<DuoPairId, DuoPairSpec> = {
  'neon-ginger': { id: 'neon-ginger', members: ['neon', 'ginger'], name: 'Prism × Rodeo', art: 'live', width: 768, height: 512, baselineY: 488, version: 3, inFrames: 4, loopFrames: 8, outFrames: 4 },
  'cherry-sage': { id: 'cherry-sage', members: ['cherry', 'sage'], name: 'Velvet × Moonlit', art: 'final', width: 768, height: 512, baselineY: 486, version: 1, inFrames: 4, loopFrames: 8, outFrames: 4 },
  'neon-cherry': { id: 'neon-cherry', members: ['neon', 'cherry'], name: 'Spotlight Rivalry', art: 'final', width: 768, height: 512, baselineY: 486, version: 1, inFrames: 4, loopFrames: 8, outFrames: 4 },
  'ginger-sage': { id: 'ginger-sage', members: ['ginger', 'sage'], name: 'Bounce-Off', art: 'final', width: 768, height: 512, baselineY: 486, version: 1, inFrames: 4, loopFrames: 8, outFrames: 4 },
  'neon-sage': { id: 'neon-sage', members: ['neon', 'sage'], name: 'Arcade Drift', art: 'final', width: 768, height: 512, baselineY: 486, version: 1, inFrames: 4, loopFrames: 8, outFrames: 4 },
  'ginger-cherry': { id: 'ginger-cherry', members: ['ginger', 'cherry'], name: 'Block Party Tease', art: 'final', width: 768, height: 512, baselineY: 486, version: 1, inFrames: 4, loopFrames: 8, outFrames: 4 },
  'cadence-neon': { id: 'cadence-neon', members: ['cadence', 'neon'], name: 'Prism Spar', art: 'final', width: 768, height: 512, baselineY: 486, version: 1, inFrames: 4, loopFrames: 8, outFrames: 4 },
  'cadence-ginger': { id: 'cadence-ginger', members: ['cadence', 'ginger'], name: 'Rodeo Warm-Up', art: 'final', width: 768, height: 512, baselineY: 486, version: 1, inFrames: 4, loopFrames: 8, outFrames: 4 },
  'cadence-cherry': { id: 'cadence-cherry', members: ['cadence', 'cherry'], name: 'Velvet Guard', art: 'final', width: 768, height: 512, baselineY: 486, version: 1, inFrames: 4, loopFrames: 8, outFrames: 4 },
  'cadence-sage': { id: 'cadence-sage', members: ['cadence', 'sage'], name: 'Moonlit Count', art: 'final', width: 768, height: 512, baselineY: 486, version: 1, inFrames: 4, loopFrames: 8, outFrames: 4 },
  'drifa-neon': { id: 'drifa-neon', members: ['drifa', 'neon'], name: 'Prism Frost', art: 'final', width: 768, height: 512, baselineY: 466, artTopY: 5, version: 1, inFrames: 4, loopFrames: 8, outFrames: 4 },
  'drifa-ginger': { id: 'drifa-ginger', members: ['drifa', 'ginger'], name: 'Rodeo Frost', art: 'final', width: 768, height: 512, baselineY: 466, artTopY: 5, version: 1, inFrames: 4, loopFrames: 8, outFrames: 4 },
  'drifa-cherry': { id: 'drifa-cherry', members: ['drifa', 'cherry'], name: 'Velvet Frost', art: 'final', width: 768, height: 512, baselineY: 466, artTopY: 5, version: 1, inFrames: 4, loopFrames: 8, outFrames: 4 },
  'drifa-sage': { id: 'drifa-sage', members: ['drifa', 'sage'], name: 'Moonlit Frost', art: 'final', width: 768, height: 512, baselineY: 466, artTopY: 5, version: 1, inFrames: 4, loopFrames: 8, outFrames: 4 },
  'drifa-cadence': { id: 'drifa-cadence', members: ['drifa', 'cadence'], name: 'Bell Frost', art: 'final', width: 768, height: 512, baselineY: 466, artTopY: 5, version: 1, inFrames: 4, loopFrames: 8, outFrames: 4 },
};

/** Clear space kept between a tall duo's hair and the top edge of the playfield, in CSS px. */
export const DUO_HEAD_MARGIN = 28;
/** Tall duos draw slightly smaller so the beat hop still has room above the head. */
export const DUO_TALL_SCALE = 0.94;

/**
 * Size and foot line for the duo sheet. Pairs without artTopY are placed as before. Tall pairs keep a
 * steady size and have their foot line pushed down whenever hop, stretch or lean would lift the head
 * past the top edge. Both dancers move together, so neither is cropped.
 */
export function placeDuoArt(
  spec: DuoPairSpec,
  boxSize: number,
  stageW: number,
  footY: number,
  scaleY: number,
  lean: number,
): { width: number; height: number; footY: number } {
  const aspect = spec.width / spec.height;
  const fit = Math.min(boxSize, (stageW * 0.94) / aspect);
  if (spec.artTopY === undefined) return { width: fit * aspect, height: fit, footY };
  const height = fit * DUO_TALL_SCALE;
  const width = height * aspect;
  const rise = (height * (spec.baselineY - spec.artTopY) * scaleY) / spec.height + (Math.abs(Math.sin(lean)) * width) / 2;
  return { width, height, footY: Math.max(footY, DUO_HEAD_MARGIN + rise) };
}

export const DUO_PAIR_LIST = Object.keys(DUO_PAIRS) as DuoPairId[];

export const DUO_TRANSITION_IN_MS = 210;
/** v14.1 playtest tuning: Auto Mode Duo needs a sustained combo of at least 50. */
export const DUO_AUTO_MIN_COMBO = 50;
export const DUO_TRANSITION_OUT_MS = 180;
/** v15.1.5: Hard-clamp Duo COMBINED_LOOP pose cadence to <= 3.2 poses/sec. */
export const DUO_MAX_POSES_PER_SEC = 3.2;
/** v15.1.6: lower clamp so Duo COMBINED_LOOP matches solo's 1.2-3.2 poses/sec window. */
export const DUO_MIN_POSES_PER_SEC = 1.2;

/** The dancer's featured pairing, used until the player picks one. */
export function duoPairForCharacter(id: CharacterId): DuoPairId | null {
  if (id === 'neon' || id === 'ginger') return 'neon-ginger';
  if (id === 'drifa') return 'drifa-neon';
  if (id === 'cherry' || id === 'sage') return 'cherry-sage';
  return null;
}

/** True when the character is one of the two members of the pairing. */
export function duoIncludesCharacter(pair: DuoPairId, id: CharacterId): boolean {
  return DUO_PAIRS[pair].members.includes(id);
}

/** The pairings a character may pick: only duos that include that character. */
export function duosForCharacter(id: CharacterId): DuoPairId[] {
  return DUO_PAIR_LIST.filter((pair) => duoIncludesCharacter(pair, id));
}

/** A saved pick stays only while the equipped character is in that duo; otherwise it is cleared. */
export function duoPickForCharacter(lead: CharacterId, picked: DuoPairId | null): DuoPairId | null {
  return picked && duoIncludesCharacter(picked, lead) ? picked : null;
}

/** The pairing that plays: the player's pick (only if the equipped character is in it), else the dancer's featured pair. */
export function activeDuoPair(lead: CharacterId, picked: DuoPairId | null): DuoPairId {
  return duoPickForCharacter(lead, picked) ?? duoPairForCharacter(lead) ?? 'cadence-neon';
}

export function duoPartnerFor(pair: DuoPairId | null, lead: CharacterId): CharacterId | null {
  if (!pair) return null;
  const [a, b] = DUO_PAIRS[pair].members;
  return a === lead ? b : b === lead ? a : null;
}

export function duoPartnerForCharacter(id: CharacterId): CharacterId | null {
  return duoPartnerFor(duoPairForCharacter(id), id);
}

const DUO_PICK_KEY = 'fourbeat.duoPair.v1';

export function loadDuoPick(storage: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): DuoPairId | null {
  try {
    const raw = storage?.getItem(DUO_PICK_KEY) ?? '';
    return (DUO_PAIR_LIST as string[]).includes(raw) ? (raw as DuoPairId) : null;
  } catch {
    return null;
  }
}

export function clearDuoPick(storage: Pick<Storage, 'removeItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): void {
  try {
    storage?.removeItem(DUO_PICK_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function saveDuoPick(pair: DuoPairId, storage: Pick<Storage, 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage): void {
  try {
    storage?.setItem(DUO_PICK_KEY, pair);
  } catch {
    /* storage unavailable */
  }
}

export interface DuoFrameUrls {
  in: string[];
  loop: string[];
  out: string[];
  all: string[];
}

export function duoPairFrameSrcs(pairId: DuoPairId): DuoFrameUrls {
  const spec = DUO_PAIRS[pairId];
  const base = `./dancers/duo/${pairId}/${pairId}`;
  const v = `?v=${spec.version}`;
  const inUrls = Array.from({ length: spec.inFrames }, (_, i) => `${base}-in-${i + 1}.png${v}`);
  const loopUrls = Array.from({ length: spec.loopFrames }, (_, i) => `${base}-loop-${i + 1}.png${v}`);
  const outUrls = Array.from({ length: spec.outFrames }, (_, i) => `${base}-out-${i + 1}.png${v}`);
  return {
    in: inUrls,
    loop: loopUrls,
    out: outUrls,
    all: [...inUrls, ...loopUrls, ...outUrls],
  };
}

export interface DuoCadence {
  halfTime: boolean;
  beatsPerCycle: number;
  inBeats: number;
  outBeats: number;
  quantizeBeats: number;
}

/**
 * BPM-adaptive cadence with +/-4 BPM hysteresis around 150 BPM so fast tracks
 * (>=150 BPM) animate in silky half-time instead of flickering.
 */
export function computeDuoCadence(bpm: number, prevHalfTime = false): DuoCadence {
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
  if (safeBpm >= 195) {
    return { halfTime: true, beatsPerCycle: 8, inBeats: 2, outBeats: 2, quantizeBeats: 4 };
  }
  const halfTime = prevHalfTime ? safeBpm >= 146 : safeBpm >= 150;
  if (halfTime) {
    return { halfTime: true, beatsPerCycle: 4, inBeats: 2, outBeats: 2, quantizeBeats: 4 };
  }
  return { halfTime: false, beatsPerCycle: 2, inBeats: 1, outBeats: 1, quantizeBeats: 2 };
}

/** Effective Duo COMBINED_LOOP beats-per-cycle ensuring 1.2-3.2 poses/sec across all BPMs. */
export function duoEffectiveBeatsPerCycle(bpm: number, cadence: DuoCadence): number {
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
  const beatsPerSec = safeBpm / 60;
  const minBeatsForCap = (8 * beatsPerSec) / DUO_MAX_POSES_PER_SEC;
  const maxBeatsForFloor = (8 * beatsPerSec) / DUO_MIN_POSES_PER_SEC;
  return Math.min(maxBeatsForFloor, Math.max(cadence.beatsPerCycle, minBeatsForCap));
}

/** Effective Duo COMBINED_LOOP pose cadence in poses/sec (guaranteed 1.2-3.2). */
export function duoLoopPosesPerSec(bpm: number, cadence?: DuoCadence): number {
  const safeBpm = Number.isFinite(bpm) && bpm > 0 ? bpm : 120;
  const c = cadence ?? computeDuoCadence(safeBpm, false);
  const effBeats = duoEffectiveBeatsPerCycle(safeBpm, c);
  return (8 / effBeats) * (safeBpm / 60);
}

export function nextQuantizedBeat(beatPos: number, quantizeBeats: number): number {
  const q = Math.max(1, quantizeBeats);
  const b = Math.max(0, beatPos);
  const next = Math.ceil(b / q) * q;
  return next <= b + 0.001 ? next + q : next;
}

export interface DuoUpdateInput {
  beatPos: number;
  bpm: number;
  now: number;
  tier: VisualTier;
  comboBroken: boolean;
  focusMode: boolean;
  duoShowcase: boolean;
  assetsReady: boolean;
  syncTriggered?: boolean;
  /** Current run combo streak (v14.1: Auto Duo requires a sustained combo >= 50). */
  combo?: number;
  /** True only on the frame the streak reaches DUO_AUTO_MIN_COMBO. */
  milestoneLinkUp?: boolean;
}

export interface DuoSample {
  state: DuoFsmState;
  phase: 'in' | 'loop' | 'out' | null;
  frameIdxA: number;
  frameIdxB: number;
  frameAlphaA: number;
  frameAlphaB: number;
  /** Equal-power opacity weight for the combined duo sheet (0..1). */
  duoMix: number;
  /** Equal-power opacity weight for the solo dancer sheet (0..1). */
  soloMix: number;
  /** 0..1 progress of Z2 convergence ribbons during LOAD_IN / LOAD_OUT. */
  ribbonProgress: number;
  /** 0..1 progress of Z2 harmonic phase-ring pulse. */
  ringProgress: number;
  /** 0..1 alpha for subtle directional smear during the middle of crossfade. */
  smearAlpha: number;
  /** 0..1 localized Cool Slate tint while waiting for next beat to exit. */
  exitTintAlpha: number;
  /** Partner rim-light crossfade mix (0..1) for Z0 backdrop hook. */
  partnerRimMix: number;
  halfTime: boolean;
  /** 0..1 smoothstep re-centering progress during ARMED (1 during Duo, 0 in SOLO). */
  armedProgress: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(t: number): number {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

export class DuoController {
  private state: DuoFsmState = 'SOLO';
  private halfTime = false;
  private targetBeat = 0;
  private armStartBeat = 0;
  private stateStartBeat = 0;
  private transitionStartMs = 0;
  private exitRequested = false;
  private exitTargetBeat = 0;
  private lastBeatPos = 0;
  private lastNow = 0;
  private lastBpm = 120;
  private lastCadence: DuoCadence = computeDuoCadence(120, false);

  get currentState(): DuoFsmState {
    return this.state;
  }

  get isHalfTime(): boolean {
    return this.halfTime;
  }

  reset(): void {
    this.state = 'SOLO';
    this.targetBeat = 0;
    this.armStartBeat = 0;
    this.stateStartBeat = 0;
    this.transitionStartMs = 0;
    this.exitRequested = false;
    this.exitTargetBeat = 0;
    this.lastBeatPos = 0;
  }

  update(input: DuoUpdateInput): DuoSample {
    const beatPos = Math.max(0, Number.isFinite(input.beatPos) ? input.beatPos : 0);
    const now = Number.isFinite(input.now) ? input.now : 0;
    this.lastBeatPos = beatPos;
    this.lastNow = now;
    this.lastBpm = Number.isFinite(input.bpm) && input.bpm > 0 ? input.bpm : 120;

    const cadence = computeDuoCadence(input.bpm, this.halfTime);
    this.halfTime = cadence.halfTime;
    this.lastCadence = cadence;

    const combo = typeof input.combo === 'number' && Number.isFinite(input.combo) ? input.combo : 0;
    const comboSustained = combo >= DUO_AUTO_MIN_COMBO;
    const grooveReady = input.tier === 'high' || input.tier === 'peak' || Boolean(input.syncTriggered);
    // v14.1: Auto Mode arms only with a sustained 50+ combo at High/Peak groove.
    const autoWant = comboSustained && !input.comboBroken && grooveReady;
    const wantDuo = !input.focusMode && input.assetsReady && (input.duoShowcase || autoWant);

    // Combo-50 milestone: Auto links up at once so the pair is on stage for the flourish.
    if (input.milestoneLinkUp && autoWant && wantDuo && !input.duoShowcase && (this.state === 'SOLO' || this.state === 'ARMED')) {
      this.state = 'ARMED';
      this.armStartBeat = beatPos;
      this.targetBeat = beatPos;
    }

    const shouldExit =
      input.focusMode ||
      !input.assetsReady ||
      (!input.duoShowcase && (!comboSustained || input.comboBroken || !grooveReady));

    if (this.state === 'SOLO') {
      this.exitRequested = false;
      if (wantDuo) {
        this.state = 'ARMED';
        this.armStartBeat = beatPos;
        this.targetBeat = input.duoShowcase
          ? nextQuantizedBeat(beatPos, 1)
          : nextQuantizedBeat(beatPos, cadence.quantizeBeats);
      }
    } else if (this.state === 'ARMED') {
      if (shouldExit) {
        this.state = 'SOLO';
      } else if (beatPos >= this.targetBeat) {
        this.state = 'LOAD_IN';
        this.stateStartBeat = this.targetBeat;
        this.transitionStartMs = now;
        this.exitRequested = false;
      }
    } else if (this.state === 'LOAD_IN') {
      if (shouldExit) this.exitRequested = true;
      const inElapsed = beatPos - this.stateStartBeat;
      if (inElapsed >= cadence.inBeats) {
        if (this.exitRequested) {
          this.state = 'LOAD_OUT';
          this.stateStartBeat = this.stateStartBeat + cadence.inBeats;
          this.transitionStartMs = now;
          this.exitRequested = false;
        } else {
          this.state = 'COMBINED_LOOP';
          this.stateStartBeat = this.stateStartBeat + cadence.inBeats;
        }
      }
    } else if (this.state === 'COMBINED_LOOP') {
      if (shouldExit && !this.exitRequested) {
        this.exitRequested = true;
        this.exitTargetBeat = Math.max(beatPos, Math.ceil(beatPos));
      } else if (!shouldExit && this.exitRequested) {
        this.exitRequested = false;
      }
      if (this.exitRequested && beatPos >= this.exitTargetBeat) {
        this.state = 'LOAD_OUT';
        this.stateStartBeat = this.exitTargetBeat;
        this.transitionStartMs = now;
        this.exitRequested = false;
      }
    } else if (this.state === 'LOAD_OUT') {
      const outElapsed = beatPos - this.stateStartBeat;
      if (outElapsed >= cadence.outBeats) {
        this.state = 'SOLO';
        this.exitRequested = false;
      }
    }

    return this.sample();
  }

  sample(): DuoSample {
    const beatPos = this.lastBeatPos;
    const now = this.lastNow;
    const cadence = this.lastCadence;

    if (this.state === 'SOLO' || this.state === 'ARMED') {
      const armedSpan = Math.max(0.1, this.targetBeat - this.armStartBeat);
      const armedProgress =
        this.state === 'ARMED' ? smoothstep((beatPos - this.armStartBeat) / armedSpan) : 0;
      return {
        state: this.state,
        phase: null,
        frameIdxA: 0,
        frameIdxB: 0,
        frameAlphaA: 1,
        frameAlphaB: 0,
        duoMix: 0,
        soloMix: 1,
        ribbonProgress: this.state === 'ARMED' ? 0.12 : 0,
        ringProgress: 0,
        smearAlpha: 0,
        exitTintAlpha: 0,
        partnerRimMix: 0,
        halfTime: this.halfTime,
        armedProgress,
      };
    }

    if (this.state === 'LOAD_IN') {
      const beatFrac = clamp01((beatPos - this.stateStartBeat) / Math.max(0.1, cadence.inBeats));
      const fPos = beatFrac * 3.999;
      const idxA = Math.min(3, Math.floor(fPos));
      const idxB = Math.min(3, idxA + 1);
      const frac = smoothstep(fPos - idxA);
      const msU = clamp01((now - this.transitionStartMs) / DUO_TRANSITION_IN_MS);
      // Equal-power crossfade so combined opacity never dips or doubles
      const duoMix = Math.sin(msU * Math.PI * 0.5);
      const soloMix = Math.cos(msU * Math.PI * 0.5);
      const smearU = clamp01(1 - Math.abs(msU - 0.5) / 0.35);
      return {
        state: 'LOAD_IN',
        phase: 'in',
        frameIdxA: idxA,
        frameIdxB: idxB,
        frameAlphaA: 1 - frac,
        frameAlphaB: frac,
        duoMix,
        soloMix,
        ribbonProgress: clamp01(beatFrac / 0.55),
        ringProgress: clamp01((beatFrac - 0.35) / 0.5),
        smearAlpha: smearU * 0.18,
        exitTintAlpha: this.exitRequested ? 0.14 : 0,
        partnerRimMix: duoMix,
        halfTime: this.halfTime,
        armedProgress: 1,
      };
    }

    if (this.state === 'COMBINED_LOOP') {
      const safeBpm = this.lastBpm;
      const loopElapsed = Math.max(0, beatPos - this.stateStartBeat);
      const effBeatsPerCycle = duoEffectiveBeatsPerCycle(safeBpm, cadence);
      const cyclePos = (loopElapsed % effBeatsPerCycle) / effBeatsPerCycle;
      const fPos = cyclePos * 8;
      const idxA = Math.floor(fPos) % 8;
      const idxB = (idxA + 1) % 8;
      // v15.1.5: Crisp cel-cut hold (>= 80% solid, <= 30ms micro-blend) at <= 3.2 poses/sec
      const rawFrac = fPos - Math.floor(fPos);
      const frameDurationMs = (1000 / Math.max(0.5, duoLoopPosesPerSec(safeBpm, cadence)));
      const blendMs = Math.min(30, frameDurationMs * 0.2);
      const holdCutoff = Math.max(0.8, 1 - blendMs / frameDurationMs);
      const alphaB = rawFrac < holdCutoff ? 0 : smoothstep((rawFrac - holdCutoff) / Math.max(0.001, 1 - holdCutoff));
      return {
        state: 'COMBINED_LOOP',
        phase: 'loop',
        frameIdxA: idxA,
        frameIdxB: idxB,
        frameAlphaA: 1 - alphaB,
        frameAlphaB: alphaB,
        duoMix: 1,
        soloMix: 0,
        ribbonProgress: 0,
        ringProgress: 0,
        smearAlpha: 0,
        exitTintAlpha: this.exitRequested ? 0.14 : 0,
        partnerRimMix: 1,
        halfTime: this.halfTime,
        armedProgress: 1,
      };
    }

    // LOAD_OUT
    const beatFrac = clamp01((beatPos - this.stateStartBeat) / Math.max(0.1, cadence.outBeats));
    const fPos = beatFrac * 3.999;
    const idxA = Math.min(3, Math.floor(fPos));
    const idxB = Math.min(3, idxA + 1);
    const frac = smoothstep(fPos - idxA);
    const msU = clamp01((now - this.transitionStartMs) / DUO_TRANSITION_OUT_MS);
    const duoMix = Math.cos(msU * Math.PI * 0.5);
    const soloMix = Math.sin(msU * Math.PI * 0.5);
    return {
      state: 'LOAD_OUT',
      phase: 'out',
      frameIdxA: idxA,
      frameIdxB: idxB,
      frameAlphaA: 1 - frac,
      frameAlphaB: frac,
      duoMix,
      soloMix,
      ribbonProgress: 1 - beatFrac,
      ringProgress: 1 - beatFrac,
      smearAlpha: 0,
      exitTintAlpha: 0,
      partnerRimMix: duoMix,
      halfTime: this.halfTime,
      armedProgress: 1,
    };
  }
}

// ============================================================================
// 2. Unlockable Board & Highway Theme Skins (§2.1–2.2)
// ============================================================================

export type BoardSkinId = 'arcade-default' | 'beat-synced' | 'neon-mode' | 'retro-pixel';

export interface BoardThemeTokens {
  id: BoardSkinId;
  cosmeticId: string;
  laneGlassHex: string;
  laneGlassAlphaScale: number;
  laneCornerRadius: number;
  laneBorderWidth: number;
  /** TRUE strictly for 16-Bit Pixel Cabinet (imageSmoothingEnabled = false ONLY in Z4-Z7). */
  pixelCrispBoard: boolean;
  railPulseAlphaMax: number;
  floorEqAlphaMax: number;
  receptorBloomScale: number;
  noteBloomLayers: number;
  sparkShape: 'shard' | 'pixel-square';
  backdropCenterDarken: number;
}

export const BOARD_THEMES: Record<BoardSkinId, BoardThemeTokens> = {
  'arcade-default': {
    id: 'arcade-default',
    cosmeticId: 'skin-default',
    laneGlassHex: '#06050e',
    laneGlassAlphaScale: 1.0,
    laneCornerRadius: 16,
    laneBorderWidth: 1.25,
    pixelCrispBoard: false,
    railPulseAlphaMax: 0,
    floorEqAlphaMax: 0,
    receptorBloomScale: 1.0,
    noteBloomLayers: 2,
    sparkShape: 'shard',
    backdropCenterDarken: 0.35,
  },
  'beat-synced': {
    id: 'beat-synced',
    cosmeticId: 'skin-beat-synced',
    laneGlassHex: '#070611',
    laneGlassAlphaScale: 1.0,
    laneCornerRadius: 16,
    laneBorderWidth: 1.5,
    pixelCrispBoard: false,
    railPulseAlphaMax: 0.24,
    floorEqAlphaMax: 0.16,
    receptorBloomScale: 1.2,
    noteBloomLayers: 2,
    sparkShape: 'shard',
    backdropCenterDarken: 0.35,
  },
  'neon-mode': {
    id: 'neon-mode',
    cosmeticId: 'skin-neon-mode',
    laneGlassHex: '#05040b',
    laneGlassAlphaScale: 1.15,
    laneCornerRadius: 12,
    laneBorderWidth: 1.6,
    pixelCrispBoard: false,
    railPulseAlphaMax: 0.18,
    floorEqAlphaMax: 0,
    receptorBloomScale: 1.35,
    noteBloomLayers: 3,
    sparkShape: 'shard',
    backdropCenterDarken: 0.42,
  },
  'retro-pixel': {
    id: 'retro-pixel',
    cosmeticId: 'skin-retro-pixel',
    laneGlassHex: '#080612',
    laneGlassAlphaScale: 1.05,
    laneCornerRadius: 0,
    laneBorderWidth: 2,
    pixelCrispBoard: true,
    railPulseAlphaMax: 0,
    floorEqAlphaMax: 0,
    receptorBloomScale: 0.9,
    noteBloomLayers: 0,
    sparkShape: 'pixel-square',
    backdropCenterDarken: 0.35,
  },
};

export function boardSkinIdFromCosmeticId(cosmeticId: string): BoardSkinId {
  if (cosmeticId === 'skin-beat-synced') return 'beat-synced';
  if (cosmeticId === 'skin-neon-mode') return 'neon-mode';
  if (cosmeticId === 'skin-retro-pixel') return 'retro-pixel';
  return 'arcade-default';
}

export function boardThemeForSkin(skinId: BoardSkinId): BoardThemeTokens {
  return BOARD_THEMES[skinId] ?? BOARD_THEMES['arcade-default'];
}

// ============================================================================
// 3. Sync-Triggered Celebratory Ghost Dance (§1.4 / §2.3)
// ============================================================================

export const SYNC_BEATS_REQUIRED = 8;
export const SYNC_MIN_GROOVE = 72;

export interface SyncGhostInput {
  active: boolean;
  focusMode: boolean;
  beatIndex: number;
  playerGroove: number;
  ghostGroove: number;
  playerScore: number;
  ghostScore: number;
}

export interface SyncGhostState {
  consecutiveBeats: number;
  syncMeter: number;
  celebrating: boolean;
  desyncFlash: number;
  inSync: boolean;
}

export class SyncGhostTracker {
  private lastBeat = -1;
  private consecutiveBeats = 0;
  private celebrating = false;
  private hadMiss = false;
  private desyncFlash = 0;
  private inSync = false;

  reset(): void {
    this.lastBeat = -1;
    this.consecutiveBeats = 0;
    this.celebrating = false;
    this.hadMiss = false;
    this.desyncFlash = 0;
    this.inSync = false;
  }

  recordMiss(): void {
    this.hadMiss = true;
    if (this.consecutiveBeats > 0 || this.celebrating) {
      this.desyncFlash = 1;
    }
    this.consecutiveBeats = 0;
    this.celebrating = false;
    this.inSync = false;
  }

  stepDecay(dtSec: number): void {
    if (this.desyncFlash > 0) {
      this.desyncFlash = Math.max(0, this.desyncFlash - Math.max(0, dtSec) * 2.2);
    }
  }

  update(input: SyncGhostInput): SyncGhostState {
    if (!input.active || input.focusMode) {
      this.reset();
      return this.snapshot();
    }

    if (input.beatIndex === this.lastBeat) {
      return this.snapshot();
    }
    this.lastBeat = input.beatIndex;

    const grooveOk = input.playerGroove >= SYNC_MIN_GROOVE && input.ghostGroove >= SYNC_MIN_GROOVE;
    const minPace = input.ghostScore > 0 ? input.ghostScore * 0.92 : 0;
    const hardDropPace = input.ghostScore > 0 ? input.ghostScore * 0.88 : 0;
    const paceOk = input.playerScore >= minPace;
    const severeLag = input.ghostScore > 0 && input.playerScore < hardDropPace;

    if (!this.hadMiss && grooveOk && paceOk) {
      this.inSync = true;
      this.consecutiveBeats += 1;
      if (this.consecutiveBeats >= SYNC_BEATS_REQUIRED) {
        this.celebrating = true;
      }
    } else {
      if ((this.consecutiveBeats > 0 || this.celebrating) && (this.hadMiss || severeLag || !grooveOk)) {
        this.desyncFlash = 1;
      }
      this.inSync = false;
      this.consecutiveBeats = 0;
      this.celebrating = false;
    }

    this.hadMiss = false;
    return this.snapshot();
  }

  snapshot(): SyncGhostState {
    return {
      consecutiveBeats: this.consecutiveBeats,
      syncMeter: clamp01(this.consecutiveBeats / SYNC_BEATS_REQUIRED),
      celebrating: this.celebrating,
      desyncFlash: this.desyncFlash,
      inSync: this.inSync,
    };
  }
}

// ============================================================================
// 4. Per-Character UI Identity & Z0 Backdrop Layer Hook
// ============================================================================

export interface CharacterStageIdentity {
  id: CharacterId;
  venueWorkingTitle: string;
  deepAnchor: string;
  depthWash: string;
  rimAccent: string;
  specularHex: string;
  secondaryGlint: string;
  badgeShape: 'chamfer' | 'capsule' | 'gem' | 'crescent';
  frameCutPx: number;
  comboFont: string;
  grooveGradient: string;
  backdropSrc: string;
}

export const CHARACTER_STAGE_IDENTITY: Record<FullCharacterId, CharacterStageIdentity> = {
  neon: {
    id: 'neon',
    venueWorkingTitle: 'Prism Arena',
    deepAnchor: '#07060f',
    depthWash: '#120a24',
    rimAccent: '#6d3fd1',
    specularHex: '#b07cff',
    secondaryGlint: '#2ee9ff',
    badgeShape: 'chamfer',
    frameCutPx: 10,
    comboFont: "'Orbitron', 'Oxanium', sans-serif",
    grooveGradient: 'linear-gradient(90deg, #6d3fd1, #b07cff 55%, #2ee9ff)',
    backdropSrc: './backdrops/stage-neon.webp?v=1',
  },
  ginger: {
    id: 'ginger',
    venueWorkingTitle: 'Rodeo Block Party',
    deepAnchor: '#0b0605',
    depthWash: '#1a0d08',
    rimAccent: '#b3541a',
    specularHex: '#ff8a2b',
    secondaryGlint: '#2a7bff',
    badgeShape: 'capsule',
    frameCutPx: 14,
    comboFont: "'Barlow Condensed', 'Oxanium', sans-serif",
    grooveGradient: 'linear-gradient(90deg, #2a7bff, #ff8a2b 60%, #e3c98d)',
    backdropSrc: './backdrops/stage-ginger.webp?v=1',
  },
  cherry: {
    id: 'cherry',
    venueWorkingTitle: 'Velvet Encore Lounge',
    deepAnchor: '#08040a',
    depthWash: '#1a0710',
    rimAccent: '#8c1f3c',
    specularHex: '#e63252',
    secondaryGlint: '#f7e8d8',
    badgeShape: 'gem',
    frameCutPx: 12,
    comboFont: "'Playfair Display', Georgia, serif",
    grooveGradient: 'linear-gradient(90deg, #6b1830, #e63252 60%, #f7e8d8)',
    backdropSrc: './backdrops/stage-cherry.webp?v=1',
  },
  sage: {
    id: 'sage',
    venueWorkingTitle: 'Moonlit Rooftop Cypher',
    deepAnchor: '#05080a',
    depthWash: '#07130f',
    rimAccent: '#2f7d64',
    specularHex: '#6ee7b7',
    secondaryGlint: '#ff5fa8',
    badgeShape: 'crescent',
    frameCutPx: 16,
    comboFont: "'Fredoka', 'Outfit', sans-serif",
    grooveGradient: 'linear-gradient(90deg, #9ca3af, #6ee7b7 60%, #ff5fa8)',
    backdropSrc: './backdrops/stage-sage.webp?v=1',
  },
};

/**
 * Phase 1 ships the Z0 backdrop hook with procedural character depth wash +
 * peripheral rims and ZERO network fetches to ./stages/stage-*.webp until
 * Phase 2 lands @Image Studio's 4 2048x2048 WebP masters (zero 404 console errors).
 */
export const STAGE_BACKDROP_ASSETS_SHIPPED = true;

/** Cadence has backdrop art but no named venue or badge identity of her own yet. */
const PREVIEW_STAGE_IDENTITY: CharacterStageIdentity = {
  ...CHARACTER_STAGE_IDENTITY.neon,
  id: 'cadence',
  venueWorkingTitle: 'Final Bell Gym',
  depthWash: '#141018',
  rimAccent: '#ff2d7e',
  specularHex: '#ffffff',
  secondaryGlint: '#c8102e',
  grooveGradient: 'linear-gradient(90deg, #c8102e, #ff2d7e 60%, #f4f4f6)',
  backdropSrc: './backdrops/stage-cadence.webp?v=1',
};

/** Drífa: Snowdrift Hall backdrop, side props and venue figure. */
const DRIFA_STAGE_IDENTITY: CharacterStageIdentity = {
  id: 'drifa',
  venueWorkingTitle: 'Snowdrift Hall',
  deepAnchor: '#05070b',
  depthWash: '#0b121c',
  rimAccent: '#5f7fa6',
  specularHex: '#f4fbff',
  secondaryGlint: '#a8e6ff',
  badgeShape: 'chamfer',
  frameCutPx: 8,
  comboFont: "'Grenze', 'Oxanium', serif",
  grooveGradient: 'linear-gradient(90deg, #5f7fa6, #a8e6ff 60%, #f4fbff)',
  backdropSrc: './backdrops/stage-drifa.webp?v=1',
};

export function characterStageIdentity(id: CharacterId): CharacterStageIdentity {
  if (id === 'drifa') return DRIFA_STAGE_IDENTITY;
  if (!hasFullKit(id)) return PREVIEW_STAGE_IDENTITY;
  return CHARACTER_STAGE_IDENTITY[id] ?? CHARACTER_STAGE_IDENTITY.neon;
}

export function shouldFetchStageBackdrop(shipped = STAGE_BACKDROP_ASSETS_SHIPPED): boolean {
  return shipped;
}

export interface StageBackdropVisibility {
  drawBackdrop: boolean;
  alpha: number;
  centerDarken: number;
  animateMotion: boolean;
}

/**
 * Pure Z0 stage backdrop visibility resolver per character-stage-ui-spec.md §1.5:
 * - focusMode: completely hidden (maximum visual restraint)
 * - calmBackground: dimmed to 0.55 alpha, static (no ambient motion), 0.45 center darken
 * - prefers-reduced-motion: full 1.0 alpha, static (no ambient motion)
 * - normal: full 1.0 alpha, ambient motion allowed
 */
export function computeStageBackdropVisibility(opts: {
  focusMode: boolean;
  calmBackground: boolean;
  reducedMotion: boolean;
  backdropReady: boolean;
  skinCenterDarken?: number;
}): StageBackdropVisibility {
  if (opts.focusMode) {
    return { drawBackdrop: false, alpha: 0, centerDarken: 0, animateMotion: false };
  }
  const baseDarken = typeof opts.skinCenterDarken === 'number' ? opts.skinCenterDarken : 0.35;
  if (!opts.backdropReady) {
    return {
      drawBackdrop: false,
      alpha: 0,
      centerDarken: baseDarken,
      animateMotion: !opts.calmBackground && !opts.reducedMotion,
    };
  }
  if (opts.calmBackground) {
    return { drawBackdrop: true, alpha: 0.55, centerDarken: BACKDROP_ACTIVE_CENTER_DARKEN, animateMotion: false };
  }
  // v15.1.1: light center shade (0.08) whenever a real backdrop is drawn so venues stay vivid.
  if (opts.reducedMotion) {
    return { drawBackdrop: true, alpha: 1, centerDarken: BACKDROP_ACTIVE_CENTER_DARKEN, animateMotion: false };
  }
  return { drawBackdrop: true, alpha: 1, centerDarken: BACKDROP_ACTIVE_CENTER_DARKEN, animateMotion: true };
}

/** v15.1.1 Backdrop Visibility Fix: center-weighted shade when a real stage backdrop is drawn. */
export const BACKDROP_ACTIVE_CENTER_DARKEN = 0.08;
