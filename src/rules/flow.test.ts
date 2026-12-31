import { describe, expect, it } from 'vitest';
import { countStep, countWord, pauseLoop, planKickoff, planRewind, REWIND_SEC } from './flow';
import { CHORUS_PREVIEWS } from '../versions/v11';
import { TRACK_LIST, trackMeta } from '../songs/tracks';

const grid = (id: (typeof TRACK_LIST)[number]) => ({ bpm: trackMeta(id).bpm, offset: trackMeta(id).firstBeatOffset });
const offBeat = (seconds: number, bpm: number) => {
  const beats = (seconds * bpm) / 60;
  return Math.abs(beats - Math.round(beats)) * (60 / bpm);
};

describe('count in over the menu music', () => {
  it('puts every word on the beat of what is playing, for every song and tap moment', () => {
    for (const id of TRACK_LIST) {
      const song = grid(id);
      for (let tap = 0; tap < 4; tap += 0.37) {
        const position = CHORUS_PREVIEWS[id].startSec + tap;
        const k = planKickoff(song, 1, { ...song, position });
        expect(k.three).toBeGreaterThanOrEqual(0.119);
        expect(k.three).toBeLessThan(0.121 + 60 / song.bpm);
        for (const at of [k.three, k.three + k.step, k.go]) expect(offBeat(position + at - song.offset, song.bpm)).toBeLessThan(0.002);
      }
    }
  });

  it('starts the song so its own beat lands on GO', () => {
    for (const id of TRACK_LIST) {
      const song = grid(id);
      const k = planKickoff(song);
      expect(offBeat(k.go - k.songStart - song.offset, song.bpm)).toBeLessThan(0.002);
      expect(Math.abs(k.go - k.songStart)).toBeLessThanOrEqual(30 / song.bpm + 1e-9);
      expect(k.songStart).toBeGreaterThan(0.5);
    }
  });

  it('leaves room for each word on fast songs', () => {
    for (const id of TRACK_LIST) expect(countStep(trackMeta(id).bpm)).toBeGreaterThanOrEqual(0.38);
  });
});

describe('pause and resume', () => {
  it('rewinds before the pause point and lands GO on the beat just before it', () => {
    for (const id of TRACK_LIST) {
      const song = grid(id);
      for (const pausedAt of [0.05, 1, 3.3, 27.91, 60]) {
        const r = planRewind(song, pausedAt);
        const goSong = r.from + (r.go - r.songAt);
        expect(r.from).toBeGreaterThanOrEqual(0);
        expect(r.from).toBeLessThanOrEqual(pausedAt);
        expect(offBeat(goSong - song.offset, song.bpm)).toBeLessThan(0.002);
        expect(goSong).toBeLessThanOrEqual(pausedAt + 1e-6);
        expect(pausedAt - goSong).toBeLessThan(60 / song.bpm + 1e-6);
        expect(r.songAt).toBeGreaterThanOrEqual(REWIND_SEC);
        expect(r.three).toBeGreaterThan(0.1);
        expect(r.go).toBeLessThan(6);
      }
    }
  });

  it('never rewinds out of a section', () => {
    expect(planRewind({ bpm: 120, offset: 0 }, 41, 40).from).toBe(40);
  });

  it('loops whole bars around the pause point', () => {
    for (const id of TRACK_LIST) {
      const song = grid(id);
      for (const pausedAt of [0.05, 2, 27.91, 60]) {
        const loop = pauseLoop(song, pausedAt);
        expect(loop.end).toBeGreaterThan(pausedAt);
        expect(loop.start).toBeGreaterThanOrEqual(0);
        expect(loop.end - loop.start).toBeGreaterThan(0.3);
        expect(loop.end - loop.start).toBeLessThan((60 / song.bpm) * 16 + 0.001);
      }
    }
  });

  it('shows the words in order, then clears', () => {
    expect([-0.1, 0, 0.5, 1, 1.5, 2.1, 2.3].map((t) => countWord(t, 0.5))).toEqual(['', '3', '2', '1', 'GO', 'GO', '']);
  });
});
