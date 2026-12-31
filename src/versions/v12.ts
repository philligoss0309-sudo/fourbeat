import { drifaAltOutfitUnlocked } from '../dancers/drifa';
import type { FullCharacterId } from '../dancers/characters';
import { ALT_OUTFITS, CHARACTER_LIST, type CharacterId, type OutfitId } from '../dancers/characters';
import { isShowcaseTourComplete } from './v15';
import { DIFFICULTIES, type Difficulty, type GradeLetter, type JudgementName, type Note, type TrackId } from '../rules/types';

// ============================================================================
// 1. Practice Mode: A-B Section Looping & Pitch-Preserved 0.5x-1.5x Rate Mod
// ============================================================================

export const PRACTICE_RATES = [0.5, 0.75, 0.9, 1.0, 1.1, 1.25, 1.5] as const;
export type PracticeRate = (typeof PRACTICE_RATES)[number];

export const YOUTUBE_SUPPORTED_RATES = [0.5, 0.75, 1, 1.25, 1.5] as const;

export interface AbLoop {
  a: number | null;
  b: number | null;
}

export const EMPTY_AB_LOOP: AbLoop = { a: null, b: null };

export function clampPracticeRate(value: unknown): PracticeRate {
  const num = Number(value);
  if (!Number.isFinite(num)) return 1.0;
  let best: PracticeRate = 1.0;
  let bestDist = Infinity;
  for (const step of PRACTICE_RATES) {
    const d = Math.abs(num - step);
    if (d < bestDist) {
      bestDist = d;
      best = step;
    }
  }
  return best;
}

export function nearestYoutubeRate(rate: PracticeRate): number {
  let best: number = 1;
  let bestDist = Infinity;
  for (const step of YOUTUBE_SUPPORTED_RATES) {
    const d = Math.abs(rate - step);
    if (d < bestDist) {
      bestDist = d;
      best = step;
    }
  }
  return best;
}

export function isAbLoopActive(loop: AbLoop): boolean {
  return loop.a !== null && loop.b !== null && Number.isFinite(loop.a) && Number.isFinite(loop.b) && loop.b > loop.a + 0.5;
}

export function setLoopPointA(loop: AbLoop, timeSec: number): AbLoop {
  const a = Math.max(0, Math.round(timeSec * 100) / 100);
  if (loop.b !== null && loop.b <= a + 0.5) {
    return { a, b: null };
  }
  return { a, b: loop.b };
}

export function setLoopPointB(loop: AbLoop, timeSec: number, duration: number): AbLoop {
  const maxDur = Math.max(1, Number.isFinite(duration) ? duration : 120);
  const a = loop.a !== null ? Math.max(0, loop.a) : 0;
  const clamped = Math.max(a + 0.5, Math.min(maxDur, Math.round(timeSec * 100) / 100));
  if (clamped <= a + 0.5) return { a, b: Math.min(maxDur, a + 1.0) };
  return { a, b: clamped };
}

export function shouldTriggerAbLoop(loop: AbLoop, chartTime: number): boolean {
  return isAbLoopActive(loop) && chartTime >= (loop.b as number);
}

export function isPracticeActive(rate: PracticeRate, loop: AbLoop): boolean {
  return rate !== 1.0 || isAbLoopActive(loop);
}

export function canSaveLegitProgress(opts: { rate: PracticeRate; loop: AbLoop; autoPlay: boolean; noFail?: boolean; roomy?: boolean }): boolean {
  if (opts.autoPlay || opts.noFail || opts.roomy) return false;
  if (isPracticeActive(opts.rate, opts.loop)) return false;
  return true;
}

export function formatPracticeBadge(rate: PracticeRate, loop: AbLoop): string {
  const parts: string[] = [];
  if (rate !== 1.0) parts.push(`${rate.toFixed(rate % 0.25 === 0 && rate % 0.5 !== 0 ? 2 : 1)}×`);
  if (isAbLoopActive(loop)) parts.push('A–B');
  return parts.length > 0 ? `PRACTICE ${parts.join(' · ')}` : 'PRACTICE';
}

// ============================================================================
// 2. Timing & Replay Depth: Hit-Accuracy Heatmap, Ghost Replay & YT Chart Seed
// ============================================================================

export interface HitSample {
  /** Song timestamp in seconds. */
  time: number;
  /** Signed timing error in ms: negative = early, positive = late. */
  deltaMs: number;
  judgement: JudgementName;
  lane: number;
}

export interface TimingStats {
  count: number;
  hitCount: number;
  meanMs: number;
  stdDevMs: number;
  earlyCount: number;
  perfectCount: number;
  lateCount: number;
  missCount: number;
  earlyPct: number;
  perfectPct: number;
  latePct: number;
}

export function computeTimingStats(samples: readonly HitSample[]): TimingStats {
  let hitCount = 0;
  let earlyCount = 0;
  let perfectCount = 0;
  let lateCount = 0;
  let missCount = 0;
  let sum = 0;
  const deltas: number[] = [];

  for (const s of samples) {
    if (s.judgement === 'miss') {
      missCount += 1;
      continue;
    }
    hitCount += 1;
    const d = Number.isFinite(s.deltaMs) ? s.deltaMs : 0;
    sum += d;
    deltas.push(d);
    if (s.judgement === 'perfect') {
      perfectCount += 1;
    } else if (d < 0) {
      earlyCount += 1;
    } else {
      lateCount += 1;
    }
  }

  const mean = hitCount > 0 ? sum / hitCount : 0;
  let sq = 0;
  for (const d of deltas) {
    const diff = d - mean;
    sq += diff * diff;
  }
  const stdDev = hitCount > 0 ? Math.sqrt(sq / hitCount) : 0;
  const round1 = (n: number) => Math.round(n * 10) / 10;

  return {
    count: samples.length,
    hitCount,
    meanMs: round1(mean),
    stdDevMs: round1(stdDev),
    earlyCount,
    perfectCount,
    lateCount,
    missCount,
    earlyPct: hitCount > 0 ? Math.round((earlyCount / hitCount) * 100) : 0,
    perfectPct: hitCount > 0 ? Math.round((perfectCount / hitCount) * 100) : 0,
    latePct: hitCount > 0 ? Math.round((lateCount / hitCount) * 100) : 0,
  };
}

export interface HeatmapBucket {
  index: number;
  startSec: number;
  endSec: number;
  count: number;
  meanMs: number;
  missCount: number;
}

export function bucketHeatmapSamples(samples: readonly HitSample[], duration: number, buckets = 24): HeatmapBucket[] {
  const safeBuckets = Math.max(4, Math.min(64, Math.round(buckets)));
  const safeDur = Math.max(1, Number.isFinite(duration) ? duration : 60);
  const span = safeDur / safeBuckets;
  const out: HeatmapBucket[] = [];
  const sums = new Array<number>(safeBuckets).fill(0);
  const hits = new Array<number>(safeBuckets).fill(0);

  for (let i = 0; i < safeBuckets; i += 1) {
    out.push({
      index: i,
      startSec: Math.round(i * span * 100) / 100,
      endSec: Math.round((i + 1) * span * 100) / 100,
      count: 0,
      meanMs: 0,
      missCount: 0,
    });
  }

  for (const s of samples) {
    const idx = Math.max(0, Math.min(safeBuckets - 1, Math.floor(Math.max(0, s.time) / span)));
    const b = out[idx];
    b.count += 1;
    if (s.judgement === 'miss') {
      b.missCount += 1;
    } else {
      sums[idx] += s.deltaMs;
      hits[idx] += 1;
    }
  }

  for (let i = 0; i < safeBuckets; i += 1) {
    if (hits[i] > 0) out[i].meanMs = Math.round((sums[i] / hits[i]) * 10) / 10;
  }
  return out;
}

// ---- Ghost Dancer Replay & Zero-Server Shareable Ghost Blob ----

export const GHOST_STORAGE_KEY = 'fourbeat-ghost-v1';

export interface GhostSample {
  /** Timestamp in seconds (rounded to 0.5s). */
  t: number;
  /** Cumulative score at timestamp t. */
  s: number;
  /** Active combo at timestamp t. */
  c: number;
  /** Groove (0-100) at timestamp t. */
  g: number;
}

export interface GhostReplay {
  v: 1;
  trackKey: string;
  trackTitle: string;
  difficulty: Difficulty;
  characterId: CharacterId;
  score: number;
  accuracy: number;
  grade: GradeLetter;
  maxCombo: number;
  samples: GhostSample[];
  createdAt: string;
  /** Which edition of the built-in charts it was set on. */
  chart?: number;
}

export type GhostStore = Record<string, GhostReplay>;

const VALID_DIFFS = new Set<Difficulty>(DIFFICULTIES);
const VALID_CHARS = new Set<CharacterId>(['neon', 'ginger', 'cherry', 'sage', 'cadence', 'drifa']);
const VALID_GRADES = new Set<GradeLetter>(['S', 'A', 'B', 'C', 'D']);

export function ghostStoreKey(trackKey: string, difficulty: Difficulty): string {
  return `${trackKey}:${difficulty}`;
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): string | null {
  try {
    const clean = encoded.trim().replace(/-/g, '+').replace(/_/g, '/');
    if (!clean || !/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) return null;
    const pad = clean.length % 4 === 0 ? '' : '='.repeat(4 - (clean.length % 4));
    const bin = atob(clean + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

export function encodeGhostBlob(ghost: GhostReplay): string {
  const compact: GhostReplay = {
    v: 1,
    trackKey: String(ghost.trackKey).slice(0, 64),
    trackTitle: String(ghost.trackTitle).slice(0, 64),
    difficulty: ghost.difficulty,
    characterId: ghost.characterId,
    score: Math.max(0, Math.round(ghost.score)),
    accuracy: Math.max(0, Math.min(100, Math.round(ghost.accuracy * 10) / 10)),
    grade: ghost.grade,
    maxCombo: Math.max(0, Math.round(ghost.maxCombo)),
    samples: ghost.samples.slice(0, 240).map((p) => ({
      t: Math.max(0, Math.round(p.t * 10) / 10),
      s: Math.max(0, Math.round(p.s)),
      c: Math.max(0, Math.round(p.c)),
      g: Math.max(0, Math.min(100, Math.round(p.g))),
    })),
    createdAt: ghost.createdAt || new Date().toISOString().slice(0, 10),
    ...(ghost.chart === undefined ? {} : { chart: ghost.chart }),
  };
  return toBase64Url(JSON.stringify(compact));
}

export function decodeGhostBlob(rawInput: string): GhostReplay | null {
  if (typeof rawInput !== 'string') return null;
  let token = rawInput.trim();
  if (!token) return null;
  const hashMatch = token.match(/(?:^|[#?&])ghost=([A-Za-z0-9_-]+)/);
  if (hashMatch) token = hashMatch[1];
  const jsonText = fromBase64Url(token);
  if (!jsonText || jsonText.length > 65536) return null;
  try {
    const parsed = JSON.parse(jsonText) as Partial<GhostReplay>;
    if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) return null;
    if (typeof parsed.trackKey !== 'string' || !parsed.trackKey.trim()) return null;
    if (!VALID_DIFFS.has(parsed.difficulty as Difficulty)) return null;
    if (!VALID_CHARS.has(parsed.characterId as CharacterId)) return null;
    if (!VALID_GRADES.has(parsed.grade as GradeLetter)) return null;
    if (!Number.isFinite(parsed.score) || (parsed.score as number) < 0) return null;
    if (!Number.isFinite(parsed.accuracy) || (parsed.accuracy as number) < 0 || (parsed.accuracy as number) > 100) return null;
    if (!Number.isFinite(parsed.maxCombo) || (parsed.maxCombo as number) < 0) return null;
    if (!Array.isArray(parsed.samples) || parsed.samples.length > 300) return null;
    const samples: GhostSample[] = [];
    for (const item of parsed.samples) {
      if (!item || typeof item !== 'object') return null;
      const t = Number(item.t);
      const s = Number(item.s);
      const c = Number(item.c);
      const g = Number(item.g);
      if (!Number.isFinite(t) || !Number.isFinite(s) || !Number.isFinite(c) || !Number.isFinite(g)) return null;
      samples.push({ t: Math.max(0, t), s: Math.max(0, Math.round(s)), c: Math.max(0, Math.round(c)), g: Math.max(0, Math.min(100, Math.round(g))) });
    }
    samples.sort((a, b) => a.t - b.t);
    return {
      v: 1,
      trackKey: parsed.trackKey.trim().slice(0, 64),
      trackTitle: typeof parsed.trackTitle === 'string' && parsed.trackTitle.trim() ? parsed.trackTitle.trim().slice(0, 64) : parsed.trackKey.trim().slice(0, 64),
      difficulty: parsed.difficulty as Difficulty,
      characterId: parsed.characterId as CharacterId,
      score: Math.round(parsed.score as number),
      accuracy: Math.round((parsed.accuracy as number) * 10) / 10,
      grade: parsed.grade as GradeLetter,
      maxCombo: Math.round(parsed.maxCombo as number),
      samples,
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt.slice(0, 32) : '',
      ...(typeof parsed.chart === 'number' ? { chart: parsed.chart } : {}),
    };
  } catch {
    return null;
  }
}

export function ghostStateAt(ghost: GhostReplay, timeSec: number): { score: number; combo: number; groove: number } {
  const samples = ghost.samples;
  if (samples.length === 0) return { score: 0, combo: 0, groove: 60 };
  if (timeSec <= samples[0].t) {
    if (samples[0].t <= 0) return { score: samples[0].s, combo: samples[0].c, groove: samples[0].g };
    const ratio = Math.max(0, timeSec / samples[0].t);
    return {
      score: Math.round(samples[0].s * ratio),
      combo: Math.round(samples[0].c * ratio),
      groove: Math.round(60 + (samples[0].g - 60) * ratio),
    };
  }
  const last = samples[samples.length - 1];
  if (timeSec >= last.t) return { score: last.s, combo: last.c, groove: last.g };

  for (let i = 1; i < samples.length; i += 1) {
    const prev = samples[i - 1];
    const next = samples[i];
    if (timeSec <= next.t) {
      const span = Math.max(0.001, next.t - prev.t);
      const frac = Math.max(0, Math.min(1, (timeSec - prev.t) / span));
      return {
        score: Math.round(prev.s + (next.s - prev.s) * frac),
        combo: Math.round(prev.c + (next.c - prev.c) * frac),
        groove: Math.round(prev.g + (next.g - prev.g) * frac),
      };
    }
  }
  return { score: last.s, combo: last.c, groove: last.g };
}

export function ghostPaceDelta(currentScore: number, ghost: GhostReplay, timeSec: number): number {
  return Math.round(currentScore - ghostStateAt(ghost, timeSec).score);
}

export function loadGhostStore(storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): GhostStore {
  if (!storage) return {};
  try {
    const raw = storage.getItem(GHOST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: GhostStore = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v === 'object' && (v as GhostReplay).v === 1) {
        try {
          const valid = decodeGhostBlob(encodeGhostBlob(v as GhostReplay));
          if (valid) out[k] = valid;
        } catch {
          /* skip one damaged ghost and keep the rest */
        }
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveGhostStore(store: GhostStore, storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): void {
  if (!storage) return;
  try {
    storage.setItem(GHOST_STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* ignore quota */
  }
}

export function recordGhostReplay(store: GhostStore, replay: GhostReplay): { next: GhostStore; improved: boolean } {
  const key = ghostStoreKey(replay.trackKey, replay.difficulty);
  const prev = store[key];
  // As with bests: a chart with other notes has another top score, so across editions accuracy decides.
  if (prev && (prev.chart === replay.chart ? prev.score >= replay.score : prev.accuracy > replay.accuracy)) {
    return { next: store, improved: false };
  }
  return { next: { ...store, [key]: replay }, improved: true };
}

// ---- Shareable YouTube Chart-Seed URLs (Strictly Embed-ToS Compliant) ----

export interface YoutubeChartSeed {
  videoId: string;
  bpm: number;
  offsetMs: number;
  difficulty: Difficulty;
}

const YT_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function encodeYoutubeChartHash(seed: YoutubeChartSeed): string {
  const id = seed.videoId.trim();
  const bpm = Math.max(60, Math.min(220, Math.round(seed.bpm)));
  const offset = Math.max(-200, Math.min(200, Math.round(seed.offsetMs)));
  const diff: Difficulty = VALID_DIFFS.has(seed.difficulty) ? seed.difficulty : 'normal';
  return `#yt=${encodeURIComponent(id)}&bpm=${bpm}&offset=${offset}&diff=${diff}`;
}

export function parseYoutubeChartHash(hash: string): YoutubeChartSeed | null {
  if (typeof hash !== 'string') return null;
  const clean = hash.replace(/^#/, '').trim();
  if (!clean) return null;
  const params = new URLSearchParams(clean);
  const videoId = (params.get('yt') ?? '').trim();
  if (!YT_ID_RE.test(videoId)) return null;
  const bpmRaw = Number(params.get('bpm') || NaN); // Number(null) is 0, which clamped to 60
  const offsetRaw = Number(params.get('offset'));
  const diffRaw = (params.get('diff') ?? 'normal') as Difficulty;
  return {
    videoId,
    bpm: Number.isFinite(bpmRaw) ? Math.max(60, Math.min(220, Math.round(bpmRaw))) : 120,
    offsetMs: Number.isFinite(offsetRaw) ? Math.max(-200, Math.min(200, Math.round(offsetRaw))) : 0,
    difficulty: VALID_DIFFS.has(diffRaw) ? diffRaw : 'normal',
  };
}

// ============================================================================
// 3. Character Micro-Audio Hit Stings (§3.7, Pure Web Audio Synth)
// ============================================================================

export interface CharacterStingSpec {
  id: CharacterId;
  label: string;
  freqs: readonly [number, number, number];
  wave: OscillatorType;
  durMs: number;
  hpfHz: number;
}

export const CHARACTER_STINGS: Record<FullCharacterId, CharacterStingSpec> = {
  neon: {
    id: 'neon',
    label: 'Prism Chime',
    freqs: [880, 1318.5, 1760],
    wave: 'triangle',
    durMs: 95,
    hpfHz: 320,
  },
  ginger: {
    id: 'ginger',
    label: 'Turbo Funk Blip',
    freqs: [587.3, 880, 1174.7],
    wave: 'sawtooth',
    durMs: 85,
    hpfHz: 300,
  },
  cherry: {
    id: 'cherry',
    label: 'Flashbulb Bell',
    freqs: [1046.5, 1568, 2093],
    wave: 'sine',
    durMs: 110,
    hpfHz: 360,
  },
  sage: {
    id: 'sage',
    label: 'Liquid Rim-Chime',
    freqs: [659.3, 987.8, 1480],
    wave: 'triangle',
    durMs: 100,
    hpfHz: 300,
  },
};

export function shouldPlayCharacterSting(opts: {
  enabled: boolean;
  bluetoothMute: boolean;
  hitsoundVolume: number;
  combo: number;
  judgement: JudgementName;
}): boolean {
  if (!opts.enabled || opts.bluetoothMute || opts.hitsoundVolume <= 0) return false;
  if (opts.judgement !== 'perfect') return false;
  return opts.combo > 0 && opts.combo % 10 === 0;
}

// ============================================================================
// 4. Daily Play Streak & 100% Cosmetic Unlocks (LOCKED -> NEW! -> READY/EQUIPPED)
// ============================================================================

export const STREAK_STORAGE_KEY = 'fourbeat-streak-v1';
export const COSMETICS_STORAGE_KEY = 'fourbeat-cosmetics-v1';

export interface DailyStreakState {
  currentStreak: number;
  bestStreak: number;
  lastPlayedDate: string | null;
  totalClears: number;
  clearedTracks: TrackId[];
  bestCombo: number;
  fcCount: number;
  apCount: number;
}

export const EMPTY_STREAK: DailyStreakState = {
  currentStreak: 0,
  bestStreak: 0,
  lastPlayedDate: null,
  totalClears: 0,
  clearedTracks: [],
  bestCombo: 0,
  fcCount: 0,
  apCount: 0,
};

export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysBetweenDateKeys(prevKey: string, nextKey: string): number {
  const [py, pm, pd] = prevKey.split('-').map(Number);
  const [ny, nm, nd] = nextKey.split('-').map(Number);
  if (![py, pm, pd, ny, nm, nd].every(Number.isFinite)) return 999;
  const t1 = Date.UTC(py, pm - 1, pd);
  const t2 = Date.UTC(ny, nm - 1, nd);
  return Math.round((t2 - t1) / 86400000);
}

export function recordLegitRunInStreak(
  prev: DailyStreakState,
  run: { dateKey: string; trackId?: TrackId; maxCombo: number; clear: 'ap' | 'fc' | null },
): DailyStreakState {
  let currentStreak = prev.currentStreak;
  if (!prev.lastPlayedDate) {
    currentStreak = 1;
  } else {
    const diff = daysBetweenDateKeys(prev.lastPlayedDate, run.dateKey);
    if (diff === 0) currentStreak = Math.max(1, prev.currentStreak);
    else if (diff === 1) currentStreak = prev.currentStreak + 1;
    else if (diff > 1) currentStreak = 1;
  }
  const bestStreak = Math.max(prev.bestStreak, currentStreak);
  const clearedTracks = [...prev.clearedTracks];
  if (run.trackId && !clearedTracks.includes(run.trackId)) clearedTracks.push(run.trackId);

  return {
    currentStreak,
    bestStreak,
    lastPlayedDate: run.dateKey,
    totalClears: prev.totalClears + 1,
    clearedTracks,
    bestCombo: Math.max(prev.bestCombo, Math.max(0, Math.round(run.maxCombo))),
    fcCount: prev.fcCount + (run.clear === 'fc' || run.clear === 'ap' ? 1 : 0),
    apCount: prev.apCount + (run.clear === 'ap' ? 1 : 0),
  };
}

export type CosmeticKind = 'frame' | 'title' | 'boardSkin' | 'outfit';
export type CosmeticBadgeState = 'locked' | 'new' | 'ready' | 'equipped';

export interface OutfitProgressLike {
  gradeBPlusByChar: Record<CharacterId, number>;
  peakRunsByChar: Record<CharacterId, number>;
  acc85ClearsByChar: Record<CharacterId, number>;
  bestComboByChar: Record<CharacterId, number>;
  clearedTracks: TrackId[];
}

export interface CosmeticItem {
  id: string;
  kind: CosmeticKind;
  name: string;
  description: string;
  unlockHint: string;
  cssToken: string;
  character?: CharacterId;
  checkUnlock: (streak: DailyStreakState, story?: OutfitProgressLike) => boolean;
}

export const COSMETIC_CATALOG: readonly CosmeticItem[] = [
  {
    id: 'frame-default',
    kind: 'frame',
    name: 'Classic Arcade',
    description: 'Clean nocturnal cabinet border.',
    unlockHint: 'Unlocked from start',
    cssToken: 'default',
    checkUnlock: () => true,
  },
  {
    id: 'frame-prism',
    kind: 'frame',
    name: 'Neon Prism Frame',
    description: 'Cyan-to-magenta prism rim around the highway.',
    unlockHint: 'Clear any song (legit run)',
    cssToken: 'prism',
    checkUnlock: (s) => s.totalClears >= 1,
  },
  {
    id: 'frame-streak',
    kind: 'frame',
    name: 'Turbo Flame Frame',
    description: 'Gold-amber overdrive glow along the stage edges.',
    unlockHint: 'Reach a 3-day streak or 100+ max combo',
    cssToken: 'streak',
    checkUnlock: (s) => s.bestStreak >= 3 || s.bestCombo >= 100,
  },
  {
    id: 'frame-crown',
    kind: 'frame',
    name: 'Fourbeat Crown Frame',
    description: 'Iridescent mint-gold crown accent on the stage.',
    unlockHint: 'Clear all 4 built-in tracks or earn a Full Combo',
    cssToken: 'crown',
    checkUnlock: (s) => s.clearedTracks.length >= 4 || s.fcCount >= 1,
  },
  {
    id: 'title-rookie',
    kind: 'title',
    name: 'Arcade Rookie',
    description: 'Starter cabinet badge.',
    unlockHint: 'Unlocked from start',
    cssToken: 'rookie',
    checkUnlock: () => true,
  },
  {
    id: 'title-weaver',
    kind: 'title',
    name: 'Combo Weaver',
    description: 'For players who keep the lane flow locked.',
    unlockHint: 'Hit a 50+ max combo in a legit run',
    cssToken: 'weaver',
    checkUnlock: (s) => s.bestCombo >= 50,
  },
  {
    id: 'title-flawless',
    kind: 'title',
    name: 'Flawless Pulse',
    description: 'Zero misses from first beat to finale.',
    unlockHint: 'Earn a Full Combo (FC)',
    cssToken: 'flawless',
    checkUnlock: (s) => s.fcCount >= 1,
  },
  {
    id: 'title-zerodrift',
    kind: 'title',
    name: 'Zero-Drift Legend',
    description: 'Every single note landed dead-center.',
    unlockHint: 'Earn an All Perfect (AP)',
    cssToken: 'zerodrift',
    checkUnlock: (s) => s.apCount >= 1,
  },
  {
    id: 'title-encore-headliner',
    kind: 'title',
    name: 'Encore Headliner',
    description: 'Owned every spotlight across all four Fourbeat venues.',
    unlockHint: 'Clear all 4 flagship vocal anthems',
    cssToken: 'encore-headliner',
    // Older versions forgot the vocal songs in the streak save on every visit; the story save kept them.
    checkUnlock: (s, story) => isShowcaseTourComplete([...s.clearedTracks, ...(story?.clearedTracks ?? [])]),
  },
  {
    id: 'skin-default',
    kind: 'boardSkin',
    name: 'Cabinet Standard',
    description: 'Sleek Concept A nocturnal highway with clean arcade glass.',
    unlockHint: 'Unlocked from start',
    cssToken: 'arcade-default',
    checkUnlock: () => true,
  },
  {
    id: 'skin-beat-synced',
    kind: 'boardSkin',
    name: 'Beat-Synced Highway',
    description: 'BPM-locked lane rails, stage-floor EQ reflection, and harmonic beat rings.',
    unlockHint: 'Clear 3 songs or hit a 2-day play streak',
    cssToken: 'beat-synced',
    checkUnlock: (s) => s.totalClears >= 3 || s.bestStreak >= 2,
  },
  {
    id: 'skin-neon-mode',
    kind: 'boardSkin',
    name: 'Neon Overdrive',
    description: 'Obsidian lane glass, dual-stroke vector wireframes, and 3-layer GW2 note bloom.',
    unlockHint: 'Reach a 3-day streak, 125+ max combo, or 6 clears',
    cssToken: 'neon-mode',
    checkUnlock: (s) => s.bestStreak >= 3 || s.bestCombo >= 125 || s.totalClears >= 6,
  },
  {
    id: 'skin-retro-pixel',
    kind: 'boardSkin',
    name: '16-Bit Pixel Cabinet',
    description: 'Crisp 16-bit pixel highway, stepped notes, and pixel sparks—smooth HD dancers behind the glass.',
    unlockHint: 'Earn a Full Combo, clear 4 unique tracks, or hit 10 clears',
    cssToken: 'retro-pixel',
    checkUnlock: (s) => s.fcCount >= 1 || s.clearedTracks.length >= 4 || s.totalClears >= 10,
  },
  {
    id: ALT_OUTFITS.neon.id,
    kind: 'outfit',
    character: 'neon',
    name: ALT_OUTFITS.neon.name,
    description: ALT_OUTFITS.neon.description,
    unlockHint: ALT_OUTFITS.neon.unlockHint,
    cssToken: 'neon-alt',
    checkUnlock: (_s, story) =>
      Boolean(story && (story.bestComboByChar.neon >= 100 || (story.clearedTracks.includes('neon-01') && story.clearedTracks.includes('neon-02')))),
  },
  {
    id: ALT_OUTFITS.ginger.id,
    kind: 'outfit',
    character: 'ginger',
    name: ALT_OUTFITS.ginger.name,
    description: ALT_OUTFITS.ginger.description,
    unlockHint: ALT_OUTFITS.ginger.unlockHint,
    cssToken: 'ginger-alt',
    checkUnlock: (_s, story) =>
      Boolean(story && (story.gradeBPlusByChar.ginger >= 5 || (story.clearedTracks.includes('ginger-01') && story.clearedTracks.includes('ginger-02')))),
  },
  {
    id: ALT_OUTFITS.cherry.id,
    kind: 'outfit',
    character: 'cherry',
    name: ALT_OUTFITS.cherry.name,
    description: ALT_OUTFITS.cherry.description,
    unlockHint: ALT_OUTFITS.cherry.unlockHint,
    cssToken: 'cherry-alt',
    checkUnlock: (_s, story) =>
      Boolean(story && (story.peakRunsByChar.cherry >= 3 || (story.clearedTracks.includes('cherry-01') && story.clearedTracks.includes('cherry-02')))),
  },
  {
    id: ALT_OUTFITS.sage.id,
    kind: 'outfit',
    character: 'sage',
    name: ALT_OUTFITS.sage.name,
    description: ALT_OUTFITS.sage.description,
    unlockHint: ALT_OUTFITS.sage.unlockHint,
    cssToken: 'sage-alt',
    checkUnlock: (_s, story) =>
      Boolean(story && (story.acc85ClearsByChar.sage >= 3 || (story.clearedTracks.includes('sage-01') && story.clearedTracks.includes('sage-02')))),
  },
  {
    id: ALT_OUTFITS.cadence.id,
    kind: 'outfit',
    character: 'cadence',
    name: ALT_OUTFITS.cadence.name,
    description: ALT_OUTFITS.cadence.description,
    unlockHint: ALT_OUTFITS.cadence.unlockHint,
    cssToken: 'cadence-alt',
    checkUnlock: (_s, story) =>
      Boolean(story && (story.bestComboByChar.cadence >= 100 || (story.clearedTracks.includes('cadence-01') && story.clearedTracks.includes('cadence-02')))),
  },
  {
    id: ALT_OUTFITS.drifa.id,
    kind: 'outfit',
    character: 'drifa',
    name: ALT_OUTFITS.drifa.name,
    description: ALT_OUTFITS.drifa.description,
    unlockHint: ALT_OUTFITS.drifa.unlockHint,
    cssToken: 'drifa-alt',
    checkUnlock: (_s, story) =>
      Boolean(story && drifaAltOutfitUnlocked({
        bestComboAsDrifa: story.bestComboByChar.drifa,
        drifaSongsCleared: new Set(story.clearedTracks.filter((t) => t.startsWith('drifa-'))).size,
      })),
  },
];

export const BOARD_SKIN_COSMETICS: readonly CosmeticItem[] = COSMETIC_CATALOG.filter((c) => c.kind === 'boardSkin');
export const ALT_OUTFIT_COSMETICS: readonly CosmeticItem[] = COSMETIC_CATALOG.filter((c) => c.kind === 'outfit');

export type EquippedOutfitsMap = Record<CharacterId, OutfitId>;

export const DEFAULT_EQUIPPED_OUTFITS: EquippedOutfitsMap = {
  neon: 'default',
  ginger: 'default',
  cherry: 'default',
  sage: 'default',
  cadence: 'default',
  drifa: 'default',
};

export interface CosmeticsState {
  unlocked: string[];
  seen: string[];
  equippedFrame: string;
  equippedTitle: string;
  equippedBoardSkin: string;
  equippedOutfits: EquippedOutfitsMap;
}

export const DEFAULT_COSMETICS: CosmeticsState = {
  unlocked: ['frame-default', 'title-rookie', 'skin-default'],
  seen: ['frame-default', 'title-rookie', 'skin-default'],
  equippedFrame: 'frame-default',
  equippedTitle: 'title-rookie',
  equippedBoardSkin: 'skin-default',
  equippedOutfits: { ...DEFAULT_EQUIPPED_OUTFITS },
};

export function equippedOutfitFor(cosmetics: CosmeticsState, character: CharacterId): OutfitId {
  const altId = ALT_OUTFITS[character].id;
  if (cosmetics.equippedOutfits?.[character] === 'alt' && cosmetics.unlocked.includes(altId)) {
    return 'alt';
  }
  return 'default';
}

export function setCharacterOutfit(cosmetics: CosmeticsState, character: CharacterId, outfit: OutfitId): CosmeticsState {
  const altId = ALT_OUTFITS[character].id;
  if (outfit === 'alt' && !cosmetics.unlocked.includes(altId)) return cosmetics;
  const seen = outfit === 'alt' && !cosmetics.seen.includes(altId) ? [...cosmetics.seen, altId] : cosmetics.seen;
  return {
    ...cosmetics,
    seen,
    equippedOutfits: {
      ...DEFAULT_EQUIPPED_OUTFITS,
      ...cosmetics.equippedOutfits,
      [character]: outfit,
    },
  };
}

export function evaluateCosmeticUnlocks(
  cosmetics: CosmeticsState,
  streak: DailyStreakState,
  story?: OutfitProgressLike,
): { next: CosmeticsState; newlyUnlocked: string[] } {
  const unlockedSet = new Set(cosmetics.unlocked);
  const newlyUnlocked: string[] = [];
  for (const item of COSMETIC_CATALOG) {
    if (!unlockedSet.has(item.id) && item.checkUnlock(streak, story)) {
      unlockedSet.add(item.id);
      newlyUnlocked.push(item.id);
    }
  }
  if (newlyUnlocked.length === 0) return { next: cosmetics, newlyUnlocked };
  return {
    next: { ...cosmetics, unlocked: Array.from(unlockedSet) },
    newlyUnlocked,
  };
}

export function cosmeticBadgeState(cosmetics: CosmeticsState, itemId: string): CosmeticBadgeState {
  if (!cosmetics.unlocked.includes(itemId)) return 'locked';
  if (cosmetics.equippedFrame === itemId || cosmetics.equippedTitle === itemId || cosmetics.equippedBoardSkin === itemId) return 'equipped';
  const item = COSMETIC_CATALOG.find((c) => c.id === itemId);
  if (item?.kind === 'outfit' && item.character && equippedOutfitFor(cosmetics, item.character) === 'alt') return 'equipped';
  if (!cosmetics.seen.includes(itemId)) return 'new';
  return 'ready';
}

export function hasUnseenCosmetics(cosmetics: CosmeticsState): boolean {
  return cosmetics.unlocked.some((id) => !cosmetics.seen.includes(id));
}

export function markCosmeticsSeen(cosmetics: CosmeticsState): CosmeticsState {
  const seen = Array.from(new Set([...cosmetics.seen, ...cosmetics.unlocked]));
  return { ...cosmetics, seen };
}

export function equipCosmetic(cosmetics: CosmeticsState, itemId: string): CosmeticsState {
  if (!cosmetics.unlocked.includes(itemId)) return cosmetics;
  const item = COSMETIC_CATALOG.find((c) => c.id === itemId);
  if (!item) return cosmetics;
  const seen = cosmetics.seen.includes(itemId) ? cosmetics.seen : [...cosmetics.seen, itemId];
  if (item.kind === 'frame') return { ...cosmetics, seen, equippedFrame: itemId };
  if (item.kind === 'boardSkin') return { ...cosmetics, seen, equippedBoardSkin: itemId };
  if (item.kind === 'outfit' && item.character) {
    const nextOutfit: OutfitId = equippedOutfitFor(cosmetics, item.character) === 'alt' ? 'default' : 'alt';
    return {
      ...cosmetics,
      seen,
      equippedOutfits: {
        ...DEFAULT_EQUIPPED_OUTFITS,
        ...cosmetics.equippedOutfits,
        [item.character]: nextOutfit,
      },
    };
  }
  return { ...cosmetics, seen, equippedTitle: itemId };
}

export function loadDailyStreak(storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): DailyStreakState {
  if (!storage) return { ...EMPTY_STREAK };
  try {
    const raw = storage.getItem(STREAK_STORAGE_KEY);
    if (!raw) return { ...EMPTY_STREAK };
    const p = JSON.parse(raw) as Partial<DailyStreakState>;
    if (!p || typeof p !== 'object') return { ...EMPTY_STREAK };
    const tracks = Array.isArray(p.clearedTracks)
      ? p.clearedTracks.filter((t): t is TrackId => typeof t === 'string' && /^(neon|ginger|cherry|sage|cadence|drifa)-0[1-3]$/.test(t))
      : [];
    return {
      currentStreak: Math.max(0, Math.round(Number(p.currentStreak) || 0)),
      bestStreak: Math.max(0, Math.round(Number(p.bestStreak) || 0)),
      lastPlayedDate: typeof p.lastPlayedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.lastPlayedDate) ? p.lastPlayedDate : null,
      totalClears: Math.max(0, Math.round(Number(p.totalClears) || 0)),
      clearedTracks: Array.from(new Set(tracks)),
      bestCombo: Math.max(0, Math.round(Number(p.bestCombo) || 0)),
      fcCount: Math.max(0, Math.round(Number(p.fcCount) || 0)),
      apCount: Math.max(0, Math.round(Number(p.apCount) || 0)),
    };
  } catch {
    return { ...EMPTY_STREAK };
  }
}

export function saveDailyStreak(state: DailyStreakState, storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): void {
  if (!storage) return;
  try {
    storage.setItem(STREAK_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function loadCosmetics(storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): CosmeticsState {
  if (!storage) return { ...DEFAULT_COSMETICS };
  try {
    const raw = storage.getItem(COSMETICS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_COSMETICS };
    const p = JSON.parse(raw) as Partial<CosmeticsState>;
    if (!p || typeof p !== 'object') return { ...DEFAULT_COSMETICS };
    const validIds = new Set(COSMETIC_CATALOG.map((c) => c.id));
    const unlocked = Array.from(new Set(['frame-default', 'title-rookie', 'skin-default', ...(Array.isArray(p.unlocked) ? p.unlocked.filter((id): id is string => typeof id === 'string' && validIds.has(id)) : [])]));
    const seen = Array.from(new Set(['frame-default', 'title-rookie', 'skin-default', ...(Array.isArray(p.seen) ? p.seen.filter((id): id is string => typeof id === 'string' && validIds.has(id)) : [])]));
    const equippedFrame = typeof p.equippedFrame === 'string' && unlocked.includes(p.equippedFrame) ? p.equippedFrame : 'frame-default';
    const equippedTitle = typeof p.equippedTitle === 'string' && unlocked.includes(p.equippedTitle) ? p.equippedTitle : 'title-rookie';
    const equippedBoardSkin = typeof p.equippedBoardSkin === 'string' && unlocked.includes(p.equippedBoardSkin) ? p.equippedBoardSkin : 'skin-default';
    const rawOutfits = p.equippedOutfits && typeof p.equippedOutfits === 'object' ? (p.equippedOutfits as Partial<Record<CharacterId, unknown>>) : {};
    const equippedOutfits: EquippedOutfitsMap = { ...DEFAULT_EQUIPPED_OUTFITS };
    for (const c of CHARACTER_LIST) {
      if (rawOutfits[c] === 'alt' && unlocked.includes(ALT_OUTFITS[c].id)) {
        equippedOutfits[c] = 'alt';
      }
    }
    return { unlocked, seen, equippedFrame, equippedTitle, equippedBoardSkin, equippedOutfits };
  } catch {
    return { ...DEFAULT_COSMETICS };
  }
}

export function saveCosmetics(state: CosmeticsState, storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): void {
  if (!storage) return;
  try {
    storage.setItem(COSMETICS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

// ============================================================================
// 5. Gamepad API 4-Lane Support & Auto-Play Showcase Mode
// ============================================================================

export interface GamepadButtonLike {
  pressed: boolean;
  value?: number;
}

export interface GamepadLike {
  id: string;
  connected: boolean;
  buttons: readonly GamepadButtonLike[];
}

/** Standard Gamepad mapping: D-pad, Face buttons, and Bumpers/Triggers -> Lanes 0..3. */
export const GAMEPAD_LANE_BUTTONS: readonly (readonly number[])[] = [
  [14, 2, 4], // Lane 0: D-pad Left, X/Square, LB
  [13, 0, 6], // Lane 1: D-pad Down, A/Cross, LT
  [12, 3, 7], // Lane 2: D-pad Up, Y/Triangle, RT
  [15, 1, 5], // Lane 3: D-pad Right, B/Circle, RB
];

export const GAMEPAD_START_BUTTON = 9;

export interface GamepadPollResult {
  connected: boolean;
  connectedName: string;
  laneDown: number[];
  laneUp: number[];
  pausePressed: boolean;
}

export class GamepadPoller {
  private prevLane = [false, false, false, false];
  private prevStart = false;

  poll(gamepads: readonly (GamepadLike | null | undefined)[]): GamepadPollResult {
    const active = gamepads.filter((g): g is GamepadLike => Boolean(g && g.connected && Array.isArray(g.buttons)));
    const nextLane = [false, false, false, false];
    let nextStart = false;

    for (const pad of active) {
      for (let lane = 0; lane < 4; lane += 1) {
        for (const btnIdx of GAMEPAD_LANE_BUTTONS[lane]) {
          const btn = pad.buttons[btnIdx];
          if (btn && (btn.pressed || (typeof btn.value === 'number' && btn.value > 0.5))) {
            nextLane[lane] = true;
          }
        }
      }
      const startBtn = pad.buttons[GAMEPAD_START_BUTTON];
      if (startBtn && startBtn.pressed) nextStart = true;
    }

    const laneDown: number[] = [];
    const laneUp: number[] = [];
    for (let lane = 0; lane < 4; lane += 1) {
      if (nextLane[lane] && !this.prevLane[lane]) laneDown.push(lane);
      if (!nextLane[lane] && this.prevLane[lane]) laneUp.push(lane);
      this.prevLane[lane] = nextLane[lane];
    }
    const pausePressed = nextStart && !this.prevStart;
    this.prevStart = nextStart;

    return {
      connected: active.length > 0,
      connectedName: active[0]?.id ?? '',
      laneDown,
      laneUp,
      pausePressed,
    };
  }

  /** A Start press already used by a menu does nothing more until the button is released. */
  ignoreHeldStart(): void {
    this.prevStart = true;
  }

  reset(): void {
    this.prevLane = [false, false, false, false];
    this.prevStart = false;
  }
}

export function collectAutoPlayHits(notes: readonly Note[], chartTime: number, windowSec = 0.016): Note[] {
  const hits: Note[] = [];
  for (const note of notes) {
    if (note.judged || note.skipped) continue;
    if (note.time <= chartTime + windowSec && note.time >= chartTime - 0.05) {
      hits.push(note);
    }
  }
  return hits;
}
