import { excessStrays } from '../rules/grade';
import type { Difficulty, GradeLetter, Note, ScoreState, TrackId } from '../rules/types';
export function clampOffsetMs(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(-200, Math.min(200, value)));
}

export type HitsoundPreset = 'arcade' | 'rim' | 'wood';
export type ScrollDirection = 'downscroll' | 'upscroll';
export type ClearStatus = 'ap' | 'fc' | null;
export type BeatSubdivision = 'quarter' | 'eighth' | 'sixteenth';

export interface HitsoundSpec {
  id: HitsoundPreset;
  label: string;
  durationMs: number;
  hpfHz: number;
  description: string;
}

/**
 * 3 crisp synthesized hitsound presets, all high-pass filtered >250 Hz per STUDIO_BIBLE.md §3.11.
 */
export const HITSOUND_PRESETS: Record<HitsoundPreset, HitsoundSpec> = {
  arcade: {
    id: 'arcade',
    label: 'Arcade Click',
    durationMs: 12,
    hpfHz: 1800,
    description: '12 ms crisp tick (3–6 kHz)',
  },
  rim: {
    id: 'rim',
    label: 'Club Rim/Snap',
    durationMs: 25,
    hpfHz: 620,
    description: '25 ms tight electronic rimshot',
  },
  wood: {
    id: 'wood',
    label: 'Soft Wood',
    durationMs: 28,
    hpfHz: 320,
    description: 'Warm low-fatigue tap',
  },
};

export const HITSOUND_PRESET_LIST: readonly HitsoundPreset[] = ['arcade', 'rim', 'wood'];

export function isHitsoundPreset(value: unknown): value is HitsoundPreset {
  return value === 'arcade' || value === 'rim' || value === 'wood';
}

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 85;
  return Math.round(Math.max(0, Math.min(100, value)));
}

export const MIN_LIFT = 0;
export const MAX_LIFT = 35;

export function clampLift(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(MIN_LIFT, Math.min(MAX_LIFT, value)));
}

/**
 * Plain-English offset label so players never guess +/- ms.
 * chartTime = songTime + offsetMs / 1000:
 *   - negative ms shifts notes later (use when notes feel early / Bluetooth audio delay)
 *   - positive ms shifts notes earlier (use when notes feel late)
 */
export function describeOffsetPlain(ms: number): string {
  const rounded = clampOffsetMs(ms);
  if (rounded === 0) return '0 ms · On beat';
  if (rounded < 0) return `${rounded} ms · Notes feel early (shifted later)`;
  return `+${rounded} ms · Notes feel late (shifted earlier)`;
}

export interface OffsetCalibrationResult {
  offsetMs: number;
  sampleCount: number;
  spreadMs: number;
}

/**
 * Compute calibrated audio offset from signed tap deltas (tapTime - nearestBeatTime, in seconds).
 * Uses trimmed mean (dropping highest & lowest when >= 5 samples) and negates into Fourbeat's
 * chartTime = songTime + offsetMs/1000 convention.
 */
export function computeOffsetCalibration(tapDeltasSec: readonly number[]): OffsetCalibrationResult {
  const finite = tapDeltasSec.filter((d) => Number.isFinite(d)).map((d) => d * 1000);
  if (finite.length === 0) {
    return { offsetMs: 0, sampleCount: 0, spreadMs: 0 };
  }
  const sorted = [...finite].sort((a, b) => a - b);
  const trimmed = sorted.length >= 5 ? sorted.slice(1, -1) : sorted;
  const meanTapDelayMs = trimmed.reduce((sum, v) => sum + v, 0) / trimmed.length;
  const min = trimmed[0] ?? 0;
  const max = trimmed[trimmed.length - 1] ?? 0;
  return {
    offsetMs: clampOffsetMs(-Math.round(meanTapDelayMs)),
    sampleCount: finite.length,
    spreadMs: Math.round(Math.max(0, max - min)),
  };
}

/**
 * Receptor Y position supporting both Downscroll and Upscroll plus Receptor Height (LIFT 0–35%).
 */
export function computeHitY(
  height: number,
  noteH: number,
  scrollDirection: ScrollDirection,
  liftPct: number,
): number {
  const safeH = Math.max(120, height);
  const lift = clampLift(liftPct);
  const travel = safeH * 0.45 * (lift / 100);
  if (scrollDirection === 'upscroll') {
    const base = noteH * 0.55 + 24;
    const maxY = safeH - noteH * 0.8 - 16;
    return Math.min(maxY, Math.max(base, base + travel));
  }
  const base = safeH - noteH * 0.55 - 16;
  const minY = noteH * 0.8 + 16;
  return Math.max(minY, Math.min(base, base - travel));
}

/**
 * Note vertical center for a given dtSec = note.time - chartTime.
 */
export function noteYPosition(
  hitY: number,
  dtSec: number,
  pxPerSec: number,
  scrollDirection: ScrollDirection,
): number {
  return scrollDirection === 'upscroll' ? hitY + dtSec * pxPerSec : hitY - dtSec * pxPerSec;
}

/**
 * Full-column vertical touch lane mapping (Phigros-style):
 * Maps any pointer clientX within the stage/highway rect to lane 0..3.
 */
export function laneForStageX(clientX: number, rectLeft: number, rectWidth: number): number | null {
  if (!Number.isFinite(clientX) || !Number.isFinite(rectLeft) || !Number.isFinite(rectWidth) || rectWidth <= 0) {
    return null;
  }
  const rel = (clientX - rectLeft) / rectWidth;
  if (rel < 0 || rel > 1) return null;
  const idx = Math.floor(rel * 4);
  return Math.max(0, Math.min(3, idx));
}

/** Custom 4K Keybinds */
export const DEFAULT_KEYBINDS: readonly [string, string, string, string] = ['d', 'f', 'j', 'k'];

const RESERVED_KEYS = new Set([
  'escape',
  'tab',
  'meta',
  'control',
  'shift',
  'alt',
  'capslock',
  'enter',
  'backspace',
  'dead',
  'unidentified',
]);

export function isBindableKey(key: string): boolean {
  if (!key || typeof key !== 'string') return false;
  const lower = key.toLowerCase();
  if (RESERVED_KEYS.has(lower)) return false;
  return lower.length === 1 || lower.startsWith('arrow') || lower === 'space';
}

export function normalizeKeyToken(key: string): string {
  const lower = key.toLowerCase();
  if (lower === ' ') return 'space';
  return lower;
}

export function normalizeKeybinds(raw: unknown): [string, string, string, string] {
  const out: [string, string, string, string] = [...DEFAULT_KEYBINDS];
  if (!Array.isArray(raw) || raw.length !== 4) return out;
  const seen = new Set<string>();
  for (let i = 0; i < 4; i++) {
    const val = typeof raw[i] === 'string' ? normalizeKeyToken(raw[i] as string) : '';
    if (!val || !isBindableKey(val) || seen.has(val)) return [...DEFAULT_KEYBINDS];
    seen.add(val);
    out[i] = val;
  }
  return out;
}

/**
 * Rebind a lane key with duplicate-key guard: if nextKey is already assigned to another lane,
 * swaps the two lanes cleanly so all 4 lanes remain unique.
 */
export function rebindLaneKey(
  current: readonly [string, string, string, string],
  lane: number,
  rawKey: string,
): [string, string, string, string] {
  const next: [string, string, string, string] = [current[0], current[1], current[2], current[3]];
  if (lane < 0 || lane > 3) return next;
  const token = normalizeKeyToken(rawKey);
  if (!isBindableKey(token)) return next;
  const existingIdx = next.indexOf(token);
  if (existingIdx === lane) return next;
  if (existingIdx !== -1) {
    next[existingIdx] = next[lane];
  }
  next[lane] = token;
  return next;
}

export function formatKeyLabel(key: string): string {
  const k = normalizeKeyToken(key);
  if (k === 'space') return 'SPC';
  if (k === 'arrowleft') return '←';
  if (k === 'arrowdown') return '↓';
  if (k === 'arrowup') return '↑';
  if (k === 'arrowright') return '→';
  return k.toUpperCase();
}

/** Mirror mod: flips lanes 0<->3, 1<->2 */
export function mirrorLane(lane: number, enabled: boolean): number {
  if (!enabled) return lane;
  return Math.max(0, Math.min(3, 3 - lane));
}

export function applyMirrorToNotes(notes: Note[], enabled: boolean): Note[] {
  if (!enabled) return notes;
  return notes.map((n) => ({
    ...n,
    lane: mirrorLane(n.lane, true),
    ...(n.flick === 'left' ? { flick: 'right' as const } : n.flick === 'right' ? { flick: 'left' as const } : {}),
    ...(n.glide ? { glide: { ...n.glide, dir: n.glide.dir > 0 ? (-1 as const) : (1 as const) } } : {}),
  }));
}

/**
 * Live AP / FC status badge:
 * - 'ap' while 0 misses and 0 great/good (every judged note is Perfect, or before first miss)
 * - 'fc' when 0 misses and at least one great or good
 * - null once any miss occurs, or a hold is let go early
 */
export function liveClearStatus(
  score: Pick<ScoreState, 'perfect' | 'great' | 'good' | 'miss' | 'stray' | 'dropped'>,
): ClearStatus {
  if (score.miss > 0 || (score.dropped ?? 0) > 0 || excessStrays(score) > 0) return null;
  if (score.great > 0 || score.good > 0) return 'fc';
  return 'ap';
}

/**
 * Optional Beat-Snap Note Accenting (§3.10, opt-in default OFF):
 * Classifies note timing relative to BPM + firstBeatOffset into quarter / eighth / sixteenth.
 */
export function classifyBeatSubdivision(
  noteTime: number,
  bpm: number,
  firstBeatOffset = 0,
): BeatSubdivision {
  if (!Number.isFinite(noteTime) || !Number.isFinite(bpm) || bpm <= 0) return 'quarter';
  const beat = 60 / bpm;
  const rel = (noteTime - firstBeatOffset) / beat;
  const frac = ((rel % 1) + 1) % 1;
  if (frac < 0.12 || frac > 0.88) return 'quarter';
  if (Math.abs(frac - 0.5) < 0.12) return 'eighth';
  return 'sixteenth';
}

/**
 * Exact 8-bar Song-Select Chorus Preview windows from STUDIO_BIBLE.md §3.11 (0.35 s fade in/out).
 */
export interface ChorusPreviewWindow {
  startSec: number;
  endSec: number;
  fadeSec: number;
}

export const CHORUS_PREVIEWS: Record<TrackId, ChorusPreviewWindow> = {
  'neon-01': { startSec: 26.507, endSec: 38.816, fadeSec: 0.35 },
  'neon-02': { startSec: 26.68, endSec: 38.388, fadeSec: 0.35 },
  'neon-03': { startSec: 41.199, endSec: 53.83, fadeSec: 0.35 },
  'ginger-01': { startSec: 16.383, endSec: 34.496, fadeSec: 0.35 },
  'ginger-02': { startSec: 15.147, endSec: 30.148, fadeSec: 0.35 },
  'ginger-03': { startSec: 18.303, endSec: 36.08, fadeSec: 0.35 },
  'cherry-01': { startSec: 14.229, endSec: 29.967, fadeSec: 0.35 },
  'cherry-02': { startSec: 33.587, endSec: 50.14, fadeSec: 0.35 },
  'cherry-03': { startSec: 19.734, endSec: 35.218, fadeSec: 0.35 },
  'sage-01': { startSec: 23.463, endSec: 35.03, fadeSec: 0.35 },
  'sage-02': { startSec: 58.378, endSec: 72.923, fadeSec: 0.35 },
  'sage-03': { startSec: 19.362, endSec: 31.069, fadeSec: 0.35 },
  'cadence-01': { startSec: 34.459, endSec: 45.677, fadeSec: 0.35 },
  'cadence-02': { startSec: 54.071, endSec: 64.857, fadeSec: 0.35 },
  'cadence-03': { startSec: 56.132, endSec: 67.295, fadeSec: 0.35 },
  'drifa-01': { startSec: 25.411, endSec: 37.411, fadeSec: 0.35 },
  'drifa-02': { startSec: 44.296, endSec: 56.296, fadeSec: 0.35 },
  'drifa-03': { startSec: 45.582, endSec: 57.582, fadeSec: 0.35 },
};

/** Local Personal Best (PB) & Grade Badges */
export const PB_STORAGE_KEY = 'fourbeat-pb-v1';

export interface PersonalBest {
  score: number;
  accuracy: number;
  grade: GradeLetter;
  clear: ClearStatus;
  updatedAt: number;
  /** Which edition of the built-in charts it was set on. Absent on the player's own songs and on older bests. */
  chart?: number;
}

export function pbKey(trackId: TrackId, difficulty: Difficulty): string {
  return `${trackId}:${difficulty}`;
}

export function loadPersonalBests(storage: Pick<Storage, 'getItem'> | null = safeStorage()): Record<string, PersonalBest> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(PB_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, PersonalBest> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (!val || typeof val !== 'object') continue;
      const v = val as Record<string, unknown>;
      if (typeof v.score !== 'number' || typeof v.accuracy !== 'number' || typeof v.grade !== 'string') continue;
      const clear: ClearStatus = v.clear === 'ap' || v.clear === 'fc' ? v.clear : null;
      out[key] = {
        score: Math.max(0, Math.round(v.score)),
        accuracy: Math.max(0, Math.min(100, v.accuracy)),
        grade: v.grade as GradeLetter,
        clear,
        updatedAt: typeof v.updatedAt === 'number' ? v.updatedAt : 0,
        ...(typeof v.chart === 'number' ? { chart: v.chart } : {}),
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function savePersonalBests(
  store: Record<string, PersonalBest>,
  storage: Pick<Storage, 'setItem'> | null = safeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(PB_STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* private mode */
  }
}

export function recordPersonalBest(
  store: Record<string, PersonalBest>,
  trackId: TrackId,
  difficulty: Difficulty,
  candidate: Omit<PersonalBest, 'updatedAt'>,
  now = Date.now(),
): { next: Record<string, PersonalBest>; improved: boolean } {
  const key = pbKey(trackId, difficulty);
  const prev = store[key];
  const clearRank = (c: ClearStatus): number => (c === 'ap' ? 2 : c === 'fc' ? 1 : 0);
  // A chart with other notes has another top score, so across editions accuracy decides.
  const isBetter =
    !prev ||
    (candidate.chart !== prev.chart
      ? Math.round(candidate.accuracy * 10) >= Math.round(prev.accuracy * 10)
      : candidate.score > prev.score ||
        (candidate.score === prev.score &&
          (candidate.accuracy > prev.accuracy || clearRank(candidate.clear) > clearRank(prev.clear))));
  if (!isBetter) return { next: store, improved: false };
  const next = {
    ...store,
    [key]: {
      score: Math.max(0, Math.round(candidate.score)),
      accuracy: Math.round(candidate.accuracy * 10) / 10,
      grade: candidate.grade,
      clear: candidate.clear,
      updatedAt: now,
      ...(candidate.chart === undefined ? {} : { chart: candidate.chart }),
    },
  };
  return { next, improved: true };
}

/** YouTube Per-Video { bpm, offsetMs } Persistence */
export const YT_META_STORAGE_KEY = 'fourbeat-yt-meta-v1';

export interface YtVideoMeta {
  bpm: number;
  offsetMs: number;
  title?: string;
  updatedAt: number;
}

export function loadYtVideoMeta(storage: Pick<Storage, 'getItem'> | null = safeStorage()): Record<string, YtVideoMeta> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(YT_META_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, YtVideoMeta> = {};
    for (const [id, val] of Object.entries(parsed)) {
      if (!val || typeof val !== 'object') continue;
      const v = val as Record<string, unknown>;
      if (typeof v.bpm !== 'number' || typeof v.offsetMs !== 'number') continue;
      out[id] = {
        bpm: Math.round(Math.max(60, Math.min(200, v.bpm))),
        offsetMs: clampOffsetMs(v.offsetMs),
        title: typeof v.title === 'string' ? v.title : undefined,
        updatedAt: typeof v.updatedAt === 'number' ? v.updatedAt : 0,
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function upsertYtVideoMeta(
  store: Record<string, YtVideoMeta>,
  videoId: string,
  meta: { bpm: number; offsetMs: number; title?: string },
  now = Date.now(),
): Record<string, YtVideoMeta> {
  const id = videoId.trim();
  if (!id) return store;
  const next = {
    ...store,
    [id]: {
      bpm: Math.round(Math.max(60, Math.min(200, meta.bpm))),
      offsetMs: clampOffsetMs(meta.offsetMs),
      title: meta.title?.trim() || store[id]?.title,
      updatedAt: now,
    },
  };
  return next;
}

export function saveYtVideoMeta(
  store: Record<string, YtVideoMeta>,
  storage: Pick<Storage, 'setItem'> | null = safeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(YT_META_STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* private mode */
  }
}

/** YouTube Saved Playlists / Favorites */
export const YT_PLAYLISTS_STORAGE_KEY = 'fourbeat-yt-playlists-v1';

export interface SavedPlaylist {
  id: string;
  label: string;
  url: string;
  addedAt: number;
}

export function loadSavedPlaylists(storage: Pick<Storage, 'getItem'> | null = safeStorage()): SavedPlaylist[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(YT_PLAYLISTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedPlaylist =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.label === 'string' &&
          typeof item.url === 'string',
      )
      .slice(0, 24);
  } catch {
    return [];
  }
}

export function saveSavedPlaylists(
  list: readonly SavedPlaylist[],
  storage: Pick<Storage, 'setItem'> | null = safeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(YT_PLAYLISTS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* private mode */
  }
}

export function addSavedPlaylist(
  list: readonly SavedPlaylist[],
  label: string,
  url: string,
  now = Date.now(),
): SavedPlaylist[] {
  const cleanUrl = url.trim();
  if (!cleanUrl) return [...list];
  const cleanLabel = label.trim() || 'Saved YouTube Link';
  const filtered = list.filter((item) => item.url !== cleanUrl);
  const entry: SavedPlaylist = {
    id: `yt-${now}-${Math.abs(hashStr(cleanUrl))}`,
    label: cleanLabel.slice(0, 48),
    url: cleanUrl,
    addedAt: now,
  };
  return [entry, ...filtered].slice(0, 24);
}

export function removeSavedPlaylist(list: readonly SavedPlaylist[], id: string): SavedPlaylist[] {
  return list.filter((item) => item.id !== id);
}

/**
 * YouTube dead-video auto-skip loop guard:
 * Prevents infinite skipping when an entire playlist is embed-blocked or dead.
 */
export class YtSkipGuard {
  private failedKeys = new Set<string>();
  private consecutiveSkips = 0;

  constructor(private readonly maxConsecutive = 8) {}

  reset(): void {
    this.failedKeys.clear();
    this.consecutiveSkips = 0;
  }

  markPlayable(): void {
    this.consecutiveSkips = 0;
  }

  /**
   * Records a failed queue item and returns whether it is safe to auto-skip to the next track.
   */
  shouldAutoSkip(videoId: string, playlistIndex: number, isPlaylist: boolean): boolean {
    if (!isPlaylist) return false;
    const key = videoId ? `id:${videoId}` : `idx:${playlistIndex}`;
    if (this.failedKeys.has(key)) return false;
    if (this.consecutiveSkips >= this.maxConsecutive) return false;
    this.failedKeys.add(key);
    this.consecutiveSkips += 1;
    return true;
  }

  get skippedCount(): number {
    return this.consecutiveSkips;
  }
}

export function shortYouTubeErrorReason(code: number | 'script' | 'timeout' | 'empty'): string {
  if (code === 101 || code === 150) return 'embed blocked';
  if (code === 100 || code === 2) return 'unavailable';
  if (code === 5) return 'player error';
  if (code === 'timeout') return 'timed out';
  return 'unplayable';
}

function hashStr(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}
