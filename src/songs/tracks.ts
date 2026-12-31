import type { Accent, TrackId, VocalChartDifficulty } from '../rules/types';
import { hashString, mulberry32 } from '../rules/prng';

/**
 * Built-in Instant Play songs:
 * - 8 mastered Creator-tier instrumental OST MP3s (2 per character, precached in SW SHELL)
 * - 4 flagship v15 Creator-tier Vocal OST Anthems (1 per character, lazy-loaded & excluded from SW SHELL)
 *
 * Charts are generated deterministically on each song's own beat grid:
 *   note time = firstBeatOffset + step * (60 / bpm / 4)
 * Vocal anthems also ship pre-authored 4-difficulty chart JSONs (easy/normal/hard/expert).
 */
export interface VocalChartSummary {
  noteCount: number;
  holdCount: number;
  nps: number;
}

export interface Track {
  id: TrackId;
  title: string;
  subtitle: string;
  bpm: number;
  /** Seconds from the start of the audio file to the first grid beat. */
  firstBeatOffset: number;
  /** Seconds to a real beat 1 of a bar, near the start and sometimes just before it. The grid above can start on any beat, or half a beat out: use this for bars and beats. */
  barOffset: number;
  /** Length of the audio file in seconds. */
  duration: number;
  /** Relative URL of the mastered MP3 (works at / and /fourbeat/). */
  audioSrc: string;
  accents: Accent[];
  /** Character whose jacket fronts this song card. */
  jacket: 'neon' | 'ginger' | 'cherry' | 'sage' | 'cadence' | 'drifa';
  /** True for the 4 v15 flagship vocal anthems. */
  vocal?: boolean;
  /** True when audio is lazy-loaded on select/play and excluded from SW SHELL precache. */
  lazyAudio?: boolean;
  /** Optional [startSec, endSec] chorus preview window. */
  chorusPreview?: readonly [number, number];
  /** Optional relative URL of pre-authored 4-difficulty chart JSON. */
  chartSrc?: string;
  /** Summary metadata for all 4 difficulties on vocal anthems. */
  vocalCharts?: Record<VocalChartDifficulty, VocalChartSummary>;
}

interface Section {
  /** First 16th step of the section (0 = first grid beat). */
  from: number;
  style: 'groove' | 'sparse' | 'breakdown' | 'drive';
}

interface FileTrackSpec {
  id: TrackId;
  title: string;
  subtitle: string;
  bpm: number;
  firstBeatOffset: number;
  duration: number;
  audioSrc: string;
  jacket: Track['jacket'];
  style: 'breakbeat' | 'rally' | 'jungle' | 'disco';
  sections: Section[];
  /** Steps at or after this are the outro: no new notes. */
  endStep: number;
  vocal?: boolean;
  lazyAudio?: boolean;
  chorusPreview?: readonly [number, number];
  chartSrc?: string;
  vocalCharts?: Record<VocalChartDifficulty, VocalChartSummary>;
}

export const TRACK_AUDIO_VERSION = 2;
export const VOCAL_TRACK_AUDIO_VERSION = 1;
/** Raise it when any built-in chart changes: browsers fetch the files again, and old bests stay beatable. */
export const CHART_VERSION = 6;

const SPECS: Record<TrackId, FileTrackSpec> = {
  'neon-01': {
    id: 'neon-01',
    title: 'Hyperdrive Neon',
    subtitle: 'Arcade electro rush · Neon',
    bpm: 155.99,
    firstBeatOffset: 0.384,
    duration: 90.044,
    audioSrc: `./audio/tracks/neon-01-hyperdrive-neon.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'neon',
    style: 'breakbeat',
    sections: [
      { from: 0, style: 'groove' },
      { from: 256, style: 'drive' },
      { from: 512, style: 'breakdown' },
      { from: 608, style: 'drive' },
    ],
    endStep: 880,
  },
  'neon-02': {
    id: 'neon-02',
    title: 'Overclocked Rush',
    subtitle: 'Speed-breakbeat rave · Neon',
    bpm: 163.99,
    firstBeatOffset: 0.368,
    duration: 90.044,
    audioSrc: `./audio/tracks/neon-02-overclocked-rush.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'neon',
    style: 'breakbeat',
    sections: [
      { from: 0, style: 'groove' },
      { from: 288, style: 'drive' },
      { from: 576, style: 'breakdown' },
      { from: 656, style: 'drive' },
    ],
    endStep: 928,
  },
  'neon-03': {
    id: 'neon-03',
    title: 'Electric Encore',
    subtitle: 'Vocal K-Pop / hyperpop anthem · Neon',
    bpm: 152,
    firstBeatOffset: 0.179,
    duration: 81.424,
    audioSrc: `./audio/tracks/neon-03-electric-encore.mp3?v=${VOCAL_TRACK_AUDIO_VERSION}`,
    jacket: 'neon',
    style: 'breakbeat',
    sections: [
      { from: 0, style: 'groove' },
      { from: 224, style: 'drive' },
      { from: 448, style: 'breakdown' },
      { from: 528, style: 'drive' },
    ],
    endStep: 792,
    vocal: true,
    lazyAudio: true,
    chorusPreview: [41.199, 53.83],
    chartSrc: `./charts/neon-03.json?v=${CHART_VERSION}`,
    vocalCharts: {
      easy: { noteCount: 95, holdCount: 9, nps: 1.25 },
      normal: { noteCount: 195, holdCount: 13, nps: 2.56 },
      hard: { noteCount: 309, holdCount: 9, nps: 4.08 },
      expert: { noteCount: 441, holdCount: 16, nps: 5.79 },
    },
  },
  'ginger-01': {
    id: 'ginger-01',
    title: 'Booty Bounce Blueprint',
    subtitle: 'Southern bounce hip-hop · Ginger',
    bpm: 106,
    firstBeatOffset: 0.569,
    duration: 89.992,
    audioSrc: `./audio/tracks/ginger-01-booty-bounce-blueprint.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'ginger',
    style: 'rally',
    sections: [
      { from: 0, style: 'groove' },
      { from: 192, style: 'drive' },
      { from: 384, style: 'groove' },
    ],
    endStep: 592,
  },
  'ginger-02': {
    id: 'ginger-02',
    title: 'Subwoofer Rodeo',
    subtitle: 'Dirty South bass bounce · Ginger',
    bpm: 128,
    firstBeatOffset: 0.183,
    duration: 82.73,
    audioSrc: `./audio/tracks/ginger-02-subwoofer-rodeo.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'ginger',
    style: 'rally',
    sections: [
      { from: 0, style: 'groove' },
      { from: 256, style: 'drive' },
      { from: 448, style: 'breakdown' },
      { from: 512, style: 'drive' },
    ],
    endStep: 656,
  },
  'ginger-03': {
    id: 'ginger-03',
    title: 'Bounce Queen',
    subtitle: 'Vocal down-south bounce anthem · Ginger',
    bpm: 108,
    firstBeatOffset: 0.56,
    duration: 82.051,
    audioSrc: `./audio/tracks/ginger-03-bounce-queen.mp3?v=${VOCAL_TRACK_AUDIO_VERSION}`,
    jacket: 'ginger',
    style: 'rally',
    sections: [
      { from: 0, style: 'groove' },
      { from: 192, style: 'drive' },
      { from: 384, style: 'groove' },
    ],
    endStep: 560,
    vocal: true,
    lazyAudio: true,
    chorusPreview: [18.303, 36.08],
    chartSrc: `./charts/ginger-03.json?v=${CHART_VERSION}`,
    vocalCharts: {
      easy: { noteCount: 104, holdCount: 10, nps: 1.33 },
      normal: { noteCount: 176, holdCount: 16, nps: 2.25 },
      hard: { noteCount: 275, holdCount: 16, nps: 3.51 },
      expert: { noteCount: 370, holdCount: 18, nps: 4.72 },
    },
  },
  'cherry-01': {
    id: 'cherry-01',
    title: 'Midnight Velvet',
    subtitle: 'Dark deep house · Cherry',
    bpm: 122,
    firstBeatOffset: 0.495,
    duration: 90.044,
    audioSrc: `./audio/tracks/cherry-01-midnight-velvet.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'cherry',
    style: 'disco',
    sections: [
      { from: 0, style: 'groove' },
      { from: 256, style: 'drive' },
      { from: 448, style: 'breakdown' },
      { from: 512, style: 'groove' },
    ],
    endStep: 688,
  },
  'cherry-02': {
    id: 'cherry-02',
    title: 'Crimson Afterhours',
    subtitle: 'Dark nu-disco club · Cherry',
    bpm: 116,
    firstBeatOffset: 0.52,
    duration: 90.044,
    audioSrc: `./audio/tracks/cherry-02-crimson-afterhours.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'cherry',
    style: 'disco',
    sections: [
      { from: 0, style: 'groove' },
      { from: 256, style: 'drive' },
      { from: 448, style: 'breakdown' },
      { from: 512, style: 'drive' },
    ],
    endStep: 656,
  },
  'cherry-03': {
    id: 'cherry-03',
    title: 'Beso de Fuego',
    subtitle: 'Vocal Spanish salsa-house club · Cherry',
    bpm: 124,
    firstBeatOffset: 0.41,
    duration: 81.711,
    audioSrc: `./audio/tracks/cherry-03-beso-de-fuego.mp3?v=${VOCAL_TRACK_AUDIO_VERSION}`,
    jacket: 'cherry',
    style: 'disco',
    sections: [
      { from: 0, style: 'groove' },
      { from: 224, style: 'drive' },
      { from: 416, style: 'breakdown' },
      { from: 480, style: 'drive' },
    ],
    endStep: 640,
    vocal: true,
    lazyAudio: true,
    chorusPreview: [19.734, 35.218],
    chartSrc: `./charts/cherry-03.json?v=${CHART_VERSION}`,
    vocalCharts: {
      easy: { noteCount: 72, holdCount: 6, nps: 1.09 },
      normal: { noteCount: 171, holdCount: 12, nps: 2.63 },
      hard: { noteCount: 260, holdCount: 15, nps: 3.98 },
      expert: { noteCount: 363, holdCount: 19, nps: 5.56 },
    },
  },
  'sage-01': {
    id: 'sage-01',
    title: 'Sunlit Liquid',
    subtitle: 'Liquid jungle DnB · Sage',
    bpm: 166,
    firstBeatOffset: 0.365,
    duration: 90.044,
    audioSrc: `./audio/tracks/sage-01-sunlit-liquid.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'sage',
    style: 'jungle',
    sections: [
      { from: 0, style: 'sparse' },
      { from: 128, style: 'drive' },
      { from: 512, style: 'breakdown' },
      { from: 608, style: 'drive' },
    ],
    endStep: 944,
  },
  'sage-02': {
    id: 'sage-02',
    title: 'Barefoot Drift',
    subtitle: 'Chill UK garage · Sage',
    bpm: 132,
    firstBeatOffset: 0.231,
    duration: 90.044,
    audioSrc: `./audio/tracks/sage-02-barefoot-drift.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'sage',
    style: 'jungle',
    sections: [
      { from: 0, style: 'groove' },
      { from: 256, style: 'drive' },
      { from: 480, style: 'breakdown' },
      { from: 544, style: 'groove' },
    ],
    endStep: 752,
  },
  'sage-03': {
    id: 'sage-03',
    title: 'Floating Free',
    subtitle: 'Vocal sunlit liquid DnB groove · Sage',
    bpm: 164,
    firstBeatOffset: 0.372,
    duration: 82.051,
    audioSrc: `./audio/tracks/sage-03-floating-free.mp3?v=${VOCAL_TRACK_AUDIO_VERSION}`,
    jacket: 'sage',
    style: 'jungle',
    sections: [
      { from: 0, style: 'sparse' },
      { from: 128, style: 'drive' },
      { from: 480, style: 'breakdown' },
      { from: 560, style: 'drive' },
    ],
    endStep: 864,
    vocal: true,
    lazyAudio: true,
    chorusPreview: [19.362, 31.069],
    chartSrc: `./charts/sage-03.json?v=${CHART_VERSION}`,
    vocalCharts: {
      easy: { noteCount: 86, holdCount: 9, nps: 1.12 },
      normal: { noteCount: 178, holdCount: 15, nps: 2.34 },
      hard: { noteCount: 272, holdCount: 17, nps: 3.57 },
      expert: { noteCount: 390, holdCount: 22, nps: 5.05 },
    },
  },
  // Title locked. Machine-made chart, not playtested; BPM and offset are estimates.
  'cadence-01': {
    id: 'cadence-01',
    title: 'Ring the Bell',
    subtitle: 'Vocal pop-punk walkout anthem · Cadence',
    bpm: 171.18,
    firstBeatOffset: 0.189,
    duration: 99.79,
    audioSrc: `./audio/tracks/cadence-01-ring-the-bell.mp3?v=${VOCAL_TRACK_AUDIO_VERSION}`,
    jacket: 'cadence',
    style: 'breakbeat',
    // Only used if the chart JSON cannot be fetched.
    sections: [{ from: 0, style: 'groove' }],
    endStep: 1104,
    vocal: true,
    lazyAudio: true,
    chorusPreview: [34.459, 45.677],
    chartSrc: `./charts/cadence-01.json?v=${CHART_VERSION}`,
    vocalCharts: {
      easy: { noteCount: 117, holdCount: 12, nps: 1.36 },
      normal: { noteCount: 199, holdCount: 19, nps: 2.3 },
      hard: { noteCount: 355, holdCount: 17, nps: 4.1 },
      expert: { noteCount: 506, holdCount: 26, nps: 5.82 },
    },
  },
  // Title locked. Machine-made chart, not playtested; BPM and offset are estimates.
  'cadence-02': {
    id: 'cadence-02',
    title: 'Round Three',
    subtitle: 'Pop-punk fight round · Cadence',
    bpm: 178.0,
    firstBeatOffset: 0.172,
    duration: 90.04,
    audioSrc: `./audio/tracks/cadence-02-round-three.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'cadence',
    style: 'breakbeat',
    // Only used if the chart JSON cannot be fetched.
    sections: [{ from: 0, style: 'groove' }],
    endStep: 1034,
    chorusPreview: [54.071, 64.857],
    chartSrc: `./charts/cadence-02.json?v=${CHART_VERSION}`,
    vocalCharts: {
      easy: { noteCount: 120, holdCount: 12, nps: 1.42 },
      normal: { noteCount: 188, holdCount: 18, nps: 2.22 },
      hard: { noteCount: 388, holdCount: 15, nps: 4.6 },
      expert: { noteCount: 445, holdCount: 25, nps: 5.25 },
    },
  },
  // Title locked. Machine-made chart, not playtested; BPM and offset are estimates.
  'cadence-03': {
    id: 'cadence-03',
    title: 'Split Decision',
    subtitle: 'Pop-punk half-time swagger · Cadence',
    bpm: 172.0,
    firstBeatOffset: 0.351,
    duration: 90.04,
    audioSrc: `./audio/tracks/cadence-03-split-decision.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'cadence',
    style: 'breakbeat',
    // Only used if the chart JSON cannot be fetched.
    sections: [{ from: 0, style: 'groove' }],
    endStep: 996,
    chorusPreview: [56.132, 67.295],
    chartSrc: `./charts/cadence-03.json?v=${CHART_VERSION}`,
    vocalCharts: {
      easy: { noteCount: 120, holdCount: 12, nps: 1.41 },
      normal: { noteCount: 199, holdCount: 17, nps: 2.36 },
      hard: { noteCount: 373, holdCount: 15, nps: 4.36 },
      expert: { noteCount: 513, holdCount: 26, nps: 5.97 },
    },
  },
  // Working title. Machine-made chart, not playtested; BPM and offset are estimates.
  'drifa-01': {
    id: 'drifa-01',
    title: 'Glacier Crown',
    subtitle: 'Melodic death metal frost march · Drífa',
    bpm: 152.0,
    firstBeatOffset: 0.181,
    duration: 99.19,
    audioSrc: `./audio/tracks/drifa-01-glacier-crown.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'drifa',
    style: 'breakbeat',
    // Only used if the chart JSON cannot be fetched.
    sections: [{ from: 0, style: 'groove' }],
    endStep: 968,
    vocal: true,
    lazyAudio: true,
    chorusPreview: [25.411, 37.411],
    chartSrc: `./charts/drifa-01.json?v=${CHART_VERSION}`,
    vocalCharts: {
      easy: { noteCount: 121, holdCount: 12, nps: 1.27 },
      normal: { noteCount: 212, holdCount: 19, nps: 2.21 },
      hard: { noteCount: 412, holdCount: 21, nps: 4.29 },
      expert: { noteCount: 535, holdCount: 28, nps: 5.57 },
    },
  },
  // Working title. Machine-made chart, not playtested; BPM and offset are estimates.
  'drifa-02': {
    id: 'drifa-02',
    title: 'Black Ice Procession',
    subtitle: 'Slow death metal procession · Drífa',
    bpm: 87.99,
    firstBeatOffset: 0.686,
    duration: 99.19,
    audioSrc: `./audio/tracks/drifa-02-black-ice-procession.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'drifa',
    style: 'breakbeat',
    // Only used if the chart JSON cannot be fetched.
    sections: [{ from: 0, style: 'groove' }],
    endStep: 560,
    vocal: true,
    lazyAudio: true,
    chorusPreview: [44.296, 56.296],
    chartSrc: `./charts/drifa-02.json?v=${CHART_VERSION}`,
    vocalCharts: {
      easy: { noteCount: 96, holdCount: 9, nps: 1.01 },
      normal: { noteCount: 209, holdCount: 15, nps: 2.24 },
      hard: { noteCount: 292, holdCount: 17, nps: 3.04 },
      expert: { noteCount: 459, holdCount: 19, nps: 4.77 },
    },
  },
  // Working title. Machine-made chart, not playtested; BPM and offset are estimates.
  'drifa-03': {
    id: 'drifa-03',
    title: 'Whiteout',
    subtitle: 'Fast death metal blizzard · Drífa',
    bpm: 196.0,
    firstBeatOffset: 0.308,
    duration: 92.5,
    audioSrc: `./audio/tracks/drifa-03-whiteout.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'drifa',
    style: 'breakbeat',
    // Only used if the chart JSON cannot be fetched.
    sections: [{ from: 0, style: 'groove' }],
    endStep: 1160,
    vocal: true,
    lazyAudio: true,
    chorusPreview: [45.582, 57.582],
    chartSrc: `./charts/drifa-03.json?v=${CHART_VERSION}`,
    vocalCharts: {
      easy: { noteCount: 137, holdCount: 13, nps: 1.54 },
      normal: { noteCount: 205, holdCount: 20, nps: 2.29 },
      hard: { noteCount: 382, holdCount: 23, nps: 4.24 },
      expert: { noteCount: 477, holdCount: 27, nps: 5.29 },
    },
  },
};

export const TRACK_LIST: TrackId[] = [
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
];

const LEGACY_TRACK_MAP: Record<string, TrackId> = {
  atrial: 'neon-01',
  night: 'ginger-01',
  overdrive: 'sage-01',
  flashbulb: 'cherry-01',
};

export function isTrackId(value: unknown): value is TrackId {
  return typeof value === 'string' && value in SPECS;
}

export function normalizeTrackId(value: unknown): TrackId {
  if (isTrackId(value)) return value;
  if (typeof value === 'string' && value in LEGACY_TRACK_MAP) {
    return LEGACY_TRACK_MAP[value] as TrackId;
  }
  return 'neon-01';
}

/** Songs the player added. They play like any other, but are not part of the shipped list, Tour or versus. */
const OWN = new Map<string, Track>();
export function setOwnTracks(tracks: Track[]): void {
  OWN.clear();
  for (const track of tracks) OWN.set(track.id, track);
}

/**
 * Beats from the chart grid's start to a real beat 1, found from chord changes and a beat tracker
 * (`scripts/charts/bars.json`, in 16th steps). The charts keep counting from `firstBeatOffset`.
 */
export const BAR_BEATS: Readonly<Partial<Record<TrackId, number>>> = {
  'neon-01': 3, 'neon-02': 3, 'neon-03': 2, 'ginger-01': 3, 'ginger-02': 0, 'ginger-03': 3,
  'cherry-01': 3, 'cherry-02': 3, 'cherry-03': 2.5, 'sage-01': 3, 'sage-02': 3.5, 'sage-03': 3,
  'cadence-01': 3, 'cadence-02': 3.5, 'cadence-03': 3, 'drifa-01': 0, 'drifa-02': 1, 'drifa-03': 1,
};

/** The beat 1 nearest the start of the file. It can lie before it, when a song opens partway through a bar. */
export function barStart(bpm: number, firstBeatOffset: number, beats: number): number {
  const beat = 60 / bpm;
  const at = firstBeatOffset + beats * beat;
  return at > beat / 2 ? at - 4 * beat : at;
}
const specOf = (id: TrackId): FileTrackSpec => SPECS[id] ?? SPECS['neon-01'];

export function gridTime(bpm: number, firstBeatOffset: number, step: number): number {
  return firstBeatOffset + (step * 60) / bpm / 4;
}

type Hit = { step: number; kind: Accent['kind']; strong: boolean };

function barPattern(style: FileTrackSpec['style'], section: Section['style'], bar: number, rand: () => number): Hit[] {
  const hits: Hit[] = [];
  const add = (step: number, kind: Accent['kind'], strong: boolean) => hits.push({ step, kind, strong });
  const fill = bar % 4 === 3;

  if (section === 'sparse') {
    for (const step of [0, 4, 8, 12]) add(step, 'kick', step === 0 || step === 8);
    return hits;
  }
  if (section === 'breakdown') {
    for (const step of [0, 8]) add(step, 'kick', true);
    add(12, 'snare', bar % 2 === 1);
    if (bar % 2 === 1) add(4, 'hat', true);
    return hits;
  }

  if (style === 'breakbeat') {
    for (const step of [0, 10]) add(step, 'kick', true);
    if (bar % 2 === 1) add(6, 'kick', false);
    for (const step of [4, 12]) add(step, 'snare', true);
    for (const step of [2, 6, 8, 14]) add(step, 'hat', true);
    add(0, 'bass', true);
    add(11, 'bass', false);
    if (bar % 2 === 0) add(7, 'lead', true);
    if (fill) add(15, 'snare', false);
  } else if (style === 'disco') {
    for (const step of [0, 4, 8, 12]) add(step, 'kick', true);
    for (const step of [4, 12]) add(step, 'snare', true);
    for (const step of [2, 6, 10, 14]) add(step, 'hat', step === 6 || step === 14);
    add(0, 'bass', true);
    add(6, 'bass', false);
    add(10, 'bass', false);
    if (bar % 2 === 1) add(11, 'lead', true);
    if (fill) add(15, 'snare', false);
  } else if (style === 'rally') {
    for (const step of [0, 8]) add(step, 'kick', true);
    add(10, 'kick', false);
    for (const step of [4, 12]) add(step, 'snare', true);
    for (const step of [2, 6, 14]) add(step, 'hat', true);
    add(3, 'bass', true);
    add(11, 'bass', rand() < 0.7);
    if (fill) add(15, 'hat', false);
  } else {
    add(0, 'kick', true);
    add(10, 'kick', true);
    if (bar % 2 === 1) add(6, 'kick', false);
    for (const step of [4, 12]) {
      add(step, 'snare', true);
      add(step, 'hat', true);
    }
    for (const step of [2, 7, 11, 14]) add(step, 'hat', step === 2 || step === 14);
    add(0, 'bass', true);
    add(8, 'bass', false);
    if (bar % 2 === 0) add(13, 'lead', false);
    if (fill) add(15, 'snare', false);
  }
  return hits;
}

function sectionAt(sections: Section[], step: number): Section {
  let current = sections[0] as Section;
  for (const section of sections) if (step >= section.from) current = section;
  return current;
}

export function trackMeta(
  id: TrackId,
): Pick<
  Track,
  | 'id'
  | 'title'
  | 'subtitle'
  | 'bpm'
  | 'firstBeatOffset'
  | 'barOffset'
  | 'duration'
  | 'audioSrc'
  | 'jacket'
  | 'vocal'
  | 'lazyAudio'
  | 'chorusPreview'
  | 'chartSrc'
  | 'vocalCharts'
> {
  const s = OWN.get(id) ?? specOf(id);
  return {
    id: s.id,
    title: s.title,
    subtitle: s.subtitle,
    bpm: s.bpm,
    firstBeatOffset: s.firstBeatOffset,
    barOffset: 'barOffset' in s ? s.barOffset : barStart(s.bpm, s.firstBeatOffset, BAR_BEATS[s.id] ?? 0),
    duration: s.duration,
    audioSrc: s.audioSrc,
    jacket: s.jacket,
    vocal: s.vocal,
    lazyAudio: s.lazyAudio,
    chorusPreview: s.chorusPreview,
    chartSrc: s.chartSrc,
    vocalCharts: s.vocalCharts,
  };
}

export function buildTrack(id: TrackId): Track {
  const own = OWN.get(id);
  if (own) return own;
  const spec = specOf(id);
  const rand = mulberry32(hashString(`${id}|ost-v13-chart-v1`));
  const accents: Accent[] = [];
  const totalSteps = Math.floor(((spec.duration - spec.firstBeatOffset) * spec.bpm * 4) / 60);
  const last = Math.min(spec.endStep, totalSteps - 2);
  for (let step = 16; step < last; step++) {
    const origin = step % 16;
    const bar = Math.floor(step / 16);
    const section = sectionAt(spec.sections, step);
    const pattern = barPattern(spec.style, section.style, bar, rand);
    for (const hit of pattern) {
      if (hit.step !== origin) continue;
      accents.push({ time: gridTime(spec.bpm, spec.firstBeatOffset, step), kind: hit.kind, strong: hit.strong });
    }
  }
  accents.sort((a, b) => a.time - b.time);
  return {
    id: spec.id,
    title: spec.title,
    subtitle: spec.subtitle,
    bpm: spec.bpm,
    firstBeatOffset: spec.firstBeatOffset,
    barOffset: barStart(spec.bpm, spec.firstBeatOffset, BAR_BEATS[spec.id] ?? 0),
    duration: spec.duration,
    audioSrc: spec.audioSrc,
    accents,
    jacket: spec.jacket,
    vocal: spec.vocal,
    lazyAudio: spec.lazyAudio,
    chorusPreview: spec.chorusPreview,
    chartSrc: spec.chartSrc,
    vocalCharts: spec.vocalCharts,
  };
}
