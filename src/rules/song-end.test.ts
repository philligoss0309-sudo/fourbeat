import { describe, expect, it } from 'vitest';
import { Run, runEnd, TAIL_SECONDS } from './game';
import { TRACK_LIST, buildTrack } from '../songs/tracks';
import { chartFromAccents, generateYoutubeChart } from '../songs/chart';
import { noteEnd } from './holds';
import { DIFFICULTIES, type Note } from './types';

const notes = (...times: number[]): Note[] => times.map((time) => ({ time, lane: 0, judged: false, skipped: false }));
const start = (chart: Note[], duration: number): Run => {
  const run = new Run();
  run.load(chart, { bpm: 120, duration, difficulty: 'normal', mode: 'synth' });
  return run;
};

describe('the end of a song', () => {
  it('comes soon after the last note when the music file goes on', () => {
    const run = start(notes(1, 2, 60), 180);
    run.update(63.9);
    expect(run.status).toBe('playing');
    run.update(64.1);
    expect(run.status).toBe('results');
    expect(run.score.miss).toBe(3);
  });

  it('never comes during a gap in the middle', () => {
    const run = start(notes(1, 2, 90), 100);
    run.update(60);
    expect(run.status).toBe('playing');
  });

  it('still comes with the file when notes run up to it', () => {
    expect(runEnd(notes(1, 99), 100)).toBe(100);
    expect(start(notes(1, 99), 100).duration).toBe(100);
  });

  it('is not moved by a tutorial lesson with few notes', () => {
    const run = start(notes(1, 2, 80), 90);
    run.replaceNotes(notes(10));
    run.update(40);
    expect(run.status).toBe('playing');
  });

  it('leaves no long empty stretch on any built-in song, and does not shorten YouTube', () => {
    for (const id of TRACK_LIST) {
      const track = buildTrack(id);
      const chart = chartFromAccents(track.accents, 'chill', `synth:${id}`, track.bpm);
      expect(runEnd(chart, track.duration) - Math.max(...chart.map(noteEnd))).toBeLessThanOrEqual(TAIL_SECONDS + 1e-6);
    }
    for (const level of DIFFICULTIES) expect(runEnd(generateYoutubeChart('abc', 100, level, 200), 200)).toBe(200);
  });
});
