import { describe, expect, it } from 'vitest';
import { CHARACTER_LIST } from '../dancers/characters';
import { SpectrumReader } from '../sound/spectrum';
import { boardAt, cycle, DROP_MS, songsOf } from './stage-menu';
import { TRACK_LIST } from '../songs/tracks';

describe('stage menu', () => {
  it('reaches every song through its dancer, once', () => {
    const listed = CHARACTER_LIST.flatMap(songsOf);
    expect([...listed].sort()).toEqual([...TRACK_LIST].sort());
    for (const who of CHARACTER_LIST) expect(songsOf(who).length).toBeGreaterThan(0);
  });

  it('wraps at both ends', () => {
    expect(cycle(['a', 'b', 'c'], 'c', 1)).toBe('a');
    expect(cycle(['a', 'b', 'c'], 'a', -1)).toBe('c');
  });

  it('drops the board in on play and lifts it on return', () => {
    expect(boardAt('menu', 0)).toBe(0);
    expect(boardAt('drop', 0)).toBe(0);
    expect(boardAt('drop', DROP_MS)).toBe(1);
    expect(boardAt('play', 0)).toBe(1);
    expect(boardAt('rise', 0)).toBe(1);
    expect(boardAt('rise', 5000)).toBe(0);
  });
});

describe('menu equalizer', () => {
  it('raises the bar that matches the tone and stays flat in silence', () => {
    const rate = 44100;
    const hz = 48 * (9000 / 48) ** (12 / 23);
    const tone = Float32Array.from({ length: rate }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate));
    const reader = new SpectrumReader();
    const read = (data: Float32Array) => [...reader.read({ sampleRate: rate, getChannelData: () => data } as unknown as AudioBuffer, 0.5, 24)];
    const bars = read(tone);
    expect(bars[12]).toBe(Math.max(...bars));
    expect(bars[2]).toBeLessThan(bars[12]);
    expect(read(new Float32Array(rate)).every((v) => v < 0.05)).toBe(true);
  });
});
