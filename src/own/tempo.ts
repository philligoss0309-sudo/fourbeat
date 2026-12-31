/**
 * Listens to a decoded song and works out its tempo, where beat one falls, and which 16th steps carry a hit.
 *
 * Everything here is plain arithmetic on samples, so it can be tested without a browser. It hands control back every
 * few milliseconds, so a phone keeps drawing while a song is being read.
 */
import type { Accent } from '../rules/types';

export interface SongReading {
  bpm: number;
  /** Seconds to the first downbeat. */
  offset: number;
  /** 0 to 1. Low means the song has no steady beat to follow. */
  steadiness: number;
  accents: Accent[];
  /** The loudest eight bars, for the menu preview. */
  preview: [number, number];
}

export type Breathe = (done: number) => Promise<void> | void;

export const OWN_BPM_MIN = 60;
export const OWN_BPM_MAX = 220;

const SIZE = 512;
/** Hops per second the envelopes are kept at. */
const FPS = 172;
/** A dry click shows up 7 ms before its own time and a real kick a few ms after its attack. This sits between the two. */
const LEAD_SEC = 0.003;

export interface Envelopes {
  fps: number;
  low: Float32Array;
  mid: Float32Array;
  high: Float32Array;
  /** Plain loudness per frame. */
  loud: Float32Array;
  /** How much of each of the twelve notes sounds, frame by frame, with drum hits smoothed away. */
  tones?: { fps: number; notes: Float32Array[] };
}

function fft(re: Float32Array, im: Float32Array, cos: Float32Array, sin: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const a = re[i]; re[i] = re[j]; re[j] = a;
      const b = im[i]; im[i] = im[j]; im[j] = b;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const step = n / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < half; k++) {
        const c = cos[k * step];
        const s = sin[k * step];
        const p = i + k;
        const q = p + half;
        const x = re[q] * c - im[q] * s;
        const y = re[q] * s + im[q] * c;
        re[q] = re[p] - x;
        im[q] = im[p] - y;
        re[p] += x;
        im[p] += y;
      }
    }
  }
}

/** How much louder each part of the sound gets from one moment to the next. */
export async function envelopes(samples: Float32Array, rate: number, breathe: Breathe = () => {}): Promise<Envelopes> {
  const hop = Math.round(rate / FPS);
  const fps = rate / hop;
  const frames = Math.max(1, Math.floor(samples.length / hop));
  const low = new Float32Array(frames);
  const mid = new Float32Array(frames);
  const high = new Float32Array(frames);
  const loud = new Float32Array(frames);
  const cos = new Float32Array(SIZE / 2);
  const sin = new Float32Array(SIZE / 2);
  for (let i = 0; i < SIZE / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / SIZE);
    sin[i] = -Math.sin((2 * Math.PI * i) / SIZE);
  }
  const hann = new Float32Array(SIZE);
  for (let i = 0; i < SIZE; i++) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE);
  const bins = SIZE / 2;
  const lowTop = Math.max(3, Math.round((160 * SIZE) / rate));
  const midTop = Math.round((1800 * SIZE) / rate);
  const history = [new Float32Array(bins), new Float32Array(bins), new Float32Array(bins)];
  const re = new Float32Array(SIZE);
  const im = new Float32Array(SIZE);
  for (let f = 0; f < frames; f++) {
    const start = f * hop - SIZE / 2;
    let power = 0;
    for (let i = 0; i < SIZE; i++) {
      const v = samples[start + i] ?? 0;
      power += v * v;
      re[i] = v * hann[i];
      im[i] = 0;
    }
    loud[f] = Math.sqrt(power / SIZE);
    fft(re, im, cos, sin);
    const past = history[f % 3];
    let a = 0;
    let b = 0;
    let c = 0;
    for (let k = 1; k < bins; k++) {
      const mag = Math.log1p(60 * Math.sqrt(re[k] * re[k] + im[k] * im[k]) / 16);
      const rise = mag - past[k];
      past[k] = mag;
      if (rise <= 0 || f < 3) continue;
      if (k <= lowTop) a += rise;
      else if (k <= midTop) b += rise;
      else c += rise;
    }
    low[f] = a / lowTop;
    mid[f] = b / (midTop - lowTop);
    high[f] = c / (bins - midTop);
    if (f % 1500 === 0) await breathe(f / frames);
  }
  for (const band of [low, mid, high]) flatten(band, Math.round(fps * 0.75));
  const tones = await listenForNotes(samples, rate, breathe);
  return { fps, low, mid, high, loud, tones };
}

const TONE_SIZE = 4096;

/** The twelve notes of the scale over time. Reads at 11 to 22 kHz are plenty: chords live below 2 kHz. */
async function listenForNotes(samples: Float32Array, rate: number, breathe: Breathe): Promise<Envelopes['tones']> {
  const every = Math.max(1, Math.floor(rate / 11025));
  const low = every === 1 ? samples : new Float32Array(Math.floor(samples.length / every));
  if (every > 1) {
    for (let i = 0; i < low.length; i++) {
      let sum = 0;
      for (let k = 0; k < every; k++) sum += samples[i * every + k];
      low[i] = sum / every;
    }
  }
  const lowRate = rate / every;
  const hop = Math.round(lowRate / 21.5);
  const frames = Math.floor(low.length / hop);
  const cos = new Float32Array(TONE_SIZE / 2);
  const sin = new Float32Array(TONE_SIZE / 2);
  const hann = new Float32Array(TONE_SIZE);
  for (let i = 0; i < TONE_SIZE / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / TONE_SIZE);
    sin[i] = -Math.sin((2 * Math.PI * i) / TONE_SIZE);
  }
  for (let i = 0; i < TONE_SIZE; i++) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / TONE_SIZE);
  const from = Math.ceil((60 * TONE_SIZE) / lowRate);
  const to = Math.min(TONE_SIZE / 2, Math.floor((2000 * TONE_SIZE) / lowRate));
  const noteOf = Array.from({ length: to }, (_, k) => (k < from ? 0 : (((Math.round(12 * Math.log2((k * lowRate) / TONE_SIZE / 440)) % 12) + 12) % 12)));
  const raw = Array.from({ length: 12 }, () => new Float32Array(frames));
  const re = new Float32Array(TONE_SIZE);
  const im = new Float32Array(TONE_SIZE);
  let total = 0;
  for (let f = 0; f < frames; f++) {
    const start = f * hop - TONE_SIZE / 2;
    for (let i = 0; i < TONE_SIZE; i++) {
      re[i] = (low[start + i] ?? 0) * hann[i];
      im[i] = 0;
    }
    fft(re, im, cos, sin);
    for (let k = from; k < to; k++) {
      const v = Math.hypot(re[k], im[k]);
      raw[noteOf[k]][f] += v;
      total += v;
    }
    if (f % 150 === 0) await breathe(1);
  }
  // The middle value of nine frames: a drum passes through in fewer, a chord does not.
  const mean = total / (12 * frames) || 1;
  const near = new Float32Array(9);
  const notes = raw.map((row) => {
    const out = new Float32Array(frames);
    for (let f = 0; f < frames; f++) {
      for (let k = 0; k < 9; k++) near[k] = row[Math.min(frames - 1, Math.max(0, f + k - 4))];
      near.sort();
      out[f] = Math.log1p(near[4] / mean);
    }
    return out;
  });
  return { fps: lowRate / hop, notes };
}

/** For each half beat of a bar counted from `start`: how much the chords change there, 1 being average. Empty when every bar sounds the same notes, as in a drum loop. */
export function chordChanges(tones: NonNullable<Envelopes['tones']>, bpm: number, start: number): number[] {
  const beat = 60 / bpm;
  const frames = tones.notes[0].length;
  const sums = tones.notes.map((row) => {
    const out = new Float64Array(frames + 1);
    for (let i = 0; i < frames; i++) out[i + 1] = out[i] + row[i];
    return out;
  });
  const between = (a: number, b: number): number[] => {
    const i = Math.max(0, Math.min(frames - 1, Math.floor(a * tones.fps)));
    const j = Math.max(i + 1, Math.min(frames, Math.floor(b * tones.fps)));
    return sums.map((s) => (s[j] - s[i]) / (j - i));
  };
  const change = (a: number[], b: number[]): number => {
    let dot = 0;
    let aa = 0;
    let bb = 0;
    for (let n = 0; n < 12; n++) { dot += a[n] * b[n]; aa += a[n] * a[n]; bb += b[n] * b[n]; }
    return aa * bb < 1e-6 ? 0 : 1 - dot / Math.sqrt(aa * bb);
  };
  const end = frames / tones.fps;
  const bars: number[] = [];
  for (let t = start + 4 * beat; t + 4 * beat < end; t += 4 * beat) bars.push(change(between(t - 4 * beat, t), between(t, t + 4 * beat)));
  if (nth(bars, 0.5) < SAME_NOTES) return [];
  const sum = new Float64Array(8);
  const count = new Float64Array(8);
  for (let i = 0, t = start; t + beat * 1.5 < end; i++, t += beat / 2) {
    if (t < beat) continue;
    sum[i % 8] += change(between(t - beat, t - 0.08), between(t + 0.08, t + beat));
    count[i % 8] += 1;
  }
  const each = Array.from(sum, (v, i) => v / (count[i] || 1));
  const mean = each.reduce((a, b) => a + b, 0) / 8;
  return mean > 0 ? each.map((v) => v / mean) : [];
}
/** How much the notes of one bar differ from the last: under 0.0005 in drum loops, over 0.0007 in the built-in songs. */
const SAME_NOTES = 0.0006;

/** Takes the running average away, so only the hits stand up. */
function flatten(band: Float32Array, reach: number): void {
  const n = band.length;
  const sums = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) sums[i + 1] = sums[i] + band[i];
  for (let i = 0; i < n; i++) {
    const from = Math.max(0, i - reach);
    const to = Math.min(n, i + reach + 1);
    band[i] = Math.max(0, band[i] - (sums[to] - sums[from]) / (to - from));
  }
}

function strength(e: Envelopes): Float32Array {
  const out = new Float32Array(e.low.length);
  const scale = [e.low, e.mid, e.high].map((band) => {
    let sum = 0;
    for (const v of band) sum += v * v;
    return 1 / (Math.sqrt(sum / band.length) || 1);
  });
  for (let i = 0; i < out.length; i++) out[i] = e.low[i] * scale[0] * 1.2 + e.mid[i] * scale[1] + e.high[i] * scale[2] * 0.7;
  return out;
}

/** How strongly the hits repeat at a frequency, and where in the cycle they fall. */
function pull(env: Float32Array, fps: number, hz: number): [number, number] {
  const w = (2 * Math.PI * hz) / fps;
  const cw = Math.cos(w);
  const sw = Math.sin(w);
  let c = 1;
  let s = 0;
  let x = 0;
  let y = 0;
  for (let i = 0; i < env.length; i++) {
    x += env[i] * c;
    y += env[i] * s;
    const n = c * cw - s * sw;
    s = s * cw + c * sw;
    c = n;
    if ((i & 1023) === 1023) {
      const r = 1 / Math.hypot(c, s);
      c *= r;
      s *= r;
    }
  }
  return [Math.hypot(x, y), Math.atan2(y, x)];
}

const evidence = (env: Float32Array, fps: number, bpm: number): number => {
  const hz = bpm / 60;
  return pull(env, fps, hz)[0] + 0.7 * pull(env, fps, hz * 2)[0] + 0.5 * pull(env, fps, hz * 4)[0];
};

function autocorrelation(env: Float32Array, from: number, to: number): Float32Array {
  const out = new Float32Array(to + 1);
  let mean = 0;
  for (const v of env) mean += v;
  mean /= env.length;
  for (let lag = from; lag <= to; lag++) {
    let sum = 0;
    for (let i = lag; i < env.length; i++) sum += (env[i] - mean) * (env[i - lag] - mean);
    out[lag] = sum / Math.max(1, env.length - lag);
  }
  return out;
}

/** The best tempo near `about`, to about a hundredth of a beat per minute. */
export function refineTempo(env: Float32Array, fps: number, about: number, spread = 0.03): number {
  const seconds = env.length / fps;
  // Coarse to fine: read a short stretch first, then the whole song.
  let center = about;
  let width = spread;
  for (const share of [Math.min(1, 30 / seconds), Math.min(1, 90 / seconds), 1]) {
    const part = share === 1 ? env : env.subarray(Math.floor(env.length * (0.5 - share / 2)), Math.floor(env.length * (0.5 + share / 2)));
    const step = 60 / (part.length / fps) / 10;
    let best = center;
    let top = -1;
    for (let bpm = center * (1 - width); bpm <= center * (1 + width); bpm += step) {
      const v = evidence(part, fps, bpm);
      if (v > top) { top = v; best = bpm; }
    }
    center = best;
    width = Math.min(width, (step * 5) / center);
  }
  // Most produced music sits on a whole number.
  const whole = Math.round(center);
  if (Math.abs(center - whole) < 0.12 && evidence(env, fps, whole) > 0.97 * evidence(env, fps, center)) return whole;
  return Math.round(center * 100) / 100;
}

/** Tempos the hits repeat at, most likely first. */
async function guessTempos(env: Float32Array, fps: number, breathe: Breathe): Promise<number[]> {
  const longest = Math.ceil((60 / OWN_BPM_MIN) * fps * 4);
  const middle = env.length > fps * 120 ? env.subarray(Math.floor(env.length / 2 - fps * 60), Math.floor(env.length / 2 + fps * 60)) : env;
  const ac = new Float32Array(longest + 1);
  const shortest = Math.floor((60 / OWN_BPM_MAX) * fps);
  for (let lag = shortest; lag <= longest; lag += 60) {
    ac.set(autocorrelation(middle, lag, Math.min(longest, lag + 59)).subarray(lag), lag);
    await breathe(lag / longest);
  }
  const at = (lag: number): number => {
    const i = Math.floor(lag);
    return i + 1 > longest ? 0 : ac[i] + (ac[i + 1] - ac[i]) * (lag - i);
  };
  const scored: Array<{ bpm: number; score: number }> = [];
  for (let bpm = 70; bpm <= 200; bpm += 0.25) {
    const lag = (60 / bpm) * fps;
    scored.push({ bpm, score: (at(lag) + 0.8 * at(lag * 2) + 0.6 * at(lag * 4) + 0.35 * at(lag / 2)) * taste(bpm) });
  }
  scored.sort((a, b) => b.score - a.score);
  const picks: number[] = [];
  for (const { bpm } of scored) {
    if (picks.every((p) => Math.abs(p / bpm - 1) > 0.03)) picks.push(bpm);
    if (picks.length === 8) break;
  }
  return picks;
}

/** People tap most songs somewhere around 135, so of two tempos that both fit, the nearer one wins. */
const taste = (bpm: number): number => Math.exp(-0.5 * (Math.log2(bpm / 135) / 0.7) ** 2);

/** Every guess is lined up with the whole song. A wrong tempo falls out of step within seconds, a right one never does. */
async function findTempo(env: Float32Array, fps: number, breathe: Breathe): Promise<number> {
  const guesses = await guessTempos(env, fps, (d) => breathe(d * 0.4));
  let best = 120;
  let top = -1;
  for (const [i, guess] of guesses.entries()) {
    const bpm = refineTempo(env, fps, guess);
    const v = evidence(env, fps, bpm) * taste(bpm);
    if (v > top) { top = v; best = bpm; }
    await breathe(0.4 + (0.6 * (i + 1)) / guesses.length);
  }
  return best;
}

/** Average hit strength on a grid of beats. */
function comb(env: Float32Array, fps: number, offset: number, gap: number): number {
  let sum = 0;
  let n = 0;
  for (let t = offset; ; t += gap) {
    const x = (t - LEAD_SEC) * fps;
    const i = Math.floor(x);
    if (i + 1 >= env.length) break;
    if (i >= 0) sum += env[i] + (env[i + 1] - env[i]) * (x - i);
    n += 1;
  }
  return n ? sum / n : 0;
}

/** Like comb, but takes the top of each hit even when it lands a little to one side. */
function crest(env: Float32Array, fps: number, offset: number, gap: number): number {
  let sum = 0;
  let n = 0;
  for (let t = offset; ; t += gap) {
    const from = Math.max(0, Math.round((t - LEAD_SEC - 0.02) * fps));
    const to = Math.round((t - LEAD_SEC + 0.02) * fps);
    if (to >= env.length) break;
    let top = 0;
    for (let i = from; i <= to; i++) if (env[i] > top) top = env[i];
    sum += top;
    n += 1;
  }
  return n ? sum / n : 0;
}

/** Where beat one falls for a known tempo. */
export function findOffset(e: Envelopes, bpm: number): number {
  const beat = 60 / bpm;
  const env = strength(e);
  let best = 0;
  let top = -1;
  for (let t = 0; t < beat; t += 0.002) {
    const v = comb(env, e.fps, t, beat) + 1.5 * comb(e.low, e.fps, t, beat) + 0.5 * comb(env, e.fps, t + beat / 2, beat);
    if (v > top) { top = v; best = t; }
  }
  // The other half of the beat can be just as loud (a bass that answers the kick), so ask all three parts of the sound.
  const lean = (band: Float32Array): number => Math.log((crest(band, e.fps, best, beat) + 1e-6) / (crest(band, e.fps, best + beat / 2, beat) + 1e-6));
  if (0.8 * lean(e.low) + lean(e.mid) + lean(e.high) < 0) best = (best + beat / 2) % beat;
  // Which of the four beats starts the bar: where the low end lands hardest, and where the song changes.
  let bar = 0;
  top = -1;
  for (let k = 0; k < 4; k++) {
    const v = comb(e.low, e.fps, best + k * beat, beat * 4) + 0.6 * comb(e.low, e.fps, best + (k + 2) * beat, beat * 4) + 0.4 * comb(env, e.fps, best + k * beat, beat * 16);
    if (v > top) { top = v; bar = k; }
  }
  // Chords change on beat 1 far more than anywhere else, and tell a loud off-beat bass from the beat. The drums get a say too.
  const chords = e.tones ? chordChanges(e.tones, bpm, best) : [];
  if (chords.length) {
    const vote = chords.map((v, i) => v + (i % 2 === 0 ? 0.2 : 0) + (i === bar * 2 ? 0.2 : 0));
    return Math.round((best + (vote.indexOf(Math.max(...vote)) * beat) / 2) * 1000) / 1000;
  }
  return Math.round((best + bar * beat) * 1000) / 1000;
}

const nth = (values: number[], share: number): number => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
};

/**
 * Where the music stops, in seconds. Hiss after the end is not music, and neither is a lone click after a long silence.
 * A quiet passage or a pause in the middle is kept, because music follows it.
 */
export function musicEnd(e: Envelopes): number {
  const floor = nth(Array.from(e.loud), 0.9) * 0.05;
  let end = 0;
  let from = 0; // start of the sound being walked through
  let before = 0; // where the music ended before that sound
  for (let i = 0; i < e.loud.length; i++) {
    if (e.loud[i] <= floor) continue;
    if (i - end > 6 * e.fps) {
      if (end - from < e.fps && from > 0) end = before;
      before = end;
      from = i;
    }
    end = i + 1;
  }
  if (end - from < e.fps && from > 0) end = before;
  return end / e.fps;
}

/** The 16th steps that carry a hit, and what kind of hit it is. */
export function readAccents(e: Envelopes, bpm: number, offset: number, duration: number): Accent[] {
  const gap = 60 / bpm / 4;
  const reach = Math.min(0.03, gap * 0.35);
  const steps = Math.max(0, Math.floor((Math.min(duration - 1.2, musicEnd(e)) - offset) / gap));
  const peak = (band: Float32Array, t: number): number => {
    let top = 0;
    const to = Math.min(band.length - 1, Math.ceil((t - LEAD_SEC + reach) * e.fps));
    for (let i = Math.max(0, Math.floor((t - LEAD_SEC - reach) * e.fps)); i <= to; i++) if (band[i] > top) top = band[i];
    return top;
  };
  const rows = Array.from({ length: steps }, (_, i) => {
    const t = offset + i * gap;
    return { t, low: peak(e.low, t), mid: peak(e.mid, t), high: peak(e.high, t) };
  });
  const whole = { low: nth(rows.map((r) => r.low), 0.9), mid: nth(rows.map((r) => r.mid), 0.9), high: nth(rows.map((r) => r.high), 0.9) };
  // Only strong hits reach Chill. In a fast song those are the beats alone.
  const calm = bpm >= 130 ? 4 : 2;
  const accents: Accent[] = [];
  const SPAN = 64;
  for (let from = 0; from < steps; from += SPAN) {
    const part = rows.slice(from, from + SPAN);
    // Judge each hit against its own four bars, but never let near-silence count as a hit.
    const mark = (key: 'low' | 'mid' | 'high') => Math.max(nth(part.map((r) => r[key]), 0.9), whole[key] * 0.45) || 1;
    const top = { low: mark('low'), mid: mark('mid'), high: mark('high') };
    part.forEach((r, k) => {
      if (r.t < 0.8) return;
      const step = from + k;
      const low = r.low / top.low;
      const mid = r.mid / top.mid;
      const high = r.high / top.high;
      const onBeat = step % 4 === 0;
      const onEighth = step % 2 === 0;
      const need = onBeat ? 0.45 : onEighth ? 0.6 : 0.78;
      const add = (kind: Accent['kind'], strong: boolean) => accents.push({ time: Math.round(r.t * 1e4) / 1e4, kind, strong });
      if (low >= need) add('kick', low >= 0.62 && step % calm === 0);
      if (mid + high >= need * 2.1 && step % 8 !== 0) add('snare', onBeat && mid + high >= 1.25);
      else if (high >= need) add('hat', high >= 0.75 && onEighth);
      if (mid >= need + 0.1) add('lead', mid >= 0.95);
    });
  }
  return accents;
}

function loudestBars(e: Envelopes, bpm: number, offset: number, duration: number): [number, number] {
  const length = Math.min((60 / bpm) * 32, duration);
  const bar = (60 / bpm) * 4;
  let best = offset;
  let top = -1;
  for (let t = offset; t + length < duration - 1; t += bar) {
    let sum = 0;
    for (let i = Math.floor(t * e.fps); i < Math.min(e.loud.length, (t + length) * e.fps); i += 4) sum += e.loud[i];
    if (sum > top * 1.02) { top = sum; best = t; }
  }
  return [best, Math.min(duration, best + length)];
}

export interface Pinned {
  bpm?: number;
  offset?: number;
}

/** Works out tempo, first beat and hits from the envelopes. Anything the player has set is kept. */
export async function readEnvelopes(e: Envelopes, duration: number, pinned: Pinned = {}, breathe: Breathe = () => {}): Promise<SongReading> {
  const env = strength(e);
  const bpm = pinned.bpm ?? (await findTempo(env, e.fps, (d) => breathe(d * 0.75)));
  await breathe(0.8);
  const offset = pinned.offset ?? findOffset(e, bpm);
  await breathe(0.9);
  let total = 0;
  for (const v of env) total += v;
  const steadiness = Math.min(1, (pull(env, e.fps, bpm / 60)[0] + pull(env, e.fps, bpm / 30)[0]) / (total || 1));
  return { bpm, offset, steadiness, accents: readAccents(e, bpm, offset, duration), preview: loudestBars(e, bpm, offset, duration) };
}

/** How far another copy of a song is shifted from the one these note times were made for. Looks up to 3 s each way. */
export function findShift(e: Envelopes, times: number[]): number {
  const env = strength(e);
  let best = 0;
  let top = -1;
  for (let k = -600; k <= 600; k++) {
    const shift = k * 0.005;
    let sum = 0;
    for (const t of times) {
      const x = (t + shift - LEAD_SEC) * e.fps;
      const i = Math.floor(x);
      if (i >= 0 && i + 1 < env.length) sum += env[i] + (env[i + 1] - env[i]) * (x - i);
    }
    // Loops repeat every bar, so of two equal places the nearer one is right.
    const v = sum * (1 - Math.abs(shift) * 0.05);
    if (v > top) { top = v; best = shift; }
  }
  return best;
}

/** Lines a tapped tempo up with the song. */
export const settleTempo = (e: Envelopes, tapped: number): number => refineTempo(strength(e), e.fps, tapped, 0.04);

export async function readSong(samples: Float32Array, rate: number, pinned: Pinned = {}, breathe: Breathe = () => {}): Promise<SongReading> {
  const e = await envelopes(samples, rate, (d) => breathe(d * 0.75));
  return readEnvelopes(e, samples.length / rate, pinned, (d) => breathe(0.75 + d * 0.25));
}
