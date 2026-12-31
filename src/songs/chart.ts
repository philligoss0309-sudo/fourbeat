import { placeHolds } from '../rules/holds';
import { hashString, mulberry32 } from '../rules/prng';
import { stepTime } from '../rules/time';
import type { Accent, Difficulty, Note } from '../rules/types';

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
  if (difficulty === 'expert') return true;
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

/** Notes a second in an ordinary bar, close to the built-in charts. Expert keeps everything. */
const PACE: Record<Difficulty, number> = { chill: 1.4, normal: 2.1, hard: 3.6, expert: Infinity };
const WEIGHT: Record<Accent['kind'], number> = { kick: 3, snare: 3, bass: 1.6, lead: 1.4, hat: 1 };

/**
 * Which moments of a player's own song become notes. Each bar has room for a number that follows how much
 * happens in it, and the strongest, best spread moments fill it.
 */
function pace(groups: { time: number; accents: Accent[] }[], difficulty: Difficulty, rand: () => number, bar: number, start: number): Set<number> {
  const inBar = new Map<number, { time: number; weight: number; at: number }[]>();
  const busy = new Map<number, number>();
  for (const { time, accents } of groups) {
    const place = (time - start) / bar;
    const index = Math.floor(place + 0.01);
    const weight = accents.reduce((sum, a) => sum + WEIGHT[a.kind] * (a.strong ? 1 : 0.5), 0);
    busy.set(index, (busy.get(index) ?? 0) + weight);
    if (!accents.filter((a) => keepAccent(a, difficulty, rand)).length) continue;
    const step = ((Math.round(place * 16) % 16) + 16) % 16;
    const onBeat = step === 0 ? 3 : step === 8 ? 2 : step % 4 === 0 ? 1.5 : step % 2 === 0 ? 0.5 : 0;
    const list = inBar.get(index) ?? [];
    list.push({ time, weight: weight + onBeat, at: step });
    inBar.set(index, list);
  }
  const usual = [...busy.values()].reduce((a, b) => a + b, 0) / (busy.size || 1);
  const out = new Set<number>();
  for (const [index, list] of inBar) {
    const room = Math.max(1, Math.round(PACE[difficulty] * bar * Math.min(1.35, Math.max(0.6, busy.get(index)! / usual))));
    const taken: typeof list = [];
    while (taken.length < room && list.length) {
      // A moment right beside a chosen one is worth less, so notes spread over the bar.
      const worth = list.map((m) => m.weight - taken.reduce((sum, o) => sum + Math.max(0, 4 - Math.abs(o.at - m.at)), 0) * 0.6);
      taken.push(...list.splice(worth.indexOf(Math.max(...worth)), 1));
    }
    for (const m of taken) out.add(m.time);
  }
  return out;
}

function makeNote(time: number, lane: number): Note {
  return { time, lane, judged: false, skipped: false };
}

/**
 * Turn a musical accent list into a playable 4-lane chart.
 * Chill is the pulse (strong kicks and snares). Normal and Hard fold in
 * hats, bass, and lead, with occasional two-lane hits — never three or four.
 * Expert keeps every accent, with more two-lane hits. Same-lane notes stay at least an 8th apart on Chill/Normal
 * and a 16th above that. Some notes become holds: see holds.ts.
 * Give `bars`, the time of a beat 1, for a player's own song: its notes are then paced like the built-in charts.
 */
export function chartFromAccents(accents: Accent[], difficulty: Difficulty, seed: string, bpm: number, bars?: number): Note[] {
  const safeBpm = Math.min(220, Math.max(60, bpm || 120));
  const rand = mulberry32(hashString(`${seed}|${Math.round(safeBpm)}|${difficulty}|chart-v1`));
  const laneOffset = Math.floor(rand() * 4);
  const beat = 60 / safeBpm;
  const dense = difficulty === 'hard' || difficulty === 'expert';
  const minGap = beat * (dense ? 0.23 : 0.48);
  const maxJack = difficulty === 'expert' ? 2 : difficulty === 'hard' ? 4 : difficulty === 'normal' ? 2 : 1;

  const groups = new Map<number, { time: number; accents: Accent[] }>();
  for (const accent of accents) {
    const key = Math.round(accent.time * 1000);
    const group = groups.get(key);
    if (group) group.accents.push(accent);
    else groups.set(key, { time: accent.time, accents: [accent] });
  }

  const paced = bars === undefined ? null : pace([...groups.values()].sort((a, b) => a.time - b.time), difficulty, rand, 4 * beat, bars);
  const recent: number[] = [];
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
    const kept = paced ? (paced.has(time) ? group.accents : []) : group.accents.filter((accent) => keepAccent(accent, difficulty, rand));
    if (!kept.length) continue;

    const drums = kept.filter((accent) => accent.kind === 'kick' || accent.kind === 'snare' || accent.kind === 'hat');
    const tonal = kept.filter((accent) => accent.kind === 'bass' || accent.kind === 'lead');
    const pool = (drums.length ? drums : tonal).slice().sort((a, b) => RANK[b.kind] - RANK[a.kind]);
    const primary = pool[0];
    if (!primary) continue;

    const bias = LANE_BIAS[primary.kind];
    let preferred = (bias[ordinal % bias.length] + laneOffset) % 4;
    if (paced && recent.length >= 12) {
      const idle = [0, 1, 2, 3].filter((l) => !recent.includes(l));
      if (idle.length) preferred = idle[ordinal % idle.length];
    }
    if (preferred === lastLane && jack >= maxJack) preferred = (preferred + 1) % 4;

    const lane = place(time, preferred);
    if (lane === null) continue;
    jack = lane === lastLane ? jack + 1 : 1;
    lastLane = lane;
    recent.push(lane);
    if (recent.length > 12) recent.shift();
    notes.push(makeNote(time, lane));
    ordinal += 1;

    const spaced = time - lastDouble >= beat * (difficulty === 'expert' ? 0.9 : 1.35);
    if (difficulty === 'chill' || !spaced) continue;
    const extraDrum = drums.length >= 2;
    const chance = extraDrum ? (difficulty === 'expert' ? 0.65 : difficulty === 'hard' ? 0.5 : 0.26) : dense && primary.kind === 'snare' ? 0.08 : 0;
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
  return placeHolds(notes, safeBpm, difficulty, seed);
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
