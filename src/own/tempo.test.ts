import { describe, expect, it } from 'vitest';
import { chartFromAccents } from '../songs/chart';
import { envelopes, findShift, musicEnd, readSong } from './tempo';

const RATE = 11025;

/** A plain kick, snare and hat loop. */
function beat(bpm: number, first: number, seconds: number, drift = 0): Float32Array {
  const out = new Float32Array(RATE * seconds);
  const hit = (t: number, hz: number, decay: number, level: number, noise: boolean) => {
    const from = Math.round(t * RATE);
    for (let i = 0; i < RATE * 0.2 && from + i < out.length; i++) {
      const tone = noise ? Math.sin(i * i * 12.9898) : Math.sin((2 * Math.PI * hz * i) / RATE);
      out[from + i] += tone * level * Math.exp(-i / (RATE * decay));
    }
  };
  let t = first;
  for (let step = 0; t < seconds - 0.3; step++) {
    if (step % 4 === 0) hit(t, 60, 0.06, 0.9, false);
    if (step % 8 === 4) hit(t, 200, 0.05, 0.5, true);
    if (step % 2 === 0) hit(t, 4000, 0.015, 0.2, true);
    t += 60 / (bpm + drift * Math.sin(step * 0.05)) / 4;
  }
  return out;
}

describe('reading a song', () => {
  for (const [bpm, first] of [[128, 0.4], [90, 0.15], [174, 0.31], [121.5, 0.2]] as const) {
    it(`finds ${bpm} BPM and the first beat`, async () => {
      const song = await readSong(beat(bpm, first, 60), RATE);
      const ratio = song.bpm / bpm;
      expect([0.5, 1, 2].some((r) => Math.abs(ratio / r - 1) < 0.0004)).toBe(true);
      const gap = 60 / Math.max(song.bpm, bpm);
      const off = (song.offset - first) / gap;
      expect(Math.abs(off - Math.round(off)) * gap).toBeLessThan(0.012);
    });
  }

  it('puts notes on the drums and gives harder levels more of them', async () => {
    const song = await readSong(beat(128, 0.4, 60), RATE);
    const count = (['chill', 'normal', 'hard'] as const).map((d) => chartFromAccents(song.accents, d, 'own:test', song.bpm).length);
    expect(count[0]).toBeGreaterThan(50);
    expect(count[1]).toBeGreaterThan(count[0]);
    expect(count[2]).toBeGreaterThan(count[1]);
  });

  it('hears beat 1 where the chords change, not where the kick is loudest', async () => {
    const song = beat(120, 0, 64);
    const chords = [[220, 277, 330], [147, 185, 220], [165, 208, 247], [196, 247, 294]];
    // The chords change on the drum loop's third beat.
    for (let i = 0; i < song.length; i++) {
      const t = i / RATE;
      for (const hz of chords[(Math.floor((t - 1) / 2) + 4) % 4]) song[i] += 0.12 * Math.sin(2 * Math.PI * hz * t);
    }
    const read = await readSong(song, RATE, { bpm: 120, offset: 0 });
    expect(read.offset).toBe(0); // A beat set by the player is kept.
    const found = await readSong(song, RATE);
    const bar = (60 / found.bpm) * 4;
    const off = (found.offset - 1) / Math.min(bar, 2);
    expect(Math.abs(off - Math.round(off)) * 2).toBeLessThan(0.02);
  });

  it('paces a busy song on the easier levels, and keeps all of it on Expert', async () => {
    const { accents, bpm, offset } = await readSong(beat(174, 0.31, 60), RATE);
    const count = (level: 'chill' | 'normal' | 'hard' | 'expert', bars?: number) => chartFromAccents(accents, level, 'own:test', bpm, bars).length;
    expect(count('chill', offset)).toBeLessThan(1.9 * 60);
    expect(count('normal', offset)).toBeLessThan(count('normal'));
    expect(count('chill', offset)).toBeGreaterThan(50);
    expect(count('normal', offset)).toBeGreaterThan(count('chill', offset));
    expect(count('hard', offset)).toBeGreaterThanOrEqual(count('normal', offset));
    expect(count('expert', offset)).toBeGreaterThanOrEqual(count('hard', offset));
  });

  /** 60 s of music, then `seconds` more filled by `fill`. */
  const longer = (seconds: number, fill: (t: number) => number): Float32Array => {
    const song = beat(128, 0.4, 60);
    const out = new Float32Array(song.length + seconds * RATE);
    out.set(song);
    for (let i = song.length; i < out.length; i++) out[i] = fill((i - song.length) / RATE);
    return out;
  };
  const hiss = (i: number): number => Math.sin(i * i * 12.9898);

  for (const [what, fill] of [
    ['silence', () => 0],
    ['hiss', (t: number) => 0.004 * hiss(t * RATE)],
    ['a lone click', (t: number) => (t > 30 && t < 30.01 ? 0.5 : 0)],
  ] as const) {
    it(`puts no notes in ${what} after the music`, async () => {
      const song = await readSong(longer(45, fill), RATE);
      const last = song.accents[song.accents.length - 1].time;
      expect(last).toBeGreaterThan(58);
      expect(last).toBeLessThan(61);
    });
  }

  it('keeps music that comes back after a silent break', async () => {
    const again = beat(128, 0.4, 60);
    const e = await envelopes(longer(50, (t) => (t > 20 ? again[Math.round((t - 20) * RATE)] ?? 0 : 0)), RATE);
    expect(musicEnd(e)).toBeGreaterThan(108);
  });

  it('keeps the tempo and first beat a player has set', async () => {
    const song = await readSong(beat(128, 0.4, 30), RATE, { bpm: 64, offset: 0.9 });
    expect(song.bpm).toBe(64);
    expect(song.offset).toBe(0.9);
    expect(song.accents.every((a) => a.time >= 0.8)).toBe(true);
  });

  it('lines notes up with a copy that starts later', async () => {
    const times = (await readSong(beat(128, 0.4, 30), RATE)).accents.filter((a) => a.strong).map((a) => a.time);
    const later = await envelopes(beat(128, 0.63, 30), RATE);
    expect(Math.abs(findShift(later, times) - 0.23)).toBeLessThan(0.012);
  });

  it('knows when a song wanders off the beat, and copes with silence', async () => {
    const steady = await readSong(beat(120, 0.2, 60), RATE);
    const loose = await readSong(beat(120, 0.2, 60, 14), RATE);
    expect(loose.steadiness).toBeLessThan(steady.steadiness * 0.6);
    const silence = await readSong(new Float32Array(RATE * 20), RATE);
    expect(Number.isFinite(silence.bpm) && Number.isFinite(silence.offset)).toBe(true);
  });
});
