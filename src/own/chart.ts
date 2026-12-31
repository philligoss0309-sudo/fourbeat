/**
 * Hand-drawn charts. A note is a tick and a lane, counted from the first beat, so changing a song's tempo or first beat
 * carries the notes along. 24 ticks to a beat fit halves, thirds, quarters, sixths and eighths exactly.
 */
import { fitHolds } from '../rules/holds';
import { GLIDE_GAP, linkGlide } from '../rules/swipes';
import { DIFFICULTIES, type Difficulty, type Flick, type Note } from '../rules/types';

export const TICKS = 24;
export const LEVELS = DIFFICULTIES;
/** A glide starts in its note's lane and runs to lane `to`, with `step` ticks from bead to bead. */
export interface DrawnGlide { to: number; step: number }
/**
 * Tick, lane 0 to 3, and what makes it more than a tap: a hold's length in ticks, a swipe or slam, or a glide.
 * Always in order. Versions from before the moves read them as plain notes.
 */
export type DrawnNote = [tick: number, lane: number, extra?: number | Flick | DrawnGlide];
/** A hold ends at least this many ticks before the next note in its lane, and is never shorter. */
export const HOLD_TICKS = TICKS / 4;
export type DrawnCharts = Partial<Record<Difficulty, DrawnNote[]>>;
export interface Beat { bpm: number; offset: number }

export const MAX_NOTES = 5000;

export const tickTime = (beat: Beat, tick: number): number => beat.offset + (tick * 60) / beat.bpm / TICKS;
export const timeTick = (beat: Beat, time: number): number => ((time - beat.offset) * beat.bpm * TICKS) / 60;
export const snapTo = (tick: number, step: number): number => Math.round(tick / step) * step;

type Extra = DrawnNote[2];
const FLICKS: readonly Flick[] = ['left', 'right', 'up', 'slam'];
export const isFlick = (extra: unknown): extra is Flick => FLICKS.includes(extra as Flick);
export const isGlide = (extra: unknown): extra is DrawnGlide => typeof extra === 'object' && extra !== null;

/** A slam or a glide needs the whole board: no other note may share its time. */
const isWide = (extra: Extra): boolean => extra === 'slam' || isGlide(extra);

/** Every bead of a glide, or just the note itself. */
export function beads([tick, lane, extra]: DrawnNote): Array<[tick: number, lane: number]> {
  if (!isGlide(extra)) return [[tick, lane]];
  const dir = extra.to > lane ? 1 : -1;
  return Array.from({ length: Math.abs(extra.to - lane) + 1 }, (_, i) => [tick + i * extra.step, lane + i * dir]);
}
export const lastTick = (note: DrawnNote): number => (isGlide(note[2]) ? note[0] + Math.abs(note[2].to - note[1]) * note[2].step : note[0]);
/** Notes to hit. Each bead of a glide is one. */
export const countNotes = (chart: DrawnNote[]): number => chart.reduce((sum, note) => sum + beads(note).length, 0);

/** What a note may really be. Swipes in the outer lanes go inward, because outward a phone reads them as Back. */
function fitExtra(lane: number, extra: unknown): Extra {
  if (typeof extra === 'number') return Number.isInteger(extra) ? extra : undefined;
  if (extra === 'left' && lane === 0) return 'right';
  if (extra === 'right' && lane === 3) return 'left';
  if (isFlick(extra)) return extra;
  if (!isGlide(extra)) return undefined;
  const { to, step } = extra;
  return Number.isInteger(to) && to >= 0 && to <= 3 && to !== lane && Number.isInteger(step) && step > 0 && step <= TICKS ? { to, step } : undefined;
}

export function tidy(chart: DrawnNote[]): DrawnNote[] {
  const seen = new Set<number>();
  /** Up to here the board belongs to a slam or a glide. */
  let taken = -Infinity;
  const kept = chart
    .filter(([tick, lane]) => Number.isInteger(tick) && Number.isInteger(lane) && lane >= 0 && lane <= 3)
    .map(([tick, lane, raw]): DrawnNote => {
      const extra = fitExtra(lane, raw);
      return extra === undefined ? [tick, lane] : [tick, lane, extra];
    })
    .sort((a, b) => a[0] - b[0] || Number(isWide(b[2])) - Number(isWide(a[2])) || a[1] - b[1])
    .filter((note) => {
      const key = note[0] * 4 + note[1];
      if (note[0] <= taken || seen.has(key)) return false;
      seen.add(key);
      if (isWide(note[2])) taken = lastTick(note);
      return true;
    })
    .slice(0, MAX_NOTES);
  const next = [Infinity, Infinity, Infinity, Infinity];
  for (let i = kept.length - 1; i >= 0; i--) {
    const note = kept[i]!;
    const [tick, lane, hold] = note;
    if (typeof hold === 'number') {
      const fit = Math.min(hold, next[lane]! - tick - HOLD_TICKS);
      if (fit !== hold || fit < HOLD_TICKS) kept[i] = fit >= HOLD_TICKS ? [tick, lane, fit] : [tick, lane];
    }
    if (hold === 'slam') next.fill(tick);
    else for (const [t, l] of beads(note)) next[l] = t;
  }
  return kept;
}

/** Gives the note at this place a length, or makes it a plain note again. */
export const setHold = (chart: DrawnNote[], tick: number, lane: number, hold: number): DrawnNote[] =>
  tidy(chart.map((n): DrawnNote => (n[0] === tick && n[1] === lane ? (hold >= HOLD_TICKS ? [tick, lane, hold] : [tick, lane]) : n)));

export function drawnNotes(chart: DrawnNote[], beat: Beat, duration: number): Note[] {
  const seconds = (ticks: number): number => (ticks * 60) / beat.bpm / TICKS;
  const out: Note[] = [];
  for (const note of chart) {
    const [tick, , extra] = note;
    if (tickTime(beat, tick) < 0 || tickTime(beat, lastTick(note)) >= duration) continue;
    const run = beads(note).map(([t, lane]): Note => ({ time: tickTime(beat, t), lane, judged: false, skipped: false }));
    if (isFlick(extra)) run[0]!.flick = extra;
    else if (typeof extra === 'number') run[0]!.hold = seconds(extra);
    // The editor never makes a run this slow or this fast, but a link can. Its notes stay, as taps.
    else if (extra && seconds(extra.step) > GLIDE_GAP.min * 0.8 && seconds(extra.step) < GLIDE_GAP.max * 1.2) linkGlide(run);
    out.push(...run);
  }
  return fitHolds(out, duration);
}

export const fromNotes = (notes: Array<Pick<Note, 'time' | 'lane' | 'hold' | 'flick' | 'glide'>>, beat: Beat): DrawnNote[] =>
  tidy(notes.flatMap((n): DrawnNote[] => {
    const tick = Math.round(timeTick(beat, n.time));
    if (n.glide) {
      const { from, to, dir, i, n: count } = n.glide;
      const step = Math.max(1, Math.round((timeTick(beat, to) - timeTick(beat, from)) / (count - 1)));
      return i ? [] : [[tick, n.lane, { to: n.lane + dir * (count - 1), step }]];
    }
    if (n.flick) return [[tick, n.lane, n.flick]];
    return [n.hold ? [tick, n.lane, Math.round(timeTick(beat, n.time + n.hold)) - tick] : [tick, n.lane]];
  }));

export const hasNote = (chart: DrawnNote[], tick: number, lane: number): boolean => chart.some((n) => n[0] === tick && n[1] === lane);
export const toggleNote = (chart: DrawnNote[], tick: number, lane: number): DrawnNote[] =>
  hasNote(chart, tick, lane) ? chart.filter((n) => n[0] !== tick || n[1] !== lane) : tidy([...chart, [tick, lane]]);

/** The note that fills this place. A slam fills all four lanes, and a glide every bead. */
export const noteAt = (chart: DrawnNote[], tick: number, lane: number): DrawnNote | undefined =>
  chart.find((n) => (n[2] === 'slam' ? n[0] === tick : beads(n).some(([t, l]) => t === tick && l === lane)));

/** Puts a note in, and takes out what it can't share its time with. */
export function placeNote(chart: DrawnNote[], note: DrawnNote): DrawnNote[] {
  const end = lastTick(note);
  const clash = (n: DrawnNote): boolean =>
    n[0] <= end && lastTick(n) >= note[0] && (isWide(n[2]) || isWide(note[2]) || (n[0] === note[0] && n[1] === note[1]));
  return tidy([...chart.filter((n) => !clash(n)), note]);
}

// ---- tools -------------------------------------------------------------------------------------

export const TOOLS = ['tap', 'hold', 'swipe', 'slam', 'glide'] as const;
export type Tool = (typeof TOOLS)[number];

/** The ways a swipe can go from each lane, in the order that tapping it turns it. */
const TURNS: readonly (readonly Flick[])[] = [['right', 'up'], ['left', 'right', 'up'], ['right', 'left', 'up'], ['left', 'up']];

/** Ticks between a glide's beads: the grid's own step, halved or doubled until the run is a comfortable speed. */
export function glideStep(bpm: number, grid: number): number {
  const gap = (ticks: number): number => (ticks * 60) / bpm / TICKS;
  let step = grid;
  while (gap(step) > GLIDE_GAP.max && step % 2 === 0) step /= 2;
  while (gap(step) < GLIDE_GAP.min && step * 2 <= TICKS) step *= 2;
  return step;
}

/** The note a tool puts here. `aim` is the lane or the way it was dragged; without it the note takes the usual one. */
export function freshNote(tool: Tool, tick: number, lane: number, step: number, aim?: Flick | number): DrawnNote {
  if (tool === 'swipe') return [tick, lane, isFlick(aim) ? aim : TURNS[lane]![0]!];
  if (tool === 'slam') return [tick, lane, 'slam'];
  if (tool === 'glide') return [tick, lane, { to: typeof aim === 'number' && aim !== lane ? aim : lane < 2 ? 3 : 0, step }];
  return [tick, lane];
}

/** One tap with a tool: it places its note, turns a swipe, or removes a note that is already what the tool makes. */
export function tapTool(chart: DrawnNote[], tool: Tool, tick: number, lane: number, step: number): DrawnNote[] {
  const on = noteAt(chart, tick, lane);
  const without = chart.filter((n) => n !== on);
  if (!on) return placeNote(chart, freshNote(tool, tick, lane, step));
  if (tool === 'tap' || tool === 'hold') return without;
  if (tool === 'slam') return on[2] === 'slam' ? without : placeNote(without, freshNote(tool, on[0], lane, step));
  if (tool === 'glide') return isGlide(on[2]) ? without : placeNote(without, freshNote(tool, on[0], lane, step));
  if (!isFlick(on[2]) || on[2] === 'slam') return placeNote(without, freshNote(tool, tick, lane, step));
  const turns = TURNS[on[1]]!;
  const next = turns[turns.indexOf(on[2]) + 1];
  return next ? placeNote(without, [on[0], on[1], next]) : without;
}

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
    if (chart) out[level] = tidy(chart.map(([tick, lane, extra]): DrawnNote => {
      const at = (t: number): number => Math.round(timeTick(to, tickTime(from, t)));
      if (isGlide(extra)) return [at(tick), lane, { to: extra.to, step: Math.max(1, at(tick + extra.step) - at(tick)) }];
      if (typeof extra === 'number') return [at(tick), lane, at(tick + extra) - at(tick)];
      return extra ? [at(tick), lane, extra] : [at(tick), lane];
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

/**
 * In links that start with 2, a note marked as special is followed by value * 8 + kind. A hold's value is its length, a
 * glide's is step * 4 + last lane, and swipes and slams have none. Kinds 0 and 7 are free.
 */
const HOLD_KIND = 1;
const FLICK_KIND = 2; // 2 to 5, in the order of FLICKS
const GLIDE_KIND = 6;
const packExtra = (extra: number | Flick | DrawnGlide): number =>
  typeof extra === 'number' ? extra * 8 + HOLD_KIND : isGlide(extra) ? (extra.step * 4 + extra.to) * 8 + GLIDE_KIND : FLICK_KIND + FLICKS.indexOf(extra);
/** Null for a kind of note this version doesn't know. */
function unpackExtra(packed: number): number | Flick | DrawnGlide | null {
  const kind = packed % 8;
  const value = Math.floor(packed / 8);
  if (kind === HOLD_KIND) return value;
  if (kind === GLIDE_KIND) return { to: value % 4, step: Math.floor(value / 4) };
  return value ? null : FLICKS[kind - FLICK_KIND] ?? null;
}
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
  // Charts without holds, moves or Expert keep the first format, which older versions of the game can read.
  const plain = !s.charts.expert?.length && LEVELS.every((level) => !s.charts[level]?.some((n) => n[2]));
  for (const level of plain ? V1_LEVELS : LEVELS) {
    const chart = s.charts[level]?.filter(([t]) => t >= 0) ?? [];
    num(chart.length);
    let last = 0;
    for (const [tick, lane, extra] of chart) {
      num(plain ? (tick - last) * 4 + lane : (tick - last) * 8 + lane * 2 + (extra ? 1 : 0));
      if (extra) num(packExtra(extra));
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
          const extra = unpackExtra(num());
          if (extra === null) return null;
          chart.push([tick, Math.floor(v / 2) % 4, extra]);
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
