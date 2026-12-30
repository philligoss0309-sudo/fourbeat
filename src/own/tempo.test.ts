import { describe, expect, it } from 'vitest';
import { chartFromAccents } from '../chart';
import { envelopes, findShift, readSong } from './tempo';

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
