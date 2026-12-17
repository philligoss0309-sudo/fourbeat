import { stepTime } from './time';
import type { Accent, MusicEvent, TrackId } from './types';

export interface Track {
  id: TrackId;
  title: string;
  subtitle: string;
  bpm: number;
  duration: number;
  events: MusicEvent[];
  accents: Accent[];
}

interface Chord {
  root: number;
  third: number;
}

interface BassHit {
  step: number;
  add: number | 'third';
  strong: boolean;
}

interface TrackSpec {
  id: TrackId;
  title: string;
  subtitle: string;
  bpm: number;
  loops: number;
  bright: boolean;
  bassRoot: number;
  leadRoot: number;
  kick: string[];
  snare: string[];
  hat: string[];
  chords: Chord[];
  bass: BassHit[];
  lead: Array<Array<[number, number]>>;
}

const HOUSE_BASS: BassHit[] = [
  { step: 0, add: 0, strong: true },
  { step: 3, add: 12, strong: false },
  { step: 7, add: 7, strong: false },
  { step: 8, add: 0, strong: true },
  { step: 10, add: 'third', strong: true },
  { step: 14, add: 12, strong: false },
];

const PULSE_BASS: BassHit[] = [
  { step: 0, add: 0, strong: true },
  { step: 3, add: 12, strong: false },
  { step: 8, add: 0, strong: true },
  { step: 10, add: 'third', strong: true },
  { step: 14, add: 7, strong: false },
];

const GALLOP_BASS: BassHit[] = [
  { step: 0, add: 0, strong: true },
  { step: 2, add: 0, strong: false },
  { step: 3, add: 12, strong: false },
  { step: 8, add: 0, strong: true },
  { step: 10, add: 7, strong: true },
  { step: 11, add: 12, strong: false },
];

function row(chars: string): string {
  if (chars.length !== 16) throw new Error(`Drum row must be 16 steps, got ${chars.length}: ${chars}`);
  return chars;
}

const ATRIAL: TrackSpec = {
  id: 'atrial',
  title: 'Atrial Pulse',
  subtitle: 'Heartbeat groove',
  bpm: 112,
  loops: 4,
  bright: false,
  bassRoot: 45,
  leadRoot: 69,
  kick: [
    row('K..k....K..k....'),
    row('K..k....K..k....'),
    row('K..k....K..k....'),
    row('K..k....K..k....'),
    row('K..k....K..k....'),
    row('K..k....K..k....'),
    row('K..k....K..k....'),
    row('K..k....K..k..kk'),
  ],
  snare: [
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......SssS'),
  ],
  hat: [
    row('..H.H.H...H.H.H.'),
    row('..H.H.H...H.H.O.'),
    row('..H.H.H...H.H.H.'),
    row('..H.H.H...H.H.H.'),
    row('..H......H......'),
    row('..H.H.H...H.H.H.'),
    row('..H.H.H...H.H.H.'),
    row('..H.H.H...H.H.O.'),
  ],
  chords: [
    { root: 0, third: 3 },
    { root: 0, third: 3 },
    { root: -4, third: 4 },
    { root: -2, third: 4 },
    { root: 0, third: 3 },
    { root: 0, third: 3 },
    { root: -5, third: 3 },
    { root: -2, third: 4 },
  ],
  bass: PULSE_BASS,
  lead: [
    [[0, 0], [4, 3], [8, 7], [12, 10]],
    [[0, 8], [4, 7], [8, 3], [12, 0]],
    [],
    [[4, 7], [8, 10], [12, 12], [14, 10]],
    [[0, 0], [4, 3], [8, 7], [12, 10]],
    [[0, 12], [4, 10], [8, 8], [12, 7]],
    [],
    [[0, 7], [4, 3], [8, 2], [12, 0]],
  ],
};

const NIGHT: TrackSpec = {
  id: 'night',
  title: 'Night Shift',
  subtitle: 'After-hours house',
  bpm: 128,
  loops: 5,
  bright: false,
  bassRoot: 38,
  leadRoot: 62,
  kick: Array.from({ length: 8 }, () => row('K...K...K...K...')),
  snare: [
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......SssS'),
  ],
  hat: [
    row('..H.H.H...H.H.H.'),
    row('..H...H...H...O.'),
    row('..H.H.H...H.H.H.'),
    row('..H...H...H...H.'),
    row('......H.........'),
    row('..H.H.H...H.H.H.'),
    row('..H...H...H...H.'),
    row('..H...H...H.hhhh'),
  ],
  chords: [
    { root: 0, third: 3 },
    { root: -4, third: 4 },
    { root: 3, third: 4 },
    { root: -2, third: 4 },
    { root: 0, third: 3 },
    { root: -4, third: 4 },
    { root: 3, third: 4 },
    { root: -2, third: 4 },
  ],
  bass: HOUSE_BASS,
  lead: [
    [[0, 7], [4, 10], [8, 12], [12, 7]],
    [[0, 5], [4, 3], [8, 0], [12, 0]],
    [[4, 7], [8, 3], [12, 7]],
    [[0, 12], [4, 10], [8, 7], [12, 3]],
    [[0, 7], [4, 10], [8, 12], [12, 15]],
    [[0, 12], [4, 10], [8, 7], [12, 3]],
    [[2, 7], [6, 5], [10, 3], [14, 0]],
    [[0, 0], [8, 0], [12, -2]],
  ],
};

const RIFF_A: Array<[number, number]> = [
  [0, 0],
  [2, 0],
  [4, 3],
  [6, 5],
  [8, 7],
  [10, 10],
  [12, 7],
  [14, 3],
];

const RIFF_B: Array<[number, number]> = [
  [0, 0],
  [2, 3],
  [4, 5],
  [6, 7],
  [8, 10],
  [10, 7],
  [12, 5],
  [14, 0],
];

const OVERDRIVE: TrackSpec = {
  id: 'overdrive',
  title: 'Overdrive',
  subtitle: 'Breakbeat rush',
  bpm: 152,
  loops: 6,
  bright: true,
  bassRoot: 40,
  leadRoot: 64,
  kick: [
    row('K.....k.K..k....'),
    row('K.....k.K..k....'),
    row('K.....k.K..k....'),
    row('K.....k.K..k....'),
    row('K.......K.......'),
    row('K.....k.K..k....'),
    row('K.....k.K..k....'),
    row('K.....k.K..k..kk'),
  ],
  snare: [
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......S...'),
    row('....S.......SssS'),
  ],
  hat: [
    row('h.H.H.H.h.H.H.H.'),
    row('h.H.H.H.h.H.H.O.'),
    row('h.H.H.H.h.H.H.H.'),
    row('h.H.H.H.h.H.H.H.'),
    row('h...H...h...H...'),
    row('h.H.H.H.h.H.H.H.'),
    row('h.H.H.H.h.H.H.H.'),
    row('h.H.H.H.h.H.hhhh'),
  ],
  chords: [
    { root: 0, third: 3 },
    { root: -4, third: 4 },
    { root: 3, third: 4 },
    { root: -2, third: 4 },
    { root: 0, third: 3 },
    { root: -4, third: 4 },
    { root: 3, third: 4 },
    { root: -2, third: 4 },
  ],
  bass: GALLOP_BASS,
  lead: [RIFF_A, RIFF_A, RIFF_B, RIFF_A, RIFF_A, RIFF_B, RIFF_A, RIFF_B],
};

const SPECS: Record<TrackId, TrackSpec> = {
  atrial: ATRIAL,
  night: NIGHT,
  overdrive: OVERDRIVE,
};

export const TRACK_LIST: TrackId[] = ['atrial', 'night', 'overdrive'];

function pushDrums(pattern: string, origin: number, bpm: number, events: MusicEvent[]): void {
  if (pattern.length !== 16) throw new Error(`Drum row must be 16 steps, got ${pattern.length}: ${pattern}`);
  for (let step = 0; step < 16; step++) {
    const ch = pattern[step];
    if (ch === '.') continue;
    const time = stepTime(bpm, origin + step);
    if (ch === 'K' || ch === 'k') events.push({ time, kind: 'kick', strong: ch === 'K' });
    else if (ch === 'S' || ch === 's') events.push({ time, kind: 'snare', strong: ch === 'S' });
    else if (ch === 'H' || ch === 'h') events.push({ time, kind: 'hat', strong: ch === 'H' });
    else if (ch === 'O') events.push({ time, kind: 'openhat', strong: true });
    else throw new Error(`Unknown drum symbol "${ch}"`);
  }
}

function clampMidi(midi: number, low: number, high: number): number {
  let note = midi;
  while (note < low) note += 12;
  while (note > high) note -= 12;
  return note;
}

function accentsFrom(events: MusicEvent[]): Accent[] {
  const accents: Accent[] = [];
  for (const event of events) {
    if (event.kind === 'click') continue;
    const kind = event.kind === 'openhat' ? 'hat' : event.kind;
    if (kind === 'kick' || kind === 'snare' || kind === 'hat' || kind === 'bass' || kind === 'lead') {
      accents.push({ time: event.time, kind, strong: !!event.strong });
    }
  }
  return accents;
}

export function trackMeta(id: TrackId): Pick<Track, 'id' | 'title' | 'subtitle' | 'bpm'> {
  const spec = SPECS[id];
  return { id: spec.id, title: spec.title, subtitle: spec.subtitle, bpm: spec.bpm };
}

export function buildTrack(id: TrackId): Track {
  const spec = SPECS[id];
  if (spec.kick.length !== 8 || spec.snare.length !== 8 || spec.hat.length !== 8 || spec.chords.length !== 8 || spec.lead.length !== 8) {
    throw new Error(`Track ${id} must have 8-bar phrases`);
  }

  const { bpm } = spec;
  const stepDur = stepTime(bpm, 1);
  const events: MusicEvent[] = [];

  for (const beat of [0, 4, 8, 12]) {
    events.push({ time: stepTime(bpm, beat), kind: 'click', strong: beat === 0 });
  }

  for (let loop = 0; loop < spec.loops; loop++) {
    for (let bar = 0; bar < 8; bar++) {
      const origin = (1 + loop * 8 + bar) * 16;
      pushDrums(spec.kick[bar], origin, bpm, events);
      pushDrums(spec.snare[bar], origin, bpm, events);
      pushDrums(spec.hat[bar], origin, bpm, events);

      const chord = spec.chords[bar];
      for (const hit of spec.bass) {
        const add = hit.add === 'third' ? chord.third : hit.add;
        const midi = clampMidi(spec.bassRoot + chord.root + add, 34, 58);
        events.push({
          time: stepTime(bpm, origin + hit.step),
          kind: 'bass',
          midi,
          strong: hit.strong,
          dur: stepDur * (hit.strong ? 3.2 : 1.7),
        });
      }

      for (const [step, semi] of spec.lead[bar]) {
        const midi = clampMidi(spec.leadRoot + semi, 55, 84);
        events.push({
          time: stepTime(bpm, origin + step),
          kind: 'lead',
          midi,
          strong: step % 4 === 0,
          bright: spec.bright,
          dur: stepDur * (spec.bright ? 1.45 : 1.8),
        });
      }
    }
  }

  const endStep = (1 + spec.loops * 8) * 16;
  const endTime = stepTime(bpm, endStep);
  events.push({ time: endTime, kind: 'kick', strong: true });
  events.push({ time: endTime, kind: 'openhat', strong: true });
  events.push({
    time: endTime,
    kind: 'lead',
    midi: spec.leadRoot,
    strong: true,
    bright: spec.bright,
    dur: stepDur * 6,
  });

  events.sort((a, b) => a.time - b.time);
  const duration = endTime + (60 / bpm) * 1.5;
  return {
    id: spec.id,
    title: spec.title,
    subtitle: spec.subtitle,
    bpm,
    duration,
    events,
    accents: accentsFrom(events),
  };
}
