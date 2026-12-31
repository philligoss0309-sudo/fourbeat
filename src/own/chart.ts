/**
 * Hand-drawn charts. A note is a tick and a lane, counted from the first beat, so changing a song's tempo or first beat
 * carries the notes along. 24 ticks to a beat fit halves, thirds, quarters, sixths and eighths exactly.
 */
import { fitHolds } from '../rules/holds';
import { DIFFICULTIES, type Difficulty, type Note } from '../rules/types';

export const TICKS = 24;
export const LEVELS = DIFFICULTIES;
/** Tick, lane 0 to 3, and for a hold its length in ticks. Always in order. */
export type DrawnNote = [tick: number, lane: number, hold?: number];
/** A hold ends at least this many ticks before the next note in its lane, and is never shorter. */
export const HOLD_TICKS = TICKS / 4;
export type DrawnCharts = Partial<Record<Difficulty, DrawnNote[]>>;
export interface Beat { bpm: number; offset: number }

export const MAX_NOTES = 5000;

export const tickTime = (beat: Beat, tick: number): number => beat.offset + (tick * 60) / beat.bpm / TICKS;
export const timeTick = (beat: Beat, time: number): number => ((time - beat.offset) * beat.bpm * TICKS) / 60;
export const snapTo = (tick: number, step: number): number => Math.round(tick / step) * step;

export function tidy(chart: DrawnNote[]): DrawnNote[] {
  const seen = new Set<number>();
  const kept = chart
    .filter(([tick, lane]) => {
      const key = tick * 4 + lane;
      if (!Number.isInteger(tick) || !Number.isInteger(lane) || lane < 0 || lane > 3 || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .slice(0, MAX_NOTES);
  const next = [Infinity, Infinity, Infinity, Infinity];
  for (let i = kept.length - 1; i >= 0; i--) {
    const [tick, lane, hold] = kept[i]!;
    if (hold !== undefined) {
      const fit = Math.min(Number.isInteger(hold) ? hold : 0, next[lane]! - tick - HOLD_TICKS);
      if (fit !== hold || fit < HOLD_TICKS) kept[i] = fit >= HOLD_TICKS ? [tick, lane, fit] : [tick, lane];
    }
    next[lane] = tick;
  }
  return kept;
}

/** Gives the note at this place a length, or makes it a plain note again. */
export const setHold = (chart: DrawnNote[], tick: number, lane: number, hold: number): DrawnNote[] =>
  tidy(chart.map((n): DrawnNote => (n[0] === tick && n[1] === lane ? (hold >= HOLD_TICKS ? [tick, lane, hold] : [tick, lane]) : n)));

export const drawnNotes = (chart: DrawnNote[], beat: Beat, duration: number): Note[] =>
  fitHolds(
    chart
      .map(([tick, lane, hold]): Note => ({ time: tickTime(beat, tick), lane, judged: false, skipped: false, ...(hold ? { hold: (hold * 60) / beat.bpm / TICKS } : {}) }))
      .filter((n) => n.time >= 0 && n.time < duration),
    duration,
  );

export const fromNotes = (notes: Array<{ time: number; lane: number; hold?: number }>, beat: Beat): DrawnNote[] =>
  tidy(notes.map((n): DrawnNote => {
    const tick = Math.round(timeTick(beat, n.time));
    return n.hold ? [tick, n.lane, Math.round(timeTick(beat, n.time + n.hold)) - tick] : [tick, n.lane];
  }));

export const hasNote = (chart: DrawnNote[], tick: number, lane: number): boolean => chart.some((n) => n[0] === tick && n[1] === lane);
export const toggleNote = (chart: DrawnNote[], tick: number, lane: number): DrawnNote[] =>
  hasNote(chart, tick, lane) ? chart.filter((n) => n[0] !== tick || n[1] !== lane) : tidy([...chart, [tick, lane]]);

/** Copies the bar before `bar` over it. */
export function repeatBar(chart: DrawnNote[], bar: number): DrawnNote[] {
  const size = TICKS * 4;
  const start = bar * size;
  const last = chart.filter(([t]) => t >= start - size && t < start);
  return tidy([...chart.filter(([t]) => t < start || t >= start + size), ...last.map(([t, ...rest]): DrawnNote => [t + size, ...rest])]);
}

/** Keeps every note where it is in the music when the grid under it is counted differently. */
export function moveGrid(charts: DrawnCharts | undefined, from: Beat, to: Beat): DrawnCharts | undefined {
  if (!charts) return charts;
  const out: DrawnCharts = {};
  for (const level of LEVELS) {
    const chart = charts[level];
    if (chart) out[level] = tidy(chart.map(([tick, lane, hold]): DrawnNote => {
      const at = (t: number): number => Math.round(timeTick(to, tickTime(from, t)));
      return hold ? [at(tick), lane, at(tick + hold) - at(tick)] : [at(tick), lane];
    }));
  }
  return out;
}

export function readCharts(raw: unknown): DrawnCharts | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: DrawnCharts = {};
  for (const level of LEVELS) {
    const chart = (raw as Record<string, unknown>)[level];
    if (Array.isArray(chart)) out[level] = tidy(chart.filter((n): n is DrawnNote => Array.isArray(n) && (n.length === 2 || n.length === 3)));
  }
  return Object.keys(out).length ? out : undefined;
}

// ---- sharing -----------------------------------------------------------------------------------

export interface SharedChart extends Beat {
  title: string;
  artist: string;
  duration: number;
  /** One of the game's own songs. Without it the other player needs their own copy of the music. */
  base?: string;
  charts: DrawnCharts;
}

/** In links that start with 2, a note marked as special is followed by length * 8 + kind. Kinds 2 to 7 are free. */
const HOLD_KIND = 1;
/** What links that start with 1 carry. */
const V1_LEVELS: readonly Difficulty[] = ['chill', 'normal', 'hard'];

const toUrl = (bytes: Uint8Array): string => {
  let raw = '';
  for (const b of bytes) raw += String.fromCharCode(b);
  return btoa(raw).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromUrl = (code: string): Uint8Array => Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Everything about a chart except the music, small enough for a link. */
export function encodeChart(s: SharedChart): string {
  const bytes: number[] = [];
  const num = (v: number): void => {
    let n = v;
    while (n > 127) { bytes.push((n & 127) | 128); n = Math.floor(n / 128); }
    bytes.push(n);
  };
  const head = new TextEncoder().encode(JSON.stringify([s.title, s.artist, Math.round(s.bpm * 100) / 100, Math.round(s.offset * 1000) / 1000, Math.round(s.duration * 10) / 10, s.base ?? '']));
  num(head.length);
  bytes.push(...head);
  // Charts without holds or Expert keep the first format, which older versions of the game can read.
  const plain = !s.charts.expert?.length && LEVELS.every((level) => !s.charts[level]?.some((n) => n[2]));
  for (const level of plain ? V1_LEVELS : LEVELS) {
    const chart = s.charts[level]?.filter(([t]) => t >= 0) ?? [];
    num(chart.length);
    let last = 0;
    for (const [tick, lane, hold] of chart) {
      num(plain ? (tick - last) * 4 + lane : (tick - last) * 8 + lane * 2 + (hold ? 1 : 0));
      if (hold) num(hold * 8 + HOLD_KIND);
      last = tick;
    }
  }
  return `${plain ? 1 : 2}${toUrl(Uint8Array.from(bytes))}`;
}

/** Links come from strangers, so everything is checked. Returns null for anything odd. */
export function decodeChart(code: string): SharedChart | null {
  const plain = code[0] === '1';
  if ((!plain && code[0] !== '2') || code.length > 80000) return null;
  try {
    const bytes = fromUrl(code.slice(1));
    let at = 0;
    const num = (): number => {
      let v = 0;
      for (let scale = 1; ; scale *= 128) {
        if (at >= bytes.length || scale > 128 ** 4) throw new Error('short');
        const b = bytes[at++];
        v += (b & 127) * scale;
        if (b < 128) return v;
      }
    };
    const size = num();
    const [title, artist, bpm, offset, duration, base] = JSON.parse(new TextDecoder().decode(bytes.subarray(at, at + size))) as unknown[];
    at += size;
    if (typeof title !== 'string' || typeof artist !== 'string' || typeof base !== 'string') return null;
    if (typeof bpm !== 'number' || !(bpm >= 30 && bpm <= 440) || typeof offset !== 'number' || !(offset >= 0 && offset < 60)) return null;
    if (typeof duration !== 'number' || !(duration > 0 && duration < 3600)) return null;
    const charts: DrawnCharts = {};
    for (const level of plain ? V1_LEVELS : LEVELS) {
      const count = num();
      if (count > MAX_NOTES) return null;
      let tick = 0;
      const chart: DrawnNote[] = [];
      for (let i = 0; i < count; i++) {
        const v = num();
        tick += Math.floor(v / (plain ? 4 : 8));
        if (plain) chart.push([tick, v % 4]);
        else if (v % 2 === 0) chart.push([tick, Math.floor(v / 2) % 4]);
        else {
          const extra = num();
          if (extra % 8 !== HOLD_KIND) return null; // a kind of note this version doesn't know
          chart.push([tick, Math.floor(v / 2) % 4, Math.floor(extra / 8)]);
        }
      }
      if (count) charts[level] = tidy(chart);
    }
    if (!Object.keys(charts).length) return null;
    return { title: title.slice(0, 80), artist: artist.slice(0, 80), bpm, offset, duration, base: base || undefined, charts };
  } catch {
    return null;
  }
}
