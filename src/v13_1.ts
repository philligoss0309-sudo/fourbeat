import { DRIFA_COMBO_STYLE } from './drifa';
import { DRIFA_STORY_BEATS } from './drifa-narrative';
import { hasFullKit, type FullCharacterId } from './characters';
/**
 * Fourbeat v13.1 — SoundCloud Track & Playlist Importing + Per-Character Combo Meter VFX
 * + Strictly SILENT Peripheral Character Pop-In Cheers (50 / 100 / 150 / 200).
 *
 * Pure decoupled helpers (zero imports from main.ts to prevent Vite circular-import TDZ).
 */

import { portraitSrc, type CharacterId } from './characters';
import { parseYouTubeInput } from './parseUrl';
import type { GradeLetter, Mode, TrackId } from './types';
import { clampOffsetMs } from './v11';
import type { PracticeRate } from './v12';
import { CUTIN_DURATION_MS, isShowcaseTourComplete } from './v15';
import { DUO_PAIR_LIST, type DuoPairId } from './v14';

// ============================================================================
// 1. SoundCloud URL Parsing, Source Detection & Per-Track Persistence
// ============================================================================

export type ScTarget = {
  kind: 'track' | 'playlist';
  /** Clean canonical HTTPS URL passed to SoundCloud Widget API. */
  url: string;
  /** Stable lowercase key for persistence (e.g. "sc:artist/track" or "sc:artist/sets/slug"). */
  canonicalKey: string;
};

const SC_RESERVED_ROOTS = new Set([
  'discover',
  'stream',
  'search',
  'you',
  'upload',
  'charts',
  'people',
  'stations',
  'signin',
  'signup',
  'login',
  'logout',
  'settings',
  'messages',
  'notifications',
  'terms-of-use',
  'pages',
  'jobs',
  'imprint',
  'pro',
  'go',
  'mobile',
]);

/** Returns true if input is a short on.soundcloud.com redirect link (needs full URL). */
export function isShortSoundCloudUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  try {
    const u = new URL(trimmed);
    return u.hostname.replace(/^www\./, '').toLowerCase() === 'on.soundcloud.com';
  } catch {
    return false;
  }
}

/**
 * Parse a public SoundCloud track or playlist (/sets/) URL.
 * Rejects short on.soundcloud.com links, reserved SoundCloud system routes,
 * non-SoundCloud domains, and malformed URLs.
 */
export function parseSoundCloudInput(raw: string): ScTarget | null {
  const input = raw.trim();
  if (!input) return null;

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '').toLowerCase();
  if (host !== 'soundcloud.com') return null;

  const parts = url.pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;

  const artist = parts[0].toLowerCase();
  if (SC_RESERVED_ROOTS.has(artist)) return null;

  // Playlist: soundcloud.com/<artist>/sets/<slug>[/s-secret]
  if (parts[1].toLowerCase() === 'sets') {
    if (parts.length < 3) return null;
    const slug = parts[2];
    const secret = parts[3] && /^s-[a-zA-Z0-9_-]+$/.test(parts[3]) ? `/${parts[3]}` : '';
    const cleanPath = `/${parts[0]}/sets/${slug}${secret}`;
    return {
      kind: 'playlist',
      url: `https://soundcloud.com${cleanPath}`,
      canonicalKey: `sc:${artist}/sets/${slug.toLowerCase()}`,
    };
  }

  // Reject user profile sub-tabs that are not tracks
  const second = parts[1].toLowerCase();
  if (
    second === 'tracks' ||
    second === 'albums' ||
    second === 'reposts' ||
    second === 'likes' ||
    second === 'followers' ||
    second === 'following' ||
    second === 'popular-tracks' ||
    second === 'comments'
  ) {
    return null;
  }

  // Track: soundcloud.com/<artist>/<track>[/s-secret]
  const secret = parts[2] && /^s-[a-zA-Z0-9_-]+$/.test(parts[2]) ? `/${parts[2]}` : '';
  const cleanPath = `/${parts[0]}/${parts[1]}${secret}`;
  return {
    kind: 'track',
    url: `https://soundcloud.com${cleanPath}`,
    canonicalKey: `sc:${artist}/${second}`,
  };
}

// ---------------------------------------------------------------------------
// v14.1 — on.soundcloud.com mobile share links + canonical api.soundcloud.com IDs
// ---------------------------------------------------------------------------

/** Normalized https://on.soundcloud.com/<token> short link, or null. */
export function normalizeShortSoundCloudUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (u.hostname.replace(/^www\./, '').toLowerCase() !== 'on.soundcloud.com') return null;
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length !== 1 || !/^[A-Za-z0-9_-]+$/.test(parts[0])) return null;
    return `https://on.soundcloud.com/${parts[0]}`;
  } catch {
    return null;
  }
}

export function soundCloudOEmbedEndpoint(targetUrl: string): string {
  return `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(targetUrl)}`;
}

export type ScResolvedTarget = ScTarget & { title?: string; thumbnailUrl?: string };

/**
 * Convert a canonical SoundCloud api/permalink URL into a stable ScTarget keyed by
 * the numeric SoundCloud ID ("sc:<id>"), which matches the widget's sound.id keys.
 */
export function scTargetFromCanonicalUrl(canonical: string): ScTarget | null {
  const value = canonical.trim();
  if (!value) return null;
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (host === 'api.soundcloud.com') {
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length >= 2 && /^\d+$/.test(parts[1])) {
      if (parts[0] === 'tracks') {
        return { kind: 'track', url: `https://api.soundcloud.com/tracks/${parts[1]}`, canonicalKey: `sc:${parts[1]}` };
      }
      if (parts[0] === 'playlists') {
        return {
          kind: 'playlist',
          url: `https://api.soundcloud.com/playlists/${parts[1]}`,
          canonicalKey: `sc:playlist:${parts[1]}`,
        };
      }
    }
    return null;
  }
  return parseSoundCloudInput(value);
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&#38;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x2F;/gi, '/');
}

/**
 * Extract the canonical SoundCloud URL (api.soundcloud.com/tracks/... or
 * playlists/..., or a permalink) from an oEmbed response's iframe `html`,
 * plus title and thumbnail when present.
 */
export function parseSoundCloudOEmbed(data: unknown): ScResolvedTarget | null {
  if (!data || typeof data !== 'object') return null;
  const obj = data as { html?: unknown; title?: unknown; thumbnail_url?: unknown };
  if (typeof obj.html !== 'string') return null;
  const srcMatch = /src\s*=\s*["']([^"']+)["']/i.exec(obj.html);
  if (!srcMatch) return null;
  let inner: string | null = null;
  try {
    const src = new URL(decodeHtmlEntities(srcMatch[1]));
    if (!/(^|\.)soundcloud\.com$/i.test(src.hostname)) return null;
    inner = src.searchParams.get('url');
  } catch {
    return null;
  }
  if (!inner) return null;
  const target = scTargetFromCanonicalUrl(inner);
  if (!target) return null;
  const out: ScResolvedTarget = { ...target };
  if (typeof obj.title === 'string' && obj.title.trim()) out.title = obj.title.trim();
  if (typeof obj.thumbnail_url === 'string' && obj.thumbnail_url.trim()) out.thumbnailUrl = obj.thumbnail_url.trim();
  return out;
}

export class SoundCloudResolveError extends Error {}

/**
 * Resolve a SoundCloud oEmbed target client-side (CORS: access-control-allow-origin *).
 * Never rejects: returns { target } or { error } with a friendly message.
 */
export async function resolveSoundCloudViaOEmbed(
  targetUrl: string,
  fetchImpl: typeof fetch = (...args) => fetch(...args),
  timeoutMs = 8000,
): Promise<{ target: ScResolvedTarget | null; error: string | null }> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(soundCloudOEmbedEndpoint(targetUrl), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
    if (!res.ok) {
      return {
        target: null,
        error:
          res.status === 404 || res.status === 403
            ? "That SoundCloud link couldn't be found. It may be private, deleted, or expired."
            : `SoundCloud couldn't resolve that link (HTTP ${res.status}). Please try again.`,
      };
    }
    const data = (await res.json()) as unknown;
    const target = parseSoundCloudOEmbed(data);
    if (!target) {
      return { target: null, error: "That SoundCloud link didn't point to a public track or playlist." };
    }
    return { target, error: null };
  } catch {
    return { target: null, error: "Couldn't reach SoundCloud to resolve that link. Check your connection and try again." };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Parse a direct SoundCloud input, accepting api.soundcloud.com/tracks|playlists/<id> URLs too. */
export function parseSoundCloudAny(raw: string): ScTarget | null {
  const direct = parseSoundCloudInput(raw);
  if (direct) return direct;
  try {
    const u = new URL(raw.trim());
    if (u.hostname.toLowerCase() === 'api.soundcloud.com') return scTargetFromCanonicalUrl(u.href);
  } catch {
    /* not a URL */
  }
  return null;
}

/** Smart external source detection for unified/cross-paste URL import. */
export function detectExternalSource(raw: string): 'youtube' | 'soundcloud' | null {
  if (parseSoundCloudAny(raw) || normalizeShortSoundCloudUrl(raw)) return 'soundcloud';
  if (parseYouTubeInput(raw)) return 'youtube';
  return null;
}

/** Normalize a SoundCloud track ID or URL into a stable persistence key. */
export function scTrackMetaKey(trackIdOrKey: string | number): string {
  const s = String(trackIdOrKey).trim();
  if (!s) return '';
  if (s.startsWith('sc:')) return s.toLowerCase();
  const parsed = parseSoundCloudInput(s);
  if (parsed) return parsed.canonicalKey;
  return `sc:${s.toLowerCase()}`;
}

export const SC_META_STORAGE_KEY = 'fourbeat-sc-meta-v1';

export interface ScTrackMeta {
  bpm: number;
  offsetMs: number;
  title?: string;
  updatedAt: number;
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadScTrackMeta(
  storage: Pick<Storage, 'getItem'> | null = safeStorage(),
): Record<string, ScTrackMeta> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(SC_META_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, ScTrackMeta> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const obj = v as Partial<ScTrackMeta>;
      if (typeof obj.bpm !== 'number' || typeof obj.offsetMs !== 'number') continue;
      const key = scTrackMetaKey(k);
      if (!key) continue;
      out[key] = {
        bpm: Math.round(Math.max(60, Math.min(220, obj.bpm))),
        offsetMs: clampOffsetMs(obj.offsetMs),
        title: typeof obj.title === 'string' ? obj.title : undefined,
        updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : 0,
      };
    }
    return out;
  } catch {
    return {};
  }
}

export function upsertScTrackMeta(
  store: Record<string, ScTrackMeta>,
  trackIdOrKey: string | number,
  meta: { bpm: number; offsetMs: number; title?: string },
  now = Date.now(),
): Record<string, ScTrackMeta> {
  const key = scTrackMetaKey(trackIdOrKey);
  if (!key) return store;
  return {
    ...store,
    [key]: {
      bpm: Math.round(Math.max(60, Math.min(220, meta.bpm))),
      offsetMs: clampOffsetMs(meta.offsetMs),
      title: meta.title?.trim() || store[key]?.title,
      updatedAt: now,
    },
  };
}

export function saveScTrackMeta(
  store: Record<string, ScTrackMeta>,
  storage: Pick<Storage, 'setItem'> | null = safeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(SC_META_STORAGE_KEY, JSON.stringify(store));
  } catch {
    /* private mode */
  }
}

// ============================================================================
// 2. SoundCloud Go+ / Dead Track Detection & Loop-Safe Auto-Skip Guard
// ============================================================================

export interface ScSoundInfo {
  id?: number;
  title?: string;
  duration?: number;
  permalink_url?: string;
  playable?: boolean;
  policy?: string;
  monetization_model?: string;
}

export function isSoundCloudUnplayable(
  sound: ScSoundInfo | null | undefined,
): { unplayable: boolean; reason: string } {
  if (!sound) return { unplayable: true, reason: 'Track unavailable or deleted' };
  if (sound.playable === false) {
    return { unplayable: true, reason: 'Track is private or blocked from embedding' };
  }
  const policy = (sound.policy ?? '').toUpperCase();
  if (policy === 'SNIP') {
    return { unplayable: true, reason: 'SoundCloud Go+ 30s preview-only track' };
  }
  if (policy === 'BLOCK') {
    return { unplayable: true, reason: 'Track is region-blocked or restricted' };
  }
  if ((sound.monetization_model ?? '').toUpperCase() === 'SUB_HIGH_TIER') {
    return { unplayable: true, reason: 'SoundCloud Go+ subscription-only track' };
  }
  return { unplayable: false, reason: '' };
}

/**
 * Loop-safe auto-skip guard for SoundCloud playlists containing dead, private,
 * or Go+ preview-only tracks. Stops gracefully if all tracks are unplayable.
 */
export class ScSkipGuard {
  private readonly maxSkips: number;
  private consecutive = 0;
  private seen = new Set<string>();

  constructor(maxSkips = 10) {
    this.maxSkips = Math.max(1, maxSkips);
  }

  recordSkip(trackKey: string): { shouldSkip: boolean; skippedCount: number } {
    const key = trackKey.trim() || `unknown-${this.consecutive}`;
    if (this.seen.has(key)) {
      return { shouldSkip: false, skippedCount: this.consecutive };
    }
    this.seen.add(key);
    this.consecutive += 1;
    return {
      shouldSkip: this.consecutive <= this.maxSkips,
      skippedCount: this.consecutive,
    };
  }

  recordPlayable(): void {
    this.consecutive = 0;
  }

  reset(): void {
    this.consecutive = 0;
    this.seen.clear();
  }

  get skipped(): number {
    return this.consecutive;
  }
}

// ============================================================================
// 3. Practice Rate-Mod & A-B Loop Capability Guards
// ============================================================================

/** SoundCloud Widget API does not support playback-rate scaling; Synth & YouTube do. */
export function isRateModSupported(mode: Mode): boolean {
  return mode !== 'soundcloud';
}

/** Returns the effective practice rate (locked to 1.0x on SoundCloud). */
export function effectivePracticeRate(mode: Mode, requestedRate: PracticeRate): PracticeRate {
  return isRateModSupported(mode) ? requestedRate : 1.0;
}

/** A-B section looping works across Synth, YouTube, and SoundCloud (via seekTo ms). */
export function isAbLoopSupported(_mode: Mode): boolean {
  return true;
}

// ============================================================================
// 4. Per-Character Combo / Streak Meter VFX Configs (Geometry Wars 2 Glow)
// ============================================================================

export interface ComboMeterStyle {
  id: CharacterId;
  label: string;
  fontFamily: string;
  fontStyle: 'normal' | 'italic';
  fontWeight: number;
  letterSpacing: string;
  primaryColor: string;
  glowColor: string;
  secondaryGlow: string;
  cssClass: string;
}

export const COMBO_METER_STYLES: Record<FullCharacterId, ComboMeterStyle> = {
  neon: {
    id: 'neon',
    label: 'Sharp Geometric Synthwave Arcade',
    fontFamily: "'Orbitron', 'Oxanium', sans-serif",
    fontStyle: 'normal',
    fontWeight: 900,
    letterSpacing: '0.06em',
    primaryColor: '#e6fdff',
    glowColor: '#2ee9ff',
    secondaryGlow: '#b07cff',
    cssClass: 'combo-style-neon',
  },
  ginger: {
    id: 'ginger',
    label: 'Punchy Slanted Street Bounce',
    fontFamily: "'Barlow Condensed', 'Oxanium', sans-serif",
    fontStyle: 'italic',
    fontWeight: 800,
    letterSpacing: '0.03em',
    primaryColor: '#fff5e0',
    glowColor: '#ff8a2b',
    secondaryGlow: '#ffd23f',
    cssClass: 'combo-style-ginger',
  },
  cherry: {
    id: 'cherry',
    label: 'Sleek Glam Editorial Italic',
    fontFamily: "'Playfair Display', Georgia, serif",
    fontStyle: 'italic',
    fontWeight: 900,
    letterSpacing: '0.01em',
    primaryColor: '#fff0f6',
    glowColor: '#ff3d8a',
    secondaryGlow: '#ffd1e6',
    cssClass: 'combo-style-cherry',
  },
  sage: {
    id: 'sage',
    label: 'Smooth Rounded Street-Chill',
    fontFamily: "'Fredoka', 'Outfit', sans-serif",
    fontStyle: 'normal',
    fontWeight: 700,
    letterSpacing: '0.02em',
    primaryColor: '#eafff6',
    glowColor: '#38f2a8',
    secondaryGlow: '#ff5fa8',
    cssClass: 'combo-style-sage',
  },
};

/** Cadence combo meter: Heavy Fight-Poster Condensed (Anton, upright). */
export const CADENCE_COMBO_METER_STYLE: ComboMeterStyle = {
  id: 'cadence',
  label: 'Heavy Fight-Poster Condensed',
  fontFamily: "'Anton', 'Oxanium', sans-serif",
  fontStyle: 'normal',
  fontWeight: 400,
  letterSpacing: '0.02em',
  primaryColor: '#f4f4f6',
  glowColor: '#ff2d7e',
  secondaryGlow: '#c8102e',
  cssClass: 'combo-style-cadence',
};

/** Drífa combo meter: Grenze upright 900. */
export const DRIFA_COMBO_METER_STYLE: ComboMeterStyle = {
  id: 'drifa',
  label: 'Grenze Black Upright',
  fontStyle: 'normal',
  ...DRIFA_COMBO_STYLE,
};

export function comboMeterStyleFor(id: CharacterId): ComboMeterStyle {
  if (id === 'drifa') return DRIFA_COMBO_METER_STYLE;
  if (id === 'cadence') return CADENCE_COMBO_METER_STYLE;
  return hasFullKit(id) ? COMBO_METER_STYLES[id] : { ...COMBO_METER_STYLES.neon, cssClass: '' };
}

// ============================================================================
// 5. Strictly SILENT Peripheral Character Pop-In Cheers (50 / 100 / 150 / 200)
// ============================================================================

export const COMBO_CHEER_MILESTONES = [50, 100, 150, 200] as const;
export type ComboCheerMilestone = (typeof COMBO_CHEER_MILESTONES)[number];

export type CheerEntrance = 'prism-snap' | 'kinetic-pop' | 'flashbulb-sweep' | 'cat-glide' | 'glove-jab' | 'frost-stomp';

export interface ComboCheerEvent {
  character: CharacterId;
  milestone: ComboCheerMilestone;
  line: string;
  portraitSrc: string;
  entrance: CheerEntrance;
  accentColor: string;
  secondaryColor: string;
  durationMs: number;
  reducedMotion: boolean;
  /** Hard invariant: pop-in cheers NEVER play audio. */
  readonly silent: true;
}

export const CHARACTER_CHEER_ENTRANCE: Record<CharacterId, CheerEntrance> = {
  neon: 'prism-snap',
  ginger: 'kinetic-pop',
  cherry: 'flashbulb-sweep',
  sage: 'cat-glide',
  cadence: 'glove-jab',
  drifa: 'frost-stomp',
};

export const CHARACTER_CHEER_LINES: Record<CharacterId, Record<ComboCheerMilestone, string>> = {
  neon: {
    50: 'LOCKED IN!',
    100: 'OVERCLOCK!',
    150: 'MAX VOLTAGE!',
    200: 'ELECTRIC ENCORE!',
  },
  ginger: {
    50: 'FEEL THAT BASS!',
    100: 'WORK IT, SUGAR!',
    150: 'SHAKE THE FLOOR!',
    200: 'BOUNCE QUEEN!',
  },
  cherry: {
    50: 'EYES ON ME!',
    100: 'SO HOT~',
    150: 'ALL YOURS!',
    200: 'BESO DE FUEGO!',
  },
  sage: {
    50: 'PURE FLOW~',
    100: 'WEIGHTLESS!',
    150: 'ZERO GRAVITY!',
    200: 'FLOATING FREE!',
  },
  cadence: { 50: 'GUARD UP!', 100: 'ONE, TWO!', 150: 'CLEAN COMBO!', 200: 'FINAL BELL!' },
  // Draft lines: no Drífa pop-in text was supplied; needs approval before publish.
  drifa: { 50: 'HOLD THE COLD!', 100: 'FROSTBITE!', 150: 'WHITEOUT!', 200: 'BOW TO THE FROST!' },
};

export interface ComboCheerOptions {
  focusMode: boolean;
  calmBackground: boolean;
}

/**
 * Tracks 50 / 100 / 150 / 200 combo milestone arcade cut-ins per streak.
 * - Fires at most once per milestone per streak.
 * - Resets cleanly on combo break (miss) or track restart.
 * - Suppressed completely in Focus / Public-Play Mode.
 * - Strictly SILENT (zero audio) by design.
 */
export class ComboCheerTracker {
  private fired = new Set<ComboCheerMilestone>();

  onCombo(
    combo: number,
    character: CharacterId,
    opts: ComboCheerOptions,
  ): ComboCheerEvent | null {
    if (combo < 50) return null;

    let hit: ComboCheerMilestone | null = null;
    for (const m of COMBO_CHEER_MILESTONES) {
      if (combo >= m && !this.fired.has(m)) {
        hit = m;
      }
    }
    if (hit === null) return null;

    for (const m of COMBO_CHEER_MILESTONES) {
      if (m <= hit) this.fired.add(m);
    }

    if (opts.focusMode) return null;
    const style = hasFullKit(character)
      ? COMBO_METER_STYLES[character]
      : character === 'drifa' ? DRIFA_COMBO_STYLE : { glowColor: '#ff2d7e', secondaryGlow: '#f4f4f6' };
    return {
      character,
      milestone: hit,
      line: CHARACTER_CHEER_LINES[character][hit],
      portraitSrc: portraitSrc(character),
      entrance: CHARACTER_CHEER_ENTRANCE[character],
      accentColor: style.glowColor,
      secondaryColor: style.secondaryGlow,
      durationMs: CUTIN_DURATION_MS,
      reducedMotion: opts.calmBackground,
      silent: true,
    };
  }

  onBreak(): void {
    this.fired.clear();
  }

  reset(): void {
    this.fired.clear();
  }

  hasFired(milestone: ComboCheerMilestone): boolean {
    return this.fired.has(milestone);
  }
}

// ============================================================================
// 6. Opt-In Story Beats (12 Polished Solo + 4-Girl Finale + Bonus Duo Beat)
// ============================================================================

export type StoryBeatBadge = 'locked' | 'new' | 'ready' | 'read';

export interface StoryDialogueLine {
  speaker: CharacterId;
  text: string;
}

export interface StoryBeat {
  id: string;
  character: CharacterId;
  category?: 'solo' | 'crew' | 'duo';
  index: 1 | 2 | 3;
  tag: 'Backstage Intro' | 'Mid-Journey Spark' | 'Alt-Outfit Unlock' | 'Showcase Finale' | 'Duo Beat';
  title: string;
  outfitConcept?: string;
  unlockHint: string;
  lines: readonly StoryDialogueLine[];
  /** Hard invariant: story beats are strictly opt-in, never auto-popup between songs. */
  readonly optInOnly: true;
}

export const STORY_BEATS: readonly StoryBeat[] = [
  // ---- NEON (Prism Arena / Electric Encore) ----
  {
    id: 'neon-beat-1',
    character: 'neon',
    category: 'solo',
    index: 1,
    tag: 'Backstage Intro',
    title: 'Coins Up at Prism Arena',
    unlockHint: 'Unlocked from start',
    optInOnly: true,
    lines: [
      { speaker: 'neon', text: "Prism Arena's soundcheck is hot, cabinet glow's dialed to eleven, and I just downed half a strawberry parfait—who's ready?!" },
      { speaker: 'ginger', text: "Slow down, captain, you're vibrating faster than the subwoofer. Save some of that juice for the chorus!" },
      { speaker: 'neon', text: "No chance! When the BPM climbs past 150, my feet move on their own—high-five me so we make it official!" },
      { speaker: 'sage', text: "Haha, okay, yeah, that's definitely our cue. Lead the way, Neon." },
    ],
  },
  {
    id: 'neon-beat-2',
    character: 'neon',
    category: 'solo',
    index: 2,
    tag: 'Mid-Journey Spark',
    title: 'High-Score Rivalry',
    unlockHint: 'Clear 2 songs as Neon',
    optInOnly: true,
    lines: [
      { speaker: 'cherry', text: "Okay, cute warm-up at Prism Arena, Neon—seriously adorable—but did you see the crowd lean in during my spotlight?" },
      { speaker: 'neon', text: "Oh, I saw! Which just means I've gotta chain an even crazier combo next set to win 'em right back." },
      { speaker: 'cherry', text: "Ooh, is Miss Team Captain actually talking trash? I love when you get competitive." },
      { speaker: 'neon', text: "Friendly rivalry keeps the tempo up! Loser buys fizzy berry sodas after the encore." },
    ],
  },
  {
    id: 'neon-beat-3',
    character: 'neon',
    category: 'solo',
    index: 3,
    tag: 'Alt-Outfit Unlock',
    title: 'Overclocked for Electric Encore',
    outfitConcept: 'Overclock Arcade Varsity',
    unlockHint: 'Hit 100+ Max Combo as Neon, or clear both Neon OST tracks',
    optInOnly: true,
    lines: [
      { speaker: 'neon', text: "Ta-da! Dug my midnight-arcade varsity jacket out of the locker—check out the LED piping when I spin!" },
      { speaker: 'ginger', text: "Whoa—now that looks like a boss-stage power-up. You're practically glowing in the dark, sugar!" },
      { speaker: 'neon', text: "Figured if you're gonna rock Prism Arena with me like that, I owe you my main-event look for Electric Encore." },
      { speaker: 'neon', text: "Step back up to the cabinet—let's turn this whole floor into a full-combo fever dream!" },
    ],
  },
  // ---- GINGER (Rodeo Block Party / Bounce Queen) ----
  {
    id: 'ginger-beat-1',
    character: 'ginger',
    category: 'solo',
    index: 1,
    tag: 'Backstage Intro',
    title: 'Drop the Bass at Rodeo Block Party',
    unlockHint: 'Unlocked from start',
    optInOnly: true,
    lines: [
      { speaker: 'ginger', text: "Whoo! Feel that low-end thumpin' across the Rodeo Block Party? That's my kind of welcome mat right there." },
      { speaker: 'neon', text: "You're already bouncing in place and the track hasn't even started!" },
      { speaker: 'ginger', text: "Honey, down in Texas, if the bass hits and your hips don't answer back, that's just plain rude." },
      { speaker: 'ginger', text: "Lace up and stay loose—we're turnin' this stage into a whole block party!" },
    ],
  },
  {
    id: 'ginger-beat-2',
    character: 'ginger',
    category: 'solo',
    index: 2,
    tag: 'Mid-Journey Spark',
    title: 'Backstage Bounce-Off',
    unlockHint: 'Clear 2 songs as Ginger',
    optInOnly: true,
    lines: [
      { speaker: 'ginger', text: "Hey Sage, bet you a plate of honey-butter biscuits I can hold a groove longer than you can hold that one-hand flip." },
      { speaker: 'sage', text: "Ooh, biscuits are on the line? Oh my gosh, yeah, let's do it—don't blink!" },
      { speaker: 'cherry', text: "Can you two please not wreck the green room five minutes before curtains? My ribbon is literally shaking." },
      { speaker: 'ginger', text: "Relax, Cher—if you're lucky, I'll teach you my over-the-shoulder hip-shake for the finale!" },
    ],
  },
  {
    id: 'ginger-beat-3',
    character: 'ginger',
    category: 'solo',
    index: 3,
    tag: 'Alt-Outfit Unlock',
    title: 'Certified Bounce Queen',
    outfitConcept: 'Southside Bounce Tracksuit',
    unlockHint: 'Clear 5 songs (Grade B+) as Ginger, or clear both Ginger OST tracks',
    optInOnly: true,
    lines: [
      { speaker: 'ginger', text: "Alright, alright—popped the fresh metallic windbreaker and the gold hoops just for you. How's the fit?" },
      { speaker: 'neon', text: "Okay, Ginger, that jacket is unfair—you look like you just walked straight off a 2000s music video set!" },
      { speaker: 'ginger', text: "You kept the Rodeo Block Party shaking all night, so it's only right I bring out the heavy-hitter gear for Bounce Queen." },
      { speaker: 'ginger', text: "Crank the subwoofers up and watch me work the back beat—let's shake the whole arcade!" },
    ],
  },
  // ---- CHERRY (Velvet Encore Lounge / Beso de Fuego) ----
  {
    id: 'cherry-beat-1',
    character: 'cherry',
    category: 'solo',
    index: 1,
    tag: 'Backstage Intro',
    title: 'Dim the Lights at Velvet Encore',
    unlockHint: 'Unlocked from start',
    optInOnly: true,
    lines: [
      { speaker: 'cherry', text: "Okay, quick mirror check—gloss is gleaming, garter's straight, and Velvet Encore Lounge is finally warmed up." },
      { speaker: 'ginger', text: "Look at you, actin' like the whole club bought VIP tickets just to watch you wink." },
      { speaker: 'cherry', text: "Wait—they didn't? Please, Ginger, once the slow bass drops, nobody's looking anywhere else." },
      { speaker: 'cherry', text: "Keep your eyes right on me, okay? I hate dancing for a shy crowd." },
    ],
  },
  {
    id: 'cherry-beat-2',
    character: 'cherry',
    category: 'solo',
    index: 2,
    tag: 'Mid-Journey Spark',
    title: 'Heels vs. Barefoot',
    unlockHint: 'Clear 2 songs as Cherry',
    optInOnly: true,
    lines: [
      { speaker: 'cherry', text: "Sage, I am begging you, just try one pair of crimson heels with me at Velvet Encore. Think of the silhouette!" },
      { speaker: 'sage', text: "Haha, no way, Cherry—I'd launch a stiletto straight into the DJ booth on my first spin." },
      { speaker: 'cherry', text: "Ugh, fine, keep your cute little ankle wraps. More spotlight drama for me anyway!" },
      { speaker: 'sage', text: "See? Everybody wins. Now go melt the front row for us." },
    ],
  },
  {
    id: 'cherry-beat-3',
    character: 'cherry',
    category: 'solo',
    index: 3,
    tag: 'Alt-Outfit Unlock',
    title: 'Beso de Fuego VIP',
    outfitConcept: 'Velvet After-Hours',
    unlockHint: 'Reach Peak tier in 3 runs as Cherry, or clear both Cherry OST tracks',
    optInOnly: true,
    lines: [
      { speaker: 'cherry', text: "Mmm… hitting Peak with me like that? Okay, I'll admit it—you've definitely earned the Velvet After-Hours look." },
      { speaker: 'neon', text: "Whoa—crimson velvet and sheer opera gloves?! Cherry, you're gonna short-circuit the stage lights!" },
      { speaker: 'cherry', text: "That's literally the point, babe. Day-shift idol is cute, but when Beso de Fuego drops, late-night Cherry plays for keeps." },
      { speaker: 'cherry', text: "Stay right on my beat—the night's just getting started, and this encore is all yours." },
    ],
  },
  // ---- SAGE (Moonlit Rooftop Cypher / Floating Free) ----
  {
    id: 'sage-beat-1',
    character: 'sage',
    category: 'solo',
    index: 1,
    tag: 'Backstage Intro',
    title: 'No Shoes on the Rooftop',
    unlockHint: 'Unlocked from start',
    optInOnly: true,
    lines: [
      { speaker: 'sage', text: "Ahhh, cool night breeze at Moonlit Rooftop Cypher and zero shoes anywhere near my feet—oh my gosh, this is already so fun." },
      { speaker: 'neon', text: "How are you this chill two minutes before a high-BPM jungle set?!" },
      { speaker: 'sage', text: "Easy—you don't fight a fast beat, you just surf it. Breathe out, drop low, and let gravity do half the work." },
      { speaker: 'sage', text: "Come on, let's catch a good groove and see where it takes us!" },
    ],
  },
  {
    id: 'sage-beat-2',
    character: 'sage',
    category: 'solo',
    index: 2,
    tag: 'Mid-Journey Spark',
    title: 'Rooftop Nap Club',
    unlockHint: 'Clear 2 songs as Sage',
    optInOnly: true,
    lines: [
      { speaker: 'ginger', text: "Found her! Sage, we looked everywhere—you're seriously stretchin' on the rooftop ledge before soundcheck?" },
      { speaker: 'sage', text: "Best skyline view in the city, plus my tail gets a breeze. Want a piece of matcha mochi?" },
      { speaker: 'cherry', text: "Only Sage could turn a pre-show panic into a picnic. Honestly, I'm kinda jealous." },
      { speaker: 'sage', text: "Plenty of room up here—take five with me, then we'll flip the whole cypher upside down." },
    ],
  },
  {
    id: 'sage-beat-3',
    character: 'sage',
    category: 'solo',
    index: 3,
    tag: 'Alt-Outfit Unlock',
    title: 'Floating Free at Midnight',
    outfitConcept: 'Rooftop Sunset Streetwear',
    unlockHint: 'Clear 3 songs (85%+ Accuracy) as Sage, or clear both Sage OST tracks',
    optInOnly: true,
    lines: [
      { speaker: 'sage', text: "Whoa, super clean timing out there—you made that whole flow feel weightless. Here, broke out my favorite rooftop fit!" },
      { speaker: 'cherry', text: "Okay, wait—off-the-shoulder mesh hoodie and a silver ear-cuff? Even barefoot, that's actually kind of a serve." },
      { speaker: 'sage', text: "Right? Moves like air when I spin into Floating Free, and the pink wraps catch the moonlight." },
      { speaker: 'sage', text: "Whenever you're ready, drop the needle—yeah, let's do it!" },
    ],
  },
  // ---- v15 4-VENUE SHOWCASE FINALE (4-Girl Group Banter) ----
  {
    id: 'crew-encore-finale',
    character: 'neon',
    category: 'crew',
    index: 1,
    tag: 'Showcase Finale',
    title: 'Fourbeat Encore — All-Star Afterparty',
    unlockHint: 'Clear all 4 flagship vocal anthems',
    optInOnly: true,
    lines: [
      { speaker: 'neon', text: "Prism Arena, Rodeo Block Party, Velvet Encore Lounge, and Moonlit Rooftop Cypher—every single venue's still buzzing! We really just pulled off the whole Fourbeat Showcase!" },
      { speaker: 'ginger', text: "Not gonna lie, sugar, hearin' that crowd stomp along to Bounce Queen nearly blew my boots clean off." },
      { speaker: 'cherry', text: "Please, darling—Beso de Fuego had the entire VIP row fanning themselves. Though… I guess sharing the finale spotlight with you three wasn't totally awful." },
      { speaker: 'sage', text: "Haha, listen to her—she's practically blushing! Grab some matcha mochi and berry sodas, everybody; we earned a rooftop encore." },
      { speaker: 'neon', text: "To the crew—and to you, our official Encore Headliner! Same cabinet tomorrow?" },
    ],
  },
  // ---- Shipped: Cadence (beat 3 unlock matches the Pink Robe & White Shorts unlock) ----
  {
    id: 'cadence-beat-1',
    character: 'cadence',
    category: 'solo',
    index: 1,
    tag: 'Backstage Intro',
    title: "Bell's Up",
    unlockHint: "Unlocked by default",
    optInOnly: true,
    lines: [
      { speaker: 'cadence', text: "Wraps taped. Guard up. Don't talk to me until the bell." },
      { speaker: 'neon', text: "Soundcheck isn't a title fight, Cadence! High-five me and loosen up!" },
      { speaker: 'cadence', text: "...Fine. One high-five. Then I'm counting combinations." },
      { speaker: 'cadence', text: "Stay on the beat. I'll stay on the punches. One, two, three." },
    ],
  },
  {
    id: 'cadence-beat-2',
    character: 'cadence',
    category: 'solo',
    index: 2,
    tag: 'Mid-Journey Spark',
    title: "Don't Call Me Cute",
    unlockHint: "Unlocks at 2 clears as Cadence",
    optInOnly: true,
    lines: [
      { speaker: 'cherry', text: "Aww, look at that serious little guard. You're adorable when you scowl, Cadence." },
      { speaker: 'cadence', text: "Don't call me cute. Watch the combo." },
      { speaker: 'ginger', text: "Ha! She's redder than a peach cobbler, sugar." },
      { speaker: 'cadence', text: "I-I wasn't blushing. Start the next round." },
    ],
  },
  {
    id: 'cadence-beat-3',
    character: 'cadence',
    category: 'solo',
    index: 3,
    tag: 'Alt-Outfit Unlock',
    title: "Count It Out",
    unlockHint: "Hit 100+ Max Combo as Cadence, or clear Ring the Bell and Round Three",
    optInOnly: true,
    lines: [
      { speaker: 'sage', text: "You count every step. I just let the groove carry me. Want to try it my way for one song?" },
      { speaker: 'cadence', text: "If I stop counting, I'll drop the combo." },
      { speaker: 'sage', text: "Or you'll find the beat without staring at it. Your call, champ." },
      { speaker: 'cadence', text: "...One song. And if anyone cheers, I didn't smile." },
    ],
  },
  // ---- v15 BONUS DUO STORY BEAT (Neon x Ginger 50+ Combo Link-Up) ----
  {
    id: 'duo-neon-ginger-1',
    character: 'neon',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Prism × Rodeo',
    unlockHint: 'Trigger the Neon + Ginger 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'neon', text: "Did you feel that handoff at 50 combo?! One beat I'm solo, next beat we're dropping into full-squat sync!" },
      { speaker: 'ginger', text: "Haha, told ya Prism Arena and Rodeo Block Party were a lethal combo—my quads are burnin' and the crowd went wild!" },
      { speaker: 'neon', text: "And we didn't even trip over each other's boots once! Well… okay, almost on measure twelve." },
      { speaker: 'ginger', text: "Call that improvisin', captain! Keep the streak alive and we'll give 'em a double encore anytime." },
    ],
  },
  // ---- BONUS DUO STORY BEAT (Neon + Cherry 50+ Combo Link-Up) ----
  {
    id: 'duo-neon-cherry-1',
    character: 'neon',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Spotlight Rivalry',
    unlockHint: 'Trigger the Neon + Cherry 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'cherry', text: 'Okay, did you see that?! Fifty combo, and suddenly we\'re sharing the spotlight like it was always a duet!' },
      { speaker: 'neon', text: 'Sharing? You tried to steal the center on every downbeat, Cherry!' },
      { speaker: 'cherry', text: 'Please, darling, I wasn\'t stealing. I was making the lights work harder. And you kept right up with me.' },
      { speaker: 'neon', text: 'Then let\'s call it a tie and give them one more chorus together. Opening night\'s big enough for two!' },
    ],
  },
  // ---- BONUS DUO STORY BEAT (Neon + Sage 50+ Combo Link-Up) ----
  {
    id: 'duo-neon-sage-1',
    character: 'neon',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Arcade Drift',
    unlockHint: 'Trigger the Neon + Sage 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'neon', text: 'Sage! We hit 50 combo and you just drifted right into my rhythm like you\'d been there the whole song!' },
      { speaker: 'sage', text: 'Mmm, that\'s the trick. I didn\'t chase your beat, I just floated alongside it.' },
      { speaker: 'neon', text: 'I was counting every step, and you looked like you were halfway through a nap!' },
      { speaker: 'sage', text: 'Haha, a very awake nap. Keep the streak going, captain. I\'ll drift right back in whenever you\'re ready.' },
    ],
  },
  // ---- BONUS DUO STORY BEAT (Ginger + Cherry 50+ Combo Link-Up) ----
  {
    id: 'duo-ginger-cherry-1',
    character: 'ginger',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Block Party Tease',
    unlockHint: 'Trigger the Ginger + Cherry 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'ginger', text: 'Well, look at that, sugar! Fifty combo, and your fancy encore slid right into my block party bounce.' },
      { speaker: 'cherry', text: 'Slid? Excuse me, I glided. Dramatically. And somehow your boots kept perfect time with my heels.' },
      { speaker: 'ginger', text: 'Ha! Admit it, you had fun gettin\' a little dusty out there.' },
      { speaker: 'cherry', text: 'Fine. A little. But next time, the block party comes to my lounge, and I\'m picking the lighting.' },
    ],
  },
  // ---- BONUS DUO STORY BEAT (Ginger + Sage 50+ Combo Link-Up) ----
  {
    id: 'duo-ginger-sage-1',
    character: 'ginger',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Bounce-Off',
    unlockHint: 'Trigger the Ginger + Sage 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'ginger', text: 'Sage, that 50-combo handoff turned into a full bounce-off! You flipped, I stomped, and nobody missed a beat!' },
      { speaker: 'sage', text: 'Haha, your warm-up bounce and my spins just sort of agreed with each other.' },
      { speaker: 'ginger', text: 'Agreed? Sugar, you tried to turn my hip-shake into a handstand contest!' },
      { speaker: 'sage', text: 'And you almost won. Almost. Keep the groove rolling and I\'ll call the rematch.' },
    ],
  },
  // ---- BONUS DUO STORY BEAT (Cherry + Sage 50+ Combo Link-Up) ----
  {
    id: 'duo-cherry-sage-1',
    character: 'cherry',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Velvet × Moonlit',
    unlockHint: 'Trigger the Cherry + Sage 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'cherry', text: 'Sage! Fifty combo, and our two worlds just melted together. Velvet lounge sparkle, moonlit rooftop calm. Gorgeous!' },
      { speaker: 'sage', text: 'Haha, it felt easy. You brought the drama, I brought the breeze.' },
      { speaker: 'cherry', text: 'And you still refused the heels. Barefoot, mid-spin, in front of everyone!' },
      { speaker: 'sage', text: 'Shoes would\'ve ruined the landing. But okay, for one encore, I\'ll stand next to your sparkle.' },
    ],
  },
  // ---- BONUS DUO STORY BEAT (Cadence + Neon 50+ Combo Link-Up) ----
  {
    id: 'duo-cadence-neon-1',
    character: 'cadence',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Prism Spar',
    unlockHint: 'Trigger the Cadence + Neon 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'neon', text: 'Cadence! Fifty combo, and your jab-cross landed right on my downbeat! That was a perfect spar!' },
      { speaker: 'cadence', text: 'One, two. I counted it. Your tempo held.' },
      { speaker: 'neon', text: 'High-five, partner! You earned it!' },
      { speaker: 'cadence', text: '...Fine. One high-five. And I wasn\'t blushing. Run it again.' },
    ],
  },
  // ---- BONUS DUO STORY BEAT (Cadence + Ginger 50+ Combo Link-Up) ----
  {
    id: 'duo-cadence-ginger-1',
    character: 'cadence',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Rodeo Warm-Up',
    unlockHint: 'Trigger the Cadence + Ginger 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'ginger', text: 'Ha! Fifty combo, and our warm-up drills locked in, sugar. You slipped, I bounced, and the beat never dropped!' },
      { speaker: 'cadence', text: 'Slip, step, guard. Your bounce stayed on the count.' },
      { speaker: 'ginger', text: 'Was that a compliment? You\'re smilin\' under that serious face!' },
      { speaker: 'cadence', text: 'I-I wasn\'t smiling. That was focus. ...Same drill next round.' },
    ],
  },
  // ---- BONUS DUO STORY BEAT (Cadence + Cherry 50+ Combo Link-Up) ----
  {
    id: 'duo-cadence-cherry-1',
    character: 'cadence',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Velvet Guard',
    unlockHint: 'Trigger the Cadence + Cherry 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'cherry', text: 'Aww, fifty combo, and your serious little guard never cracked once! Adorable.' },
      { speaker: 'cadence', text: 'Don\'t call me cute. The combination landed. That\'s what matters.' },
      { speaker: 'cherry', text: 'Mm-hm. Then why did you turn bright red the second I winked?' },
      { speaker: 'cadence', text: 'Stage lights. ...Guard stays up. One more round.' },
    ],
  },
  // ---- BONUS DUO STORY BEAT (Cadence + Sage 50+ Combo Link-Up) ----
  {
    id: 'duo-cadence-sage-1',
    character: 'cadence',
    category: 'duo',
    index: 1,
    tag: 'Duo Beat',
    title: 'Sync Check: Moonlit Count',
    unlockHint: 'Trigger the Cadence + Sage 50+ Combo Duo link-up in a legit run',
    optInOnly: true,
    lines: [
      { speaker: 'sage', text: 'Fifty combo, and you counted every step while I just rode the groove. Funny how it lined up.' },
      { speaker: 'cadence', text: 'I counted. You drifted. We still hit the same beat.' },
      { speaker: 'sage', text: 'See? You don\'t have to stare at the count for it to find you, champ.' },
      { speaker: 'cadence', text: '...Maybe. One more song. And if anyone cheers, I didn\'t smile.' },
    ],
  },
  // ---- Drífa (Snowdrift Hall): copy lives in drifa-narrative.ts, word for word ----
  ...DRIFA_STORY_BEATS,
];

export const DEFAULT_UNLOCKED_BEATS: readonly string[] = [
  'neon-beat-1',
  'ginger-beat-1',
  'cherry-beat-1',
  'sage-beat-1',
  'cadence-beat-1',
  'drifa-beat-1',
];

export function storyBeatsForCharacter(character: CharacterId): StoryBeat[] {
  return STORY_BEATS.filter((b) => b.character === character && (b.category ?? 'solo') === 'solo');
}

export const STORY_STORAGE_KEY = 'fourbeat-story-beats-v1';

export interface StoryProgressState {
  clearsByChar: Record<CharacterId, number>;
  gradeBPlusByChar: Record<CharacterId, number>;
  peakRunsByChar: Record<CharacterId, number>;
  acc85ClearsByChar: Record<CharacterId, number>;
  bestComboByChar: Record<CharacterId, number>;
  clearedTracks: TrackId[];
  duoLinkUps?: number;
  /** Pairs whose 50+ combo Duo link-up happened in a legit run. Each pair unlocks only its own bonus duo beat. */
  duoLinkUpPairs?: DuoPairId[];
  unlocked: string[];
  seen: string[];
  read: string[];
}

function emptyCharMap(): Record<CharacterId, number> {
  return { neon: 0, ginger: 0, cherry: 0, sage: 0, cadence: 0, drifa: 0 };
}

export function createEmptyStoryProgress(): StoryProgressState {
  return {
    clearsByChar: emptyCharMap(),
    gradeBPlusByChar: emptyCharMap(),
    peakRunsByChar: emptyCharMap(),
    acc85ClearsByChar: emptyCharMap(),
    bestComboByChar: emptyCharMap(),
    clearedTracks: [],
    duoLinkUps: 0,
    duoLinkUpPairs: [],
    unlocked: [...DEFAULT_UNLOCKED_BEATS],
    seen: [...DEFAULT_UNLOCKED_BEATS],
    read: [],
  };
}

function checkBeatUnlock(beatId: string, state: StoryProgressState): boolean {
  if (DEFAULT_UNLOCKED_BEATS.includes(beatId)) return true;
  const has = (id: TrackId) => state.clearedTracks.includes(id);
  switch (beatId) {
    case 'drifa-beat-2':
      return state.clearsByChar.drifa >= 2;
    case 'drifa-beat-3': // matches the Frost Court Stage Coat unlock
      return state.bestComboByChar.drifa >= 100 || [has('drifa-01'), has('drifa-02'), has('drifa-03')].filter(Boolean).length >= 2;
    case 'duo-drifa-neon-1':
      return (state.duoLinkUpPairs ?? []).includes('drifa-neon');
    case 'duo-drifa-ginger-1':
      return (state.duoLinkUpPairs ?? []).includes('drifa-ginger');
    case 'duo-drifa-cherry-1':
      return (state.duoLinkUpPairs ?? []).includes('drifa-cherry');
    case 'duo-drifa-sage-1':
      return (state.duoLinkUpPairs ?? []).includes('drifa-sage');
    case 'duo-drifa-cadence-1':
      return (state.duoLinkUpPairs ?? []).includes('drifa-cadence');
    case 'cadence-beat-2':
      return state.clearsByChar.cadence >= 2;
    case 'cadence-beat-3': // matches the Pink Robe & White Shorts unlock
      return state.bestComboByChar.cadence >= 100 || (has('cadence-01') && has('cadence-02'));
    case 'neon-beat-2':
      return state.clearsByChar.neon >= 2;
    case 'neon-beat-3':
      return state.bestComboByChar.neon >= 100 || (has('neon-01') && has('neon-02'));
    case 'ginger-beat-2':
      return state.clearsByChar.ginger >= 2;
    case 'ginger-beat-3':
      return state.gradeBPlusByChar.ginger >= 5 || (has('ginger-01') && has('ginger-02'));
    case 'cherry-beat-2':
      return state.clearsByChar.cherry >= 2;
    case 'cherry-beat-3':
      return state.peakRunsByChar.cherry >= 3 || (has('cherry-01') && has('cherry-02'));
    case 'sage-beat-2':
      return state.clearsByChar.sage >= 2;
    case 'sage-beat-3':
      return state.acc85ClearsByChar.sage >= 3 || (has('sage-01') && has('sage-02'));
    case 'crew-encore-finale':
      return isShowcaseTourComplete(state.clearedTracks);
    case 'duo-neon-ginger-1':
      return (state.duoLinkUps ?? 0) >= 1;
    case 'duo-neon-cherry-1':
      return (state.duoLinkUpPairs ?? []).includes('neon-cherry');
    case 'duo-neon-sage-1':
      return (state.duoLinkUpPairs ?? []).includes('neon-sage');
    case 'duo-ginger-cherry-1':
      return (state.duoLinkUpPairs ?? []).includes('ginger-cherry');
    case 'duo-ginger-sage-1':
      return (state.duoLinkUpPairs ?? []).includes('ginger-sage');
    case 'duo-cherry-sage-1':
      return (state.duoLinkUpPairs ?? []).includes('cherry-sage');
    case 'duo-cadence-neon-1':
      return (state.duoLinkUpPairs ?? []).includes('cadence-neon');
    case 'duo-cadence-ginger-1':
      return (state.duoLinkUpPairs ?? []).includes('cadence-ginger');
    case 'duo-cadence-cherry-1':
      return (state.duoLinkUpPairs ?? []).includes('cadence-cherry');
    case 'duo-cadence-sage-1':
      return (state.duoLinkUpPairs ?? []).includes('cadence-sage');
    default:
      return false;
  }
}

export interface LegitStoryRunInput {
  character: CharacterId;
  trackId: TrackId | null;
  maxCombo: number;
  accuracy: number;
  grade: GradeLetter;
  reachedPeak: boolean;
  triggeredDuoLinkUp?: boolean;
  /** Every pair that linked up during this legit run. */
  triggeredDuoPairs?: readonly DuoPairId[];
}


function mergeDuoLinkUpPairs(state: StoryProgressState, run: LegitStoryRunInput): DuoPairId[] {
  const set = new Set<DuoPairId>(state.duoLinkUpPairs ?? []);
  // Legacy total: before per-pair tracking, only Neon + Ginger set the link-up flag.
  if ((state.duoLinkUps ?? 0) >= 1 || run.triggeredDuoLinkUp) set.add('neon-ginger');
  for (const id of run.triggeredDuoPairs ?? []) if ((DUO_PAIR_LIST as string[]).includes(id)) set.add(id);
  return Array.from(set);
}

/**
 * Updates per-character story unlock progress after a legit run.
 * Strictly opt-in: returns newlyUnlocked IDs for subtle badge dots only, never auto-opens UI.
 */
export function recordLegitRunForStory(
  state: StoryProgressState,
  run: LegitStoryRunInput,
): { next: StoryProgressState; newlyUnlocked: string[] } {
  const c = run.character;
  const next: StoryProgressState = {
    clearsByChar: { ...state.clearsByChar, [c]: (state.clearsByChar[c] || 0) + 1 },
    gradeBPlusByChar: {
      ...state.gradeBPlusByChar,
      [c]: (state.gradeBPlusByChar[c] || 0) + (run.grade === 'S' || run.grade === 'A' || run.grade === 'B' ? 1 : 0),
    },
    peakRunsByChar: {
      ...state.peakRunsByChar,
      [c]: (state.peakRunsByChar[c] || 0) + (run.reachedPeak ? 1 : 0),
    },
    acc85ClearsByChar: {
      ...state.acc85ClearsByChar,
      [c]: (state.acc85ClearsByChar[c] || 0) + (run.accuracy >= 85 ? 1 : 0),
    },
    bestComboByChar: {
      ...state.bestComboByChar,
      [c]: Math.max(state.bestComboByChar[c] || 0, Math.max(0, Math.round(run.maxCombo))),
    },
    clearedTracks:
      run.trackId && !state.clearedTracks.includes(run.trackId)
        ? [...state.clearedTracks, run.trackId]
        : [...state.clearedTracks],
    duoLinkUps: (state.duoLinkUps ?? 0) + (run.triggeredDuoLinkUp ? 1 : 0),
    duoLinkUpPairs: mergeDuoLinkUpPairs(state, run),
    unlocked: [...state.unlocked],
    seen: [...state.seen],
    read: [...state.read],
  };

  const unlockedSet = new Set(next.unlocked);
  const newlyUnlocked: string[] = [];
  for (const beat of STORY_BEATS) {
    if (!unlockedSet.has(beat.id) && checkBeatUnlock(beat.id, next)) {
      unlockedSet.add(beat.id);
      newlyUnlocked.push(beat.id);
    }
  }
  next.unlocked = Array.from(unlockedSet);
  return { next, newlyUnlocked };
}

export function storyBeatBadgeState(state: StoryProgressState, beatId: string): StoryBeatBadge {
  if (!state.unlocked.includes(beatId)) return 'locked';
  if (state.read.includes(beatId)) return 'read';
  if (!state.seen.includes(beatId)) return 'new';
  return 'ready';
}

export function markStoryBeatRead(state: StoryProgressState, beatId: string): StoryProgressState {
  if (!state.unlocked.includes(beatId)) return state;
  const seen = state.seen.includes(beatId) ? state.seen : [...state.seen, beatId];
  const read = state.read.includes(beatId) ? state.read : [...state.read, beatId];
  return { ...state, seen, read };
}

export function markStoryBeatsSeen(state: StoryProgressState, character?: CharacterId): StoryProgressState {
  const ids = character
    ? STORY_BEATS.filter((b) => b.character === character && (b.category ?? 'solo') === 'solo' && state.unlocked.includes(b.id)).map((b) => b.id)
    : state.unlocked;
  const seen = Array.from(new Set([...state.seen, ...ids]));
  return { ...state, seen };
}

export function hasUnseenStoryBeats(state: StoryProgressState, character?: CharacterId): boolean {
  const ids = character
    ? STORY_BEATS.filter((b) => b.character === character && (b.category ?? 'solo') === 'solo' && state.unlocked.includes(b.id)).map((b) => b.id)
    : state.unlocked;
  return ids.some((id) => !state.seen.includes(id));
}

function sanitizeCharMap(raw: unknown): Record<CharacterId, number> {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    neon: Math.max(0, Math.round(Number(obj.neon) || 0)),
    ginger: Math.max(0, Math.round(Number(obj.ginger) || 0)),
    cherry: Math.max(0, Math.round(Number(obj.cherry) || 0)),
    sage: Math.max(0, Math.round(Number(obj.sage) || 0)),
    cadence: Math.max(0, Math.round(Number(obj.cadence) || 0)),
    drifa: Math.max(0, Math.round(Number(obj.drifa) || 0)),
  };
}

export function loadStoryProgress(
  storage: Pick<Storage, 'getItem'> | null = safeStorage(),
): StoryProgressState {
  const empty = createEmptyStoryProgress();
  if (!storage) return empty;
  try {
    const raw = storage.getItem(STORY_STORAGE_KEY);
    if (!raw) return empty;
    const p = JSON.parse(raw) as Partial<StoryProgressState>;
    if (!p || typeof p !== 'object') return empty;
    const validBeatIds = new Set(STORY_BEATS.map((b) => b.id));
    const validTracks = new Set<TrackId>([
      'neon-01',
      'neon-02',
      'neon-03',
      'ginger-01',
      'ginger-02',
      'ginger-03',
      'cherry-01',
      'cherry-02',
      'cherry-03',
      'sage-01',
      'sage-02',
      'sage-03',
      'cadence-01',
      'cadence-02',
      'cadence-03',
      'drifa-01',
      'drifa-02',
      'drifa-03',
    ]);
    return {
      clearsByChar: sanitizeCharMap(p.clearsByChar),
      gradeBPlusByChar: sanitizeCharMap(p.gradeBPlusByChar),
      peakRunsByChar: sanitizeCharMap(p.peakRunsByChar),
      acc85ClearsByChar: sanitizeCharMap(p.acc85ClearsByChar),
      bestComboByChar: sanitizeCharMap(p.bestComboByChar),
      clearedTracks: Array.isArray(p.clearedTracks)
        ? Array.from(new Set(p.clearedTracks.filter((t): t is TrackId => typeof t === 'string' && validTracks.has(t as TrackId))))
        : [],
      duoLinkUps: Math.max(0, Math.round(Number(p.duoLinkUps) || 0)),
    // Saves from before per-pair tracking: a recorded link-up could only have been Neon + Ginger.
    duoLinkUpPairs: Array.from(
      new Set<DuoPairId>([
        ...(Array.isArray(p.duoLinkUpPairs) ? p.duoLinkUpPairs.filter((id): id is DuoPairId => (DUO_PAIR_LIST as string[]).includes(id as string)) : []),
        ...((Math.round(Number(p.duoLinkUps) || 0) >= 1 ? ['neon-ginger'] : []) as DuoPairId[]),
      ]),
    ),
      unlocked: Array.from(
        new Set([
          ...DEFAULT_UNLOCKED_BEATS,
          ...(Array.isArray(p.unlocked) ? p.unlocked.filter((id): id is string => typeof id === 'string' && validBeatIds.has(id)) : []),
        ]),
      ),
      seen: Array.from(
        new Set([
          ...DEFAULT_UNLOCKED_BEATS,
          ...(Array.isArray(p.seen) ? p.seen.filter((id): id is string => typeof id === 'string' && validBeatIds.has(id)) : []),
        ]),
      ),
      read: Array.isArray(p.read)
        ? Array.from(new Set(p.read.filter((id): id is string => typeof id === 'string' && validBeatIds.has(id))))
        : [],
    };
  } catch {
    return empty;
  }
}

export function saveStoryProgress(
  state: StoryProgressState,
  storage: Pick<Storage, 'setItem'> | null = safeStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(STORY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}
