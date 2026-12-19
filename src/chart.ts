import { hashString, mulberry32 } from './prng';
import { stepTime } from './time';
import type { Accent, Difficulty, Note } from './types';

const RANK: Record<Accent['kind'], number> = {
  snare: 5,
  kick: 4,
  lead: 3,
  bass: 2,
  hat: 1,
};

const LANE_BIAS: Record<Accent['kind'], number[]> = {
  kick: [0, 1, 0, 2],
  snare: [3, 2, 3, 1],
  hat: [1, 2, 0, 3],
  bass: [0, 1, 0, 1],
  lead: [2, 3, 1, 0],
};

function keepAccent(accent: Accent, difficulty: Difficulty, rand: () => number): boolean {
  if (accent.kind === 'kick') {
    if (accent.strong) return true;
    if (difficulty === 'chill') return false;
    if (difficulty === 'normal') return rand() < 0.65;
    return true;
  }
  if (accent.kind === 'snare') {
    if (accent.strong) return true;
    if (difficulty === 'chill') return false;
    if (difficulty === 'normal') return rand() < 0.35;
    return rand() < 0.75;
  }
  if (difficulty === 'chill') return false;
  if (accent.kind === 'hat') {
    if (!accent.strong) return difficulty === 'hard' && rand() < 0.4;
    if (difficulty === 'normal') return rand() < 0.55;
    return rand() < 0.9;
  }
  if (!accent.strong) return difficulty === 'hard' && rand() < 0.32;
  if (difficulty === 'normal') return rand() < 0.38;
  return rand() < 0.72;
}

function makeNote(time: number, lane: number): Note {
  return { time, lane, judged: false, skipped: false, duration: 0 };
}

function activeAt(notes: Note[], time: number): number {
  let count = 0;
  for (const note of notes) {
    const duration = note.duration && note.duration > 0 ? note.duration : 0;
    if (duration > 0) {
      if (note.time <= time + 1e-4 && note.time + duration > time + 1e-4) count += 1;
    } else if (Math.abs(note.time - time) < 1e-3) {
      count += 1;
    }
  }
  return count;
}

/**
 * Turn some taps into 1–3 beat holds when the lane stays free and no more
 * than two notes need a finger at once.
 */
export function addHolds(notes: Note[], difficulty: Difficulty, bpm: number, seed: string): Note[] {
  const safeBpm = Math.min(220, Math.max(60, bpm || 120));
  const rand = mulberry32(hashString(`${seed}|holds-v1`));
  const beat = 60 / safeBpm;
  const minGap = beat * (difficulty === 'hard' ? 0.23 : 0.48);
  const chance = difficulty === 'chill' ? 0.12 : difficulty === 'normal' ? 0.18 : 0.22;
  const maxBeats = difficulty === 'chill' ? 2 : 3;
  const kept: Note[] = [];

  const laneFree = (self: Note, duration: number) => {
    const end = self.time + duration + minGap;
    for (const other of kept) {
      if (other === self || other.lane !== self.lane) continue;
      const otherEnd = other.time + (other.duration && other.duration > 0 ? other.duration : 0);
      if (other.time < end - 1e-4 && otherEnd > self.time - minGap + 1e-4) return false;
    }
    for (const other of notes) {
      if (other === self || other.lane !== self.lane || other.time <= self.time + 1e-4) continue;
      if (other.time < self.time + duration + minGap - 1e-4) return false;
    }
    return true;
  };

  const crowded = (self: Note, duration: number) => {
    const previous = self.duration;
    self.duration = duration;
    const samples = [self.time, self.time + duration * 0.5, self.time + Math.max(0, duration - 0.001)];
    for (const other of kept) {
      if (other.time > self.time && other.time < self.time + duration) samples.push(other.time);
    }
    let busy = false;
    for (const sample of samples) {
      if (activeAt(kept, sample) > 2) busy = true;
    }
    self.duration = previous;
    return busy;
  };

  for (const note of notes) {
    const blocked = kept.some((other) => {
      if (other.lane !== note.lane) return false;
      const otherEnd = other.time + (other.duration && other.duration > 0 ? other.duration : 0);
      return note.time < otherEnd + minGap - 1e-4 && note.time > other.time - 1e-4;
    });
    if (blocked) continue;
    if (activeAt(kept, note.time) >= 2) continue;
    kept.push(note);
    if (rand() >= chance) continue;
    let beats = 1 + Math.floor(rand() * maxBeats);
    let placed = false;
    while (beats >= 1) {
      const duration = beats * beat;
      if (laneFree(note, duration) && !crowded(note, duration)) {
        note.duration = duration;
        placed = true;
        break;
      }
      beats -= 1;
    }
    if (!placed) note.duration = 0;
  }

  if (!kept.some((note) => (note.duration || 0) > 0)) {
    for (const note of kept) {
      const duration = beat;
      if (laneFree(note, duration) && !crowded(note, duration)) {
        note.duration = duration;
        break;
      }
    }
  }

  return kept;
}

/**
 * Turn a musical accent list into a playable 4-lane chart.
 * Chill is the pulse (strong kicks and snares). Normal and Hard fold in
 * hats, bass, and lead, with occasional two-lane hits — never three or four.
 * Same-lane notes stay at least an 8th apart on Chill/Normal and a 16th on Hard.
 */
export function chartFromAccents(accents: Accent[], difficulty: Difficulty, seed: string, bpm: number): Note[] {
  const safeBpm = Math.min(220, Math.max(60, bpm || 120));
  const rand = mulberry32(hashString(`${seed}|${Math.round(safeBpm)}|${difficulty}|chart-v1`));
  const laneOffset = Math.floor(rand() * 4);
  const beat = 60 / safeBpm;
  const minGap = beat * (difficulty === 'hard' ? 0.23 : 0.48);
  const maxJack = difficulty === 'hard' ? 4 : difficulty === 'normal' ? 2 : 1;

  const groups = new Map<number, { time: number; accents: Accent[] }>();
  for (const accent of accents) {
    const key = Math.round(accent.time * 1000);
    const group = groups.get(key);
    if (group) group.accents.push(accent);
    else groups.set(key, { time: accent.time, accents: [accent] });
  }

  const laneLast = [-1e9, -1e9, -1e9, -1e9];
  const notes: Note[] = [];
  let lastLane = -1;
  let jack = 0;
  let lastDouble = -1e9;
  let ordinal = 0;

  const place = (time: number, preferred: number): number | null => {
    const options = [preferred, (preferred + 1) % 4, (preferred + 3) % 4, (preferred + 2) % 4];
    for (const lane of options) {
      if (time - laneLast[lane] >= minGap - 1e-4) {
        laneLast[lane] = time;
        return lane;
      }
    }
    return null;
  };

  for (const key of [...groups.keys()].sort((a, b) => a - b)) {
    const group = groups.get(key);
    if (!group) continue;
    const time = group.time;
    const kept = group.accents.filter((accent) => keepAccent(accent, difficulty, rand));
    if (!kept.length) continue;

    const drums = kept.filter((accent) => accent.kind === 'kick' || accent.kind === 'snare' || accent.kind === 'hat');
    const tonal = kept.filter((accent) => accent.kind === 'bass' || accent.kind === 'lead');
    const pool = (drums.length ? drums : tonal).slice().sort((a, b) => RANK[b.kind] - RANK[a.kind]);
    const primary = pool[0];
    if (!primary) continue;

    const bias = LANE_BIAS[primary.kind];
    let preferred = (bias[ordinal % bias.length] + laneOffset) % 4;
    if (preferred === lastLane && jack >= maxJack) preferred = (preferred + 1) % 4;

    const lane = place(time, preferred);
    if (lane === null) continue;
    jack = lane === lastLane ? jack + 1 : 1;
    lastLane = lane;
    notes.push(makeNote(time, lane));
    ordinal += 1;

    const spaced = time - lastDouble >= beat * 1.35;
    if (difficulty === 'chill' || !spaced) continue;
    const extraDrum = drums.length >= 2;
    const chance = extraDrum ? (difficulty === 'hard' ? 0.5 : 0.26) : difficulty === 'hard' && primary.kind === 'snare' ? 0.08 : 0;
    if (chance <= 0 || rand() >= chance) continue;
    const partner = place(time, (lane + 2) % 4);
    if (partner === null || partner === lane) continue;
    notes.push(makeNote(time, partner));
    lastDouble = time;
  }

  if (!notes.length) {
    const start = beat * 4;
    for (let i = 0; i < 32; i++) notes.push(makeNote(start + i * beat, i % 4));
  }

  notes.sort((a, b) => a.time - b.time || a.lane - b.lane);
  return addHolds(notes, difficulty, safeBpm, `${seed}|${Math.round(safeBpm)}|${difficulty}`);
}

export function clampDuration(duration: number): number {
  if (!Number.isFinite(duration) || duration <= 1) return 120;
  return Math.min(Math.max(duration, 15), 8 * 60);
}

function patternHits(style: number, step: number, bar: number): Array<{ kind: Accent['kind']; strong: boolean }> {
  const hits: Array<{ kind: Accent['kind']; strong: boolean }> = [];
  const add = (kind: Accent['kind'], strong: boolean) => hits.push({ kind, strong });
  const fill = bar % 4 === 3;
  const breath = bar % 8 === 4;

  if (style === 0) {
    if (step % 4 === 0) add('kick', true);
    if (step === 4 || step === 12) add('snare', true);
    if (!breath && step % 4 === 2) add('hat', true);
    if (breath && step === 6) add('hat', true);
    if (step === 0 || step === 8) add('bass', true);
    if (step === 10) add('bass', step % 8 === 2);
    if (step === 14) add('lead', false);
    if (fill && (step === 13 || step === 15)) add('hat', false);
  } else if (style === 1) {
    if (step === 0 || step === 8) add('kick', true);
    if (step === 3 || step === 11) add('kick', false);
    if (step === 4 || step === 12) add('snare', true);
    if (!breath && (step === 2 || step === 4 || step === 6 || step === 10 || step === 12 || step === 14)) add('hat', true);
    if (breath && step === 4) add('hat', true);
    if (step === 0) add('bass', true);
    if (step === 10) add('bass', true);
    if (step === 6) add('lead', false);
    if (fill && step === 15) add('snare', false);
  } else if (style === 2) {
    if (step === 0 || step === 8) add('kick', true);
    if (step === 6 || step === 11) add('kick', false);
    if (step === 4 || step === 12) add('snare', true);
    if (!breath && step % 2 === 0) add('hat', step % 4 === 2 || step === 4 || step === 12);
    if (breath && (step === 2 || step === 10)) add('hat', true);
    if (step === 0 || step === 8) add('bass', true);
    if (step === 3 || step === 10) add('bass', false);
    if (step === 14) add('lead', false);
    if (fill && step >= 13) add('hat', false);
  } else {
    if (step === 0 || step === 8 || step === 10) add('kick', true);
    if (step === 4 || step === 12) add('snare', true);
    if (!breath && (step % 4 === 2 || step === 4 || step === 12)) add('hat', true);
    if (step === 0 || step === 8) add('bass', true);
    if (step === 6) add('bass', false);
    if (step === 2 || step === 14) add('lead', step === 14);
    if (fill && step === 15) add('hat', false);
  }

  return hits;
}

/** A repeating, deterministic drum-machine groove seeded by the video id. */
export function generateYoutubeAccents(videoId: string, bpm: number, durationSec: number): Accent[] {
  const safeBpm = Math.min(220, Math.max(60, bpm || 120));
  const rand = mulberry32(hashString(`${videoId}|yt-groove-v1`));
  const style = Math.floor(rand() * 4);
  const duration = clampDuration(durationSec);
  const totalSteps = Math.floor((duration - 0.3) / (60 / safeBpm / 4));
  const accents: Accent[] = [];

  for (let abs = 16; abs < totalSteps; abs++) {
    const step = abs % 16;
    const bar = Math.floor(abs / 16);
    const time = stepTime(safeBpm, abs);
    for (const hit of patternHits(style, step, bar)) {
      accents.push({ time, kind: hit.kind, strong: hit.strong });
    }
  }
  return accents;
}

export function generateYoutubeChart(videoId: string, bpm: number, difficulty: Difficulty, durationSec: number): Note[] {
  const accents = generateYoutubeAccents(videoId, bpm, durationSec);
  return chartFromAccents(accents, difficulty, `yt:${videoId}`, bpm);
}
