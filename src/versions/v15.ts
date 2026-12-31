import { DRIFA_RESULTS_VICTORY_QUIPS } from '../dancers/drifa-narrative';
import { characterMeta } from '../dancers/characters';
/**
 * Fourbeat v15 — Flagship Vocal OST Anthems, 4-Venue Showcase Tour,
 * Grade-Tiered Results Victory Quips + Peak Vocal Pop, Silent Duo Link-Up Tag,
 * Interim Costume-Aware Duo Safety Rule, 2-Solo-Set LRU Cache, Viewport Backdrop Bake,
 * and Part 5 Animated Arcade Fighting-Game Combo Cut-In helpers.
 *
 * Pure decoupled helpers (zero imports from main.ts to prevent Vite circular-import TDZ).
 */

import type { CharacterId, OutfitId } from '../dancers/characters';
import { fitHolds } from '../rules/holds';
import type { Difficulty, GradeLetter, Note, TrackId, VocalChartDifficulty } from '../rules/types';
import type { ClearStatus } from './v11';
import { DUO_PAIRS, DUO_PAIR_LIST, type DuoPairId } from './v14';

// ============================================================================
// 1. 4 Flagship Vocal OST Anthems & 4-Venue Showcase Tour
// ============================================================================

export const VOCAL_ANTHEM_IDS: readonly TrackId[] = [
  'neon-03',
  'ginger-03',
  'cherry-03',
  'sage-03',
];

export const SHOWCASE_TOUR_TITLE_ID = 'title-encore-headliner';
export const CREW_FINALE_BEAT_ID = 'crew-encore-finale';
export const DUO_BONUS_BEAT_ID = 'duo-neon-ginger-1';

export function isVocalAnthem(id: string): boolean {
  return (VOCAL_ANTHEM_IDS as readonly string[]).includes(id);
}

/** True when all 4 flagship vocal anthems have been cleared in legit runs. */
export function isShowcaseTourComplete(clearedTracks: readonly string[]): boolean {
  const set = new Set(clearedTracks);
  return VOCAL_ANTHEM_IDS.every((id) => set.has(id));
}

export function showcaseTourProgress(clearedTracks: readonly string[]): {
  cleared: number;
  total: number;
  complete: boolean;
  remaining: TrackId[];
} {
  const set = new Set(clearedTracks);
  const remaining = VOCAL_ANTHEM_IDS.filter((id) => !set.has(id));
  return {
    cleared: VOCAL_ANTHEM_IDS.length - remaining.length,
    total: VOCAL_ANTHEM_IDS.length,
    complete: remaining.length === 0,
    remaining,
  };
}

// ============================================================================
// 2. 4-Difficulty Vocal Chart JSON Parser
// ============================================================================

export interface VocalChartNoteRaw {
  beat: number;
  timeSec: number;
  lane: number;
  type?: 'tap' | 'hold';
  durationSec?: number;
}

export interface VocalChartDifficultyRaw {
  difficulty: VocalChartDifficulty;
  noteCount: number;
  holdCount: number;
  nps: number;
  notes: VocalChartNoteRaw[];
}

export interface VocalChartFileRaw {
  trackId: string;
  title: string;
  bpm: number;
  firstBeatOffsetSec: number;
  lanes: number;
  difficulties: Partial<Record<VocalChartDifficulty, VocalChartDifficultyRaw>>;
}

export function mapDifficultyToVocalChart(difficulty: Difficulty): VocalChartDifficulty {
  if (difficulty === 'chill') return 'easy';
  if (difficulty === 'hard' || difficulty === 'expert') return difficulty;
  return 'normal';
}

/**
 * Convert a pre-authored vocal chart JSON into Fourbeat's Note[] format.
 * A hold keeps its length unless another note in its lane, or the reader's own limits, cut it short.
 */
export function parseVocalChartNotes(
  chartFile: VocalChartFileRaw,
  difficulty: Difficulty | VocalChartDifficulty,
): Note[] {
  const key: VocalChartDifficulty =
    difficulty === 'easy' || difficulty === 'normal' || difficulty === 'hard' || difficulty === 'expert'
      ? difficulty
      : mapDifficultyToVocalChart(difficulty);
  const diff = chartFile.difficulties?.[key] ?? chartFile.difficulties?.normal;
  if (!diff || !Array.isArray(diff.notes)) return [];
  const out: Note[] = [];
  for (const raw of diff.notes) {
    if (!raw || !Number.isFinite(raw.timeSec) || !Number.isFinite(raw.lane)) continue;
    const lane = Math.max(0, Math.min(3, Math.floor(raw.lane)));
    out.push({
      time: Math.max(0, raw.timeSec),
      lane,
      judged: false,
      skipped: false,
      ...(raw.type === 'hold' && Number.isFinite(raw.durationSec) ? { hold: raw.durationSec } : {}),
    });
  }
  out.sort((a, b) => a.time - b.time || a.lane - b.lane);
  return fitHolds(out);
}

// ============================================================================
// 3. 12 Grade-Tiered Results Victory Quips + Peak Vocal Pop Policy
// ============================================================================

export type ResultsVictoryTier = 's_fc' | 'clear' | 'retry';

export const RESULTS_VICTORY_QUIPS: Record<CharacterId, Record<ResultsVictoryTier, string>> = {
  neon: {
    s_fc: "Full voltage! You just tore the roof off Prism Arena—that's an Electric Encore!",
    clear: "Awesome run! Keep that rhythm rolling and we'll hit full combo in no time!",
    retry: 'Hey, even arcade champs drop a coin or two—shake it off and run it back!',
  },
  ginger: {
    s_fc: "Whoo-wee, sugar! You kept the whole Rodeo Block Party bouncin' from start to finish!",
    clear: "Nice groove, honey! My boots are warmed up—let's crank the bass even higher next round!",
    retry: "Aw, don't sweat a rough beat—take a breather and come back swingin', y'all!",
  },
  cherry: {
    s_fc: 'Mmm, flawless darling—every camera in Velvet Encore Lounge was locked right on us!',
    clear: 'Cute set, babe—just a tiny bit sharper and the whole VIP row is completely yours.',
    retry: "Ugh, bad lighting—obviously not our fault! Hit retry and let's show 'em how it's done.",
  },
  sage: {
    s_fc: 'Whoa, totally weightless! That felt like floating free over the whole city!',
    clear: 'Super smooth vibe out there—loved catching that flow with you!',
    retry: "No stress at all—breathe out, drop low, and let's surf that groove again!",
  },
  cadence: {
    s_fc: "Clean combination. Every punch landed on the beat. ...Don't cheer. I'm still in my guard.",
    clear: "Solid round. The timing held. Next one, we finish the combination.",
    retry: "That round got away from me. Guard up. We run it back.",
  },
  drifa: DRIFA_RESULTS_VICTORY_QUIPS,
};

export function resultsVictoryTier(grade: GradeLetter | null, clear: ClearStatus): ResultsVictoryTier {
  if (grade === 'S' || clear === 'fc' || clear === 'ap') return 's_fc';
  if (grade === 'A' || grade === 'B' || grade === 'C') return 'clear';
  return 'retry';
}

export function resultsVictoryQuip(
  character: CharacterId,
  grade: GradeLetter | null,
  clear: ClearStatus,
): { tier: ResultsVictoryTier; text: string } {
  const tier = resultsVictoryTier(grade, clear);
  return { tier, text: RESULTS_VICTORY_QUIPS[character][tier] };
}

export interface ResultsPeakVocalPolicyInput {
  legit: boolean;
  grade: GradeLetter | null;
  clear: ClearStatus;
  focusMode: boolean;
  voicesVolume: number;
  muted: boolean;
}

/**
 * Fires {char}-peak-1.mp3 once on Results ONLY on legit S / FC / AP clears,
 * respecting Voices volume, Mute, Focus/Public-Play Mode, and Auto-Play/Practice exclusion.
 */
export function shouldFireResultsPeakVocal(input: ResultsPeakVocalPolicyInput): boolean {
  if (!input.legit || input.focusMode || input.muted) return false;
  if (!Number.isFinite(input.voicesVolume) || input.voicesVolume <= 0.001) return false;
  return resultsVictoryTier(input.grade, input.clear) === 's_fc';
}

// ============================================================================
// 4. Strictly Silent Duo Link-Up Tag (50+ Combo LOAD_IN)
// ============================================================================

export interface DuoLinkUpBanner {
  pairId: DuoPairId;
  headline: string;
  subline: string;
  durationMs: number;
  readonly silent: true;
}

const duoTag = (pairId: DuoPairId): DuoLinkUpBanner => {
  const { name, members } = DUO_PAIRS[pairId];
  return {
    pairId,
    headline: `DUO LINK · ${name.toUpperCase()}`,
    subline: `${characterMeta(members[0]).name.toUpperCase()} × ${characterMeta(members[1]).name.toUpperCase()} · SYNCED!`,
    durationMs: 1100,
    silent: true,
  };
};

export const DUO_LINK_UP_TAGS = Object.fromEntries(DUO_PAIR_LIST.map((id) => [id, duoTag(id)])) as Record<DuoPairId, DuoLinkUpBanner>;

export function duoLinkUpBannerFor(pairId: DuoPairId, focusMode: boolean): DuoLinkUpBanner | null {
  if (focusMode) return null;
  return DUO_LINK_UP_TAGS[pairId] ?? null;
}

// ============================================================================
// 5. Interim Costume-Aware Duo Safety Rule (Spec §2.2)
// ============================================================================

/**
 * A selected duo takes priority over alternate outfits: the pair plays its existing
 * baked duo art even if the lead or the partner wears an alternate outfit.
 * Outfit arguments are kept for callers; only a missing pair keeps the stage solo.
 */
export function canRunBakedDuo(
  pairId: DuoPairId | null,
  _leadOutfit: OutfitId,
  _partnerOutfit: OutfitId,
): boolean {
  return Boolean(pairId);
}

// ============================================================================
// 6. iPhone Safari GPU RAM Hardening: 2-Solo-Set LRU Cache (Spec §3.2)
// ============================================================================

export const MAX_RESIDENT_SOLO_SETS = 2;

export function soloCacheKey(character: CharacterId, outfit: OutfitId): string {
  return `${character}:${outfit}`;
}

export interface EvictableImageLike {
  src: string;
}

/**
 * Bounded LRU cache for solo dancer sprite sets (keyed by "character:outfit", cap = 2).
 * Evicts the least-recently-used set by releasing every image's src = '' before deleting.
 */
export class SoloFrameLruCache<TImg extends EvictableImageLike = HTMLImageElement> {
  private readonly map = new Map<string, TImg[][]>();
  private readonly maxEntries: number;
  evictionCount = 0;

  constructor(maxEntries = MAX_RESIDENT_SOLO_SETS) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  get size(): number {
    return this.map.size;
  }

  keys(): string[] {
    return [...this.map.keys()];
  }

  has(key: string): boolean {
    return this.map.has(key);
  }

  get(key: string): TImg[][] | undefined {
    const existing = this.map.get(key);
    if (!existing) return undefined;
    // Refresh recency (move to end of Map iteration order)
    this.map.delete(key);
    this.map.set(key, existing);
    return existing;
  }

  set(key: string, frames: TImg[][]): string[] {
    if (this.map.has(key)) {
      this.map.delete(key);
    }
    this.map.set(key, frames);
    const evicted: string[] = [];
    while (this.map.size > this.maxEntries) {
      const oldestKey = this.map.keys().next().value as string | undefined;
      if (!oldestKey || oldestKey === key) break;
      const oldFrames = this.map.get(oldestKey);
      if (oldFrames) {
        for (const tier of oldFrames) {
          for (const img of tier) {
            img.src = '';
          }
        }
      }
      this.map.delete(oldestKey);
      this.evictionCount += 1;
      evicted.push(oldestKey);
    }
    return evicted;
  }

  evict(key: string): boolean {
    const oldFrames = this.map.get(key);
    if (!oldFrames) return false;
    for (const tier of oldFrames) {
      for (const img of tier) {
        img.src = '';
      }
    }
    this.map.delete(key);
    this.evictionCount += 1;
    return true;
  }

  clear(): void {
    for (const key of [...this.map.keys()]) {
      this.evict(key);
    }
  }
}

// ============================================================================
// 7. Viewport-Baked Backdrop Sizing Helper (Spec §3.1–3.2 #6)
// ============================================================================

export interface BackdropBakeRect {
  bakeWidth: number;
  bakeHeight: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

/**
 * Compute viewport-baked backdrop dimensions (capped at backing pixels, never 2048x2048
 * when the stage viewport is smaller) and cover-crop draw rect.
 */
export function computeBackdropBakeRect(
  srcWidth: number,
  srcHeight: number,
  viewportCssW: number,
  viewportCssH: number,
  dpr = 1,
): BackdropBakeRect {
  const safeDpr = Math.max(1, Math.min(2, Number.isFinite(dpr) ? dpr : 1));
  const bakeWidth = Math.max(2, Math.min(srcWidth, Math.round(viewportCssW * safeDpr)));
  const bakeHeight = Math.max(2, Math.min(srcHeight, Math.round(viewportCssH * safeDpr)));
  const scale = Math.max(bakeWidth / Math.max(1, srcWidth), bakeHeight / Math.max(1, srcHeight));
  const dw = srcWidth * scale;
  const dh = srcHeight * scale;
  const dx = (bakeWidth - dw) * 0.5;
  const dy = (bakeHeight - dh) * backdropVerticalAnchor(viewportCssW, viewportCssH);
  return { bakeWidth, bakeHeight, dx, dy, dw, dh };
}

// ============================================================================
// 8. Part 5 Arcade Fighting-Game Cut-In Playback Helpers (Spec §5.3–5.7)
// ============================================================================

export const CUTIN_FRAME_COUNT = 4;
export const CUTIN_FRAME_WIDTH = 384;
export const CUTIN_DURATION_MS = 1200;
export const CUTIN_PING_PONG_SEQUENCE = [0, 1, 2, 3, 2, 1] as const;
export const CUTIN_REDUCED_MOTION_FRAME = 1; // Frame 2 (0-indexed: 1) is the hero pose

export type CutinVisualMode = 'strip' | 'portrait-fallback' | 'text-only';

/** Beat-synced frame step interval clamped to [83, 125] ms (8–12 fps) per Spec §5.3. */
export function cutinStepIntervalMs(bpm: number): number {
  const safeBpm = Math.max(60, Math.min(220, Number.isFinite(bpm) ? bpm : 120));
  const halfBeatMs = (60_000 / safeBpm) * 0.5;
  return Math.round(Math.max(83, Math.min(125, halfBeatMs)));
}

/** Return the 0-indexed frame (0..3) at a given step index (ping-pong 0→1→2→3→2→1…). */
export function cutinPingPongFrame(stepIndex: number, reducedMotion: boolean): number {
  if (reducedMotion) return CUTIN_REDUCED_MOTION_FRAME;
  const len = CUTIN_PING_PONG_SEQUENCE.length;
  const idx = ((Math.floor(stepIndex) % len) + len) % len;
  return CUTIN_PING_PONG_SEQUENCE[idx] ?? 1;
}

/** Resolve active cut-in visual mode per Spec §5.6 fallback chain. */
export function resolveCutinVisualMode(
  stripReady: boolean,
  portraitReady: boolean,
  compactUpscroll = false,
): CutinVisualMode {
  if (compactUpscroll) return 'text-only';
  if (stripReady) return 'strip';
  if (portraitReady) return 'portrait-fallback';
  return 'text-only';
}

/** v15.1.1: portrait (w/h < 0.75) anchors the cover crop higher (0.42) so top venue trusses stay in frame. */
export function backdropVerticalAnchor(viewportCssW: number, viewportCssH: number): number {
  return viewportCssH > 0 && viewportCssW / viewportCssH < 0.75 ? 0.42 : 0.46;
}

/** v15.1.1 one-time offscreen backdrop lift. */
export const BACKDROP_BAKE_FILTER = 'brightness(1.18) saturate(1.12)';
export const BACKDROP_BAKE_BRIGHTNESS = 1.18;
export const BACKDROP_BAKE_SATURATION = 1.12;

let filterSupportCache: boolean | null = null;
/** Detect whether the engine actually applies CanvasRenderingContext2D.filter (some WebKit builds ignore it). */
export function canvasFilterSupported(ctx: CanvasRenderingContext2D): boolean {
  if (filterSupportCache !== null) return filterSupportCache;
  try {
    if (typeof ctx.filter !== 'string' || typeof document === 'undefined') return (filterSupportCache = false);
    const probe = document.createElement('canvas');
    probe.width = 2;
    probe.height = 2;
    const p = probe.getContext('2d', { willReadFrequently: true });
    if (!p) return (filterSupportCache = false);
    p.fillStyle = 'rgb(100,100,100)';
    p.fillRect(0, 0, 2, 2);
    p.filter = 'brightness(2)';
    p.fillRect(0, 0, 2, 2);
    p.filter = 'none';
    filterSupportCache = p.getImageData(1, 1, 1, 1).data[0]! > 150;
  } catch {
    filterSupportCache = false;
  }
  return filterSupportCache;
}

/** Pixel fallback for the 1.18x brightness / 1.12x saturation lift (straight RGB, alpha preserved). */
export function liftBackdropPixels(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  try {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const b = BACKDROP_BAKE_BRIGHTNESS;
    const sat = BACKDROP_BAKE_SATURATION;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i]! * b;
      const g = d[i + 1]! * b;
      const bl = d[i + 2]! * b;
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
      d[i] = Math.max(0, Math.min(255, l + (r - l) * sat));
      d[i + 1] = Math.max(0, Math.min(255, l + (g - l) * sat));
      d[i + 2] = Math.max(0, Math.min(255, l + (bl - l) * sat));
    }
    ctx.putImageData(img, 0, 0);
  } catch {
    /* tainted or unavailable canvas: leave the bake unlifted */
  }
}
