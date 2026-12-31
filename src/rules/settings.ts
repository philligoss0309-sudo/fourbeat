import { lookLanes, normalizeLook, type LookId } from '../looks';
import { normalizeFeel, normalizeShake, type FeelId, type ShakeLevel } from '../stage/feel';
import type { Note } from './types';
import { clampPracticeRate, type PracticeRate } from '../versions/v12';
import {
  DEFAULT_KEYBINDS,
  clampLift,
  clampVolume,
  isHitsoundPreset,
  normalizeKeybinds,
  type HitsoundPreset,
  type ScrollDirection,
} from '../versions/v11';

export type NoteStyle = 'character' | 'classic';
export type LanePaletteId = 'deconflicted' | 'high-contrast' | 'classic';
export type BeatGridMode = 'subtle' | 'bright' | 'off';
export type MissFeedbackMode = 'slate' | 'pulse' | 'off';

export type DuoMode = 'solo' | 'auto' | 'always';

/** Saves from before the three-way choice stored `duoShowcase`: true was Always On, false was Auto. */
function normalizeDuoMode(mode: unknown, legacyShowcase: unknown): DuoMode {
  if (mode === 'solo' || mode === 'auto' || mode === 'always') return mode;
  return legacyShowcase === true ? 'always' : 'auto';
}

export interface VisualSettings {
  compactPlayUi: boolean;
  scrollSpeed: number;
  laneDim: number;
  calmBackground: boolean;
  noteStyle: NoteStyle;
  lanePalette: LanePaletteId;
  beatGrid: BeatGridMode;
  missFeedback: MissFeedbackMode;
  earlyLate: boolean;
  offsetMs: number;
  // v11 additions
  lift: number;
  scrollDirection: ScrollDirection;
  mirror: boolean;
  noFail: boolean;
  focusMode: boolean;
  beatSnap: boolean;
  bluetoothMute: boolean;
  hitsoundPreset: HitsoundPreset;
  musicVolume: number;
  hitsoundVolume: number;
  voiceVolume: number;
  keybinds: [string, string, string, string];
  // v12 additions
  characterStings: boolean;
  showGhost: boolean;
  autoPlay: boolean;
  practiceRate: PracticeRate;
  // v14 additions
  /** Visuals "Duo Choreography": Solo Only | Auto | Always On. */
  duoMode: DuoMode;
  // v15 additions (Part 6: Dancer Opacity 0..1, 0.05 step, default 1.0)
  dancerOpacity: number;
  /** Neon backup dancers and phone charms that light up with the streak. */
  neonCrew: boolean;
  /** Draws as little as possible for weak devices. The player's own Calm Background and crew choices stay as they were. */
  lite: boolean;
  pip: boolean;
  /** Alternate look of the playing screen. */
  look: LookId;
  /** How hits and misses look, sound and shake. Never changes scoring. */
  feel: FeelId;
  /** How far the board moves on hits, misses and swipes. */
  shake: ShakeLevel;
  /** Trial: slightly wider timing windows in single songs. These runs save no records. */
  roomyTiming: boolean;
  // Controls
  /** Short shakes on hits, on phones and controllers that have a motor. */
  haptics: boolean;
  /** A finger that slides into another lane plays it. */
  laneSlide: boolean;
  /** Swipe and Slam notes in single-player songs. */
  swipeNotes: boolean;
  /** Keep hold notes when playing by touch. Off, they become taps. */
  touchHolds: boolean;
  /** Height of the touch pads, as a percentage of the usual height. */
  padSize: number;
  /** Space under the touch pads in px, to lift them toward the thumbs. */
  padRaise: number;
}

export const LANE_PALETTES: Record<LanePaletteId, readonly [string, string, string, string]> = {
  deconflicted: ['#2EE9FF', '#E040FB', '#FFD23F', '#38F2A8'],
  'high-contrast': ['#00F0FF', '#FF66FF', '#FFE600', '#00FF99'],
  classic: ['#ff3d8a', '#2ee9ff', '#d6ff4a', '#b07cff'],
};

export const MISS_SLATE = '#7A8BB0';

/** Base constant scroll speed (px/sec at 1.0x), decoupled from canvas height & difficulty. */
export const BASE_SCROLL_PX_PER_SEC = 440;
export const MIN_SCROLL_SPEED = 0.8;
export const MAX_SCROLL_SPEED = 2.0;

export const DEFAULT_VISUAL_SETTINGS: VisualSettings = {
  compactPlayUi: false,
  scrollSpeed: 1.2,
  laneDim: 35,
  calmBackground: false,
  noteStyle: 'character',
  lanePalette: 'deconflicted',
  beatGrid: 'subtle',
  missFeedback: 'slate',
  earlyLate: false,
  offsetMs: 0,
  lift: 0,
  scrollDirection: 'downscroll',
  mirror: false,
  noFail: false,
  focusMode: false,
  beatSnap: false,
  bluetoothMute: false,
  hitsoundPreset: 'arcade',
  musicVolume: 85,
  hitsoundVolume: 80,
  voiceVolume: 85,
  keybinds: [...DEFAULT_KEYBINDS],
  characterStings: true,
  showGhost: true,
  autoPlay: false,
  practiceRate: 1.0,
  duoMode: 'auto',
  dancerOpacity: 1,
  neonCrew: true,
  lite: false,
  pip: true,
  look: 'stage',
  feel: 'heavy',
  shake: 'full',
  roomyTiming: false,
  haptics: true,
  laneSlide: true,
  swipeNotes: true,
  touchHolds: false,
  padSize: 100,
  padRaise: 0,
};

export const PAD_SIZE_RANGE = [60, 180] as const;
export const PAD_RAISE_RANGE = [0, 120] as const;

export function clampPadSize(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_VISUAL_SETTINGS.padSize;
  return Math.round(Math.max(PAD_SIZE_RANGE[0], Math.min(PAD_SIZE_RANGE[1], value)));
}

export function clampPadRaise(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_VISUAL_SETTINGS.padRaise;
  return Math.round(Math.max(PAD_RAISE_RANGE[0], Math.min(PAD_RAISE_RANGE[1], value)));
}

export function clampScrollSpeed(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_VISUAL_SETTINGS.scrollSpeed;
  const clamped = Math.max(MIN_SCROLL_SPEED, Math.min(MAX_SCROLL_SPEED, value));
  return Math.round(clamped * 10) / 10;
}

export function clampLaneDim(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_VISUAL_SETTINGS.laneDim;
  return Math.round(Math.max(0, Math.min(90, value)));
}

export function clampDancerOpacity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_VISUAL_SETTINGS.dancerOpacity;
  const clamped = Math.max(0, Math.min(1, value));
  return Math.round(clamped * 20) / 20;
}

/**
 * Effective multiplicative idol opacity u per v15 Spec §6.2:
 * Focus Mode overrides to 0 without overwriting the user's saved slider value.
 */
export function effectiveDancerOpacity(dancerOpacity: number, focusMode: boolean): number {
  if (focusMode) return 0;
  return clampDancerOpacity(dancerOpacity);
}

export function clampOffsetMs(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(-200, Math.min(200, value)));
}

export function scrollPxPerSec(scrollSpeed: number): number {
  return BASE_SCROLL_PX_PER_SEC * clampScrollSpeed(scrollSpeed);
}

export function scrollSpeedLabel(scrollSpeed: number): string {
  const s = clampScrollSpeed(scrollSpeed);
  const tag = s <= 0.9 ? 'CHILL' : s <= 1.2 ? 'NORMAL' : s <= 1.6 ? 'FAST' : 'TURBO';
  return `${s.toFixed(1)}× · ${tag}`;
}

export function paletteColors(id: LanePaletteId): readonly [string, string, string, string] {
  return LANE_PALETTES[id] ?? LANE_PALETTES.deconflicted;
}

/** The lane colors in use: the player's palette, or the look's own when the palette is the usual one. */
export function laneColors(visuals: Pick<VisualSettings, 'look' | 'lanePalette'>): readonly [string, string, string, string] {
  return lookLanes(visuals.look, visuals.lanePalette, paletteColors(visuals.lanePalette));
}

/** The settings to draw with: Lite mode leaves out the moving background, the crowd and the neon crew. */
export function drawnVisuals(visuals: VisualSettings): VisualSettings {
  return visuals.lite ? { ...visuals, calmBackground: true, neonCrew: false } : visuals;
}

export function normalizeVisualSettings(raw: unknown): VisualSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const noteStyle: NoteStyle = obj.noteStyle === 'classic' ? 'classic' : 'character';
  const lanePalette: LanePaletteId =
    obj.lanePalette === 'high-contrast' || obj.lanePalette === 'classic' || obj.lanePalette === 'deconflicted'
      ? obj.lanePalette
      : 'deconflicted';
  const beatGrid: BeatGridMode =
    obj.beatGrid === 'bright' || obj.beatGrid === 'off' || obj.beatGrid === 'subtle' ? obj.beatGrid : 'subtle';
  const missFeedback: MissFeedbackMode =
    obj.missFeedback === 'pulse' || obj.missFeedback === 'off' || obj.missFeedback === 'slate'
      ? obj.missFeedback
      : 'slate';
  const scrollDirection: ScrollDirection = obj.scrollDirection === 'upscroll' ? 'upscroll' : 'downscroll';
  const hitsoundPreset: HitsoundPreset = isHitsoundPreset(obj.hitsoundPreset) ? obj.hitsoundPreset : 'arcade';
  return {
    compactPlayUi: obj.compactPlayUi === true,
    scrollSpeed: typeof obj.scrollSpeed === 'number' ? clampScrollSpeed(obj.scrollSpeed) : DEFAULT_VISUAL_SETTINGS.scrollSpeed,
    laneDim: typeof obj.laneDim === 'number' ? clampLaneDim(obj.laneDim) : DEFAULT_VISUAL_SETTINGS.laneDim,
    calmBackground: obj.calmBackground === true,
    noteStyle,
    lanePalette,
    beatGrid,
    missFeedback,
    earlyLate: obj.earlyLate === true,
    offsetMs: typeof obj.offsetMs === 'number' ? clampOffsetMs(obj.offsetMs) : 0,
    lift: typeof obj.lift === 'number' ? clampLift(obj.lift) : 0,
    scrollDirection,
    mirror: obj.mirror === true,
    noFail: obj.noFail === true,
    focusMode: obj.focusMode === true,
    beatSnap: obj.beatSnap === true,
    bluetoothMute: obj.bluetoothMute === true,
    hitsoundPreset,
    musicVolume: typeof obj.musicVolume === 'number' ? clampVolume(obj.musicVolume) : DEFAULT_VISUAL_SETTINGS.musicVolume,
    hitsoundVolume: typeof obj.hitsoundVolume === 'number' ? clampVolume(obj.hitsoundVolume) : DEFAULT_VISUAL_SETTINGS.hitsoundVolume,
    voiceVolume: typeof obj.voiceVolume === 'number' ? clampVolume(obj.voiceVolume) : DEFAULT_VISUAL_SETTINGS.voiceVolume,
    keybinds: normalizeKeybinds(obj.keybinds),
    characterStings: obj.characterStings !== false,
    showGhost: obj.showGhost !== false,
    autoPlay: obj.autoPlay === true,
    practiceRate: clampPracticeRate(obj.practiceRate),
    duoMode: normalizeDuoMode(obj.duoMode, (obj as { duoShowcase?: unknown }).duoShowcase),
    dancerOpacity: typeof obj.dancerOpacity === 'number' ? clampDancerOpacity(obj.dancerOpacity) : DEFAULT_VISUAL_SETTINGS.dancerOpacity,
    neonCrew: obj.neonCrew !== false,
    lite: obj.lite === true,
    pip: obj.pip !== false,
    look: normalizeLook(obj.look),
    feel: normalizeFeel(obj.feel),
    shake: normalizeShake(obj.shake),
    roomyTiming: obj.roomyTiming === true,
    haptics: obj.haptics !== false,
    laneSlide: obj.laneSlide !== false,
    swipeNotes: obj.swipeNotes !== false,
    touchHolds: obj.touchHolds === true,
    padSize: clampPadSize(obj.padSize),
    padRaise: clampPadRaise(obj.padRaise),
  };
}

/**
 * Find simultaneous double-note pairs within the visible window.
 * Notes within 8ms of each other are treated as a chord; returns [leftNote, rightNote] pairs.
 */
export function findDoubleNotePairs(
  notes: readonly Note[],
  firstIdx: number,
  maxTime: number,
  now: number,
): Array<[Note, Note]> {
  const pairs: Array<[Note, Note]> = [];
  const start = Math.max(0, firstIdx);
  let i = start;
  while (i < notes.length) {
    const a = notes[i];
    if (!a || a.time > maxTime) break;
    let j = i + 1;
    const group: Note[] = [];
    if (isNoteVisible(a, now)) group.push(a);
    while (j < notes.length) {
      const b = notes[j];
      if (!b || Math.abs(b.time - a.time) > 0.008) break;
      if (isNoteVisible(b, now)) group.push(b);
      j += 1;
    }
    if (group.length >= 2) {
      group.sort((n1, n2) => n1.lane - n2.lane);
      for (let k = 0; k < group.length - 1; k++) {
        const left = group[k];
        const right = group[k + 1];
        if (left && right && left.lane !== right.lane) pairs.push([left, right]);
      }
    }
    i = j;
  }
  return pairs;
}

function isNoteVisible(note: Note, now: number): boolean {
  if (note.skipped) return false;
  if (!note.judged) return true;
  if (note.judgement !== 'miss') return false;
  const age = note.judgedAt ? (now - note.judgedAt) / 1000 : 0;
  return age <= 0.18;
}

export function formatTimeMMSS(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
