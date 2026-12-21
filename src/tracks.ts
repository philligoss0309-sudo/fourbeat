import type { Accent, TrackId } from './types';
import { hashString, mulberry32 } from './prng';

/**
 * Built-in Instant Play songs: 8 mastered Creator-tier OST MP3s (2 per character).
 * Charts are generated deterministically on each song's own beat grid:
 *   note time = firstBeatOffset + step * (60 / bpm / 4)
 */
export interface Track {
  id: TrackId;
  title: string;
  subtitle: string;
  bpm: number;
  /** Seconds from the start of the audio file to the first grid beat. */
  firstBeatOffset: number;
  /** Length of the audio file in seconds. */
  duration: number;
  /** Relative URL of the mastered MP3 (works at / and /fourbeat/). */
  audioSrc: string;
  accents: Accent[];
  /** Character whose jacket fronts this song card. */
  jacket: 'neon' | 'ginger' | 'cherry' | 'sage';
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
}

export const TRACK_AUDIO_VERSION = 2;

const SPECS: Record<TrackId, FileTrackSpec> = {
  'neon-01': {
    id: 'neon-01',
    title: 'Hyperdrive Neon',
    subtitle: 'Arcade electro rush · Neon',
    bpm: 155.99,
    firstBeatOffset: 0.352,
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
    firstBeatOffset: 0.336,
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
  'ginger-01': {
    id: 'ginger-01',
    title: 'Booty Bounce Blueprint',
    subtitle: 'Southern bounce hip-hop · Ginger',
    bpm: 106,
    firstBeatOffset: 0.534,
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
    firstBeatOffset: 0.147,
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
  'cherry-01': {
    id: 'cherry-01',
    title: 'Midnight Velvet',
    subtitle: 'Dark deep house · Cherry',
    bpm: 122,
    firstBeatOffset: 0.458,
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
    firstBeatOffset: 0.483,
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
  'sage-01': {
    id: 'sage-01',
    title: 'Sunlit Liquid',
    subtitle: 'Liquid jungle DnB · Sage',
    bpm: 166,
    firstBeatOffset: 0.33,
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
    firstBeatOffset: 0.195,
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
};

export const TRACK_LIST: TrackId[] = [
  'neon-01',
  'neon-02',
  'ginger-01',
  'ginger-02',
  'cherry-01',
  'cherry-02',
  'sage-01',
  'sage-02',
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
): Pick<Track, 'id' | 'title' | 'subtitle' | 'bpm' | 'firstBeatOffset' | 'duration' | 'audioSrc' | 'jacket'> {
  const s = SPECS[id];
  return {
    id: s.id,
    title: s.title,
    subtitle: s.subtitle,
    bpm: s.bpm,
    firstBeatOffset: s.firstBeatOffset,
    duration: s.duration,
    audioSrc: s.audioSrc,
    jacket: s.jacket,
  };
}

export function buildTrack(id: TrackId): Track {
  const spec = SPECS[id];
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
    duration: spec.duration,
    audioSrc: spec.audioSrc,
    accents,
    jacket: spec.jacket,
  };
}
