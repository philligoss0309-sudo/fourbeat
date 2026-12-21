import type { Accent, TrackId } from './types';
import { hashString, mulberry32 } from './prng';

/**
 * Built-in Instant Play songs: mastered MP3 demos played through Web Audio.
 * Charts are generated on each song's own beat grid:
 *   note time = firstBeatOffset + step * (60 / bpm / 4)
 * Track ids stay 'atrial' | 'night' | 'overdrive' so saved preferences keep working.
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

export const TRACK_AUDIO_VERSION = 1;

const SPECS: Record<TrackId, FileTrackSpec> = {
  atrial: {
    id: 'atrial',
    title: 'Arcade Afterglow',
    subtitle: 'Melodic breakbeat \u00b7 Neon',
    bpm: 135,
    firstBeatOffset: 0.195,
    duration: 60.029,
    audioSrc: `./audio/tracks/arcade-afterglow.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'neon',
    style: 'breakbeat',
    // Full groove, a quieter breakdown from ~28.6s to ~42.9s, groove returns, outro from ~57s.
    sections: [
      { from: 0, style: 'groove' },
      { from: 256, style: 'breakdown' },
      { from: 384, style: 'groove' },
    ],
    endStep: 512,
  },
  night: {
    id: 'night',
    title: 'Peach Fuzz Rally',
    subtitle: 'Rally funk \u00b7 Ginger',
    bpm: 128,
    firstBeatOffset: 0.326,
    duration: 60.029,
    audioSrc: `./audio/tracks/peach-fuzz-rally.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'ginger',
    style: 'rally',
    sections: [{ from: 0, style: 'groove' }],
    endStep: 496,
  },
  overdrive: {
    id: 'overdrive',
    title: 'Zero-G Ginga',
    subtitle: 'Liquid jungle \u00b7 Sage',
    bpm: 167.99,
    firstBeatOffset: 0.226,
    duration: 60.029,
    audioSrc: `./audio/tracks/zero-g-ginga.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'sage',
    style: 'jungle',
    // Atmospheric intro (0-10s) stays sparse; the main beat locks in at ~11.66s (step 128),
    // a breakdown around 34.5-42.9s, the drop returns, and the outro starts ~57.4s.
    sections: [
      { from: 0, style: 'sparse' },
      { from: 128, style: 'drive' },
      { from: 384, style: 'breakdown' },
      { from: 480, style: 'drive' },
    ],
    endStep: 640,
  },
  flashbulb: {
    id: 'flashbulb',
    title: 'Flashbulb Encore',
    subtitle: 'Disco house \u00b7 Cherry',
    bpm: 125,
    firstBeatOffset: 0.208,
    duration: 60.029,
    audioSrc: `./audio/tracks/flashbulb-encore.mp3?v=${TRACK_AUDIO_VERSION}`,
    jacket: 'cherry',
    style: 'disco',
    // Full groove 0.21-13.17s, a ~2s spotlight dip 13.2-15.5s (steps 108-127, charted thin),
    // full groove again from 15.5s, outro from ~55.8s (step 464).
    sections: [
      { from: 0, style: 'groove' },
      { from: 108, style: 'breakdown' },
      { from: 128, style: 'groove' },
    ],
    endStep: 464,
  },
};

export const TRACK_LIST: TrackId[] = ['atrial', 'night', 'overdrive', 'flashbulb'];

export function gridTime(bpm: number, firstBeatOffset: number, step: number): number {
  return firstBeatOffset + (step * 60) / bpm / 4;
}

type Hit = { step: number; kind: Accent['kind']; strong: boolean };

function barPattern(style: FileTrackSpec['style'], section: Section['style'], bar: number, rand: () => number): Hit[] {
  const hits: Hit[] = [];
  const add = (step: number, kind: Accent['kind'], strong: boolean) => hits.push({ step, kind, strong });
  const fill = bar % 4 === 3;

  if (section === 'sparse') {
    // Atmospheric intro: one soft pulse per beat on the grid, nothing busy.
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
    // Disco house: four-on-the-floor kick, clap on 2 and 4, off-beat open hats, octave bass.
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
    // Jungle / drum & bass: kick on 1, snare on 2 and 4, syncopated kick, rolling hats.
    add(0, 'kick', true);
    add(10, 'kick', true);
    if (bar % 2 === 1) add(6, 'kick', false);
    for (const step of [4, 12]) {
      add(step, 'snare', true);
      add(step, 'hat', true); // snare + hat stack, so Hard can place two-lane hits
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
  const rand = mulberry32(hashString(`${id}|demo-chart-v1`));
  const accents: Accent[] = [];
  const totalSteps = Math.floor(((spec.duration - spec.firstBeatOffset) * spec.bpm * 4) / 60);
  const last = Math.min(spec.endStep, totalSteps - 2);
  // Leave the first bar free so the opening notes scroll in naturally.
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
