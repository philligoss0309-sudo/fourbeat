import { describe, expect, it } from 'vitest';
import { chartFromAccents } from '../songs/chart';
import { Run, scoreMultiplier } from './game';
import { accuracyOf } from './grade';
import { DROP_GROOVE, fitHolds, HOLD_BASE, HOLD_MIN, HOLD_REST, noteEnd } from './holds';
import { decodeChart, encodeChart, readCharts, tidy, TICKS, type DrawnNote } from '../own/chart';
import { buildTrack, TRACK_LIST } from '../songs/tracks';
import { DIFFICULTIES, type Note } from './types';
import { liveClearStatus } from '../versions/v11';
import { gradePhrase, PHRASES } from '../menu/tutorial';
import { parseVocalChartNotes, type VocalChartFileRaw } from '../versions/v15';

const note = (time: number, lane = 0, hold?: number): Note => ({ time, lane, judged: false, skipped: false, ...(hold ? { hold } : {}) });
const DOWN = [true, false, false, false];
const UP = [false, false, false, false];
const start = (...notes: Note[]): Run => {
  const run = new Run();
  run.load(notes, { bpm: 120, duration: 60, difficulty: 'normal', mode: 'synth' });
  return run;
};
const play = (run: Run, from: number, to: number, pressed: boolean[]): void => {
  for (let t = from; t <= to + 1e-9; t += 1 / 60) run.update(t, pressed);
};

describe('holding a note', () => {
  it('pays when the lane stays pressed to the end', () => {
    const run = start(note(1, 0, 1), note(10, 1));
    expect(run.tryHit(0, 1)).toBe('perfect');
    const { score, groove } = run.score;
    play(run, 1, 2.05, DOWN);
    expect(run.score.held).toBe(1);
    expect(run.score.score).toBe(score + Math.round(HOLD_BASE * scoreMultiplier(1, groove)));
    expect(run.lastHold).toMatchObject({ lane: 0, done: true });
    expect(liveClearStatus(run.score)).toBe('ap');
  });

  it('forgives a short slip, and letting go just before the end', () => {
    const run = start(note(1, 0, 1), note(10, 1));
    run.tryHit(0, 1);
    play(run, 1, 1.3, DOWN);
    play(run, 1.31, 1.42, UP);
    run.whiff(0, 1.43); // the press that catches it again
    play(run, 1.43, 1.85, DOWN);
    play(run, 1.86, 2.1, UP);
    expect(run.score).toMatchObject({ held: 1, combo: 1, miss: 0 });
    expect(run.score.stray).toBeUndefined();
  });

  it('ends the streak when let go early, for less than a miss', () => {
    const run = start(note(1, 0, 2), note(10, 1));
    run.tryHit(0, 1);
    const { groove } = run.score;
    play(run, 1, 1.5, DOWN);
    play(run, 1.51, 2, UP);
    expect(run.score).toMatchObject({ dropped: 1, combo: 0, miss: 0, groove: groove - DROP_GROOVE });
    expect(run.score.held).toBeUndefined();
    run.whiff(0, 2.2); // a late grab costs nothing more
    expect(run.score.stray).toBeUndefined();
    expect(liveClearStatus(run.score)).toBeNull();
    expect(accuracyOf(run.score)).toBeCloseTo(100 / 1.5);
  });

  it('asks nothing more of a hold whose start was missed', () => {
    const run = start(note(1, 0, 1), note(10, 1));
    play(run, 1, 2.5, UP);
    expect(run.score).toMatchObject({ miss: 1 });
    expect(run.score.dropped).toBeUndefined();
  });

  it('gives time to press again after a pause', () => {
    const run = start(note(1, 0, 3), note(10, 1));
    run.tryHit(0, 1);
    play(run, 1, 1.5, DOWN);
    run.easeHolds(1.5);
    play(run, 1.51, 2.3, UP);
    play(run, 2.31, 4.1, DOWN);
    expect(run.score.held).toBe(1);
  });

  it('holds by itself in the auto-play showcase, and starts over cleanly', () => {
    const run = start(note(1, 0, 1), note(10, 1));
    run.hitExact(run.notes[0]!);
    play(run, 1, 2.1, UP);
    expect(run.score.held).toBe(1);
    run.reset();
    expect(run.notes[0]!.held).toBeUndefined();
    expect(run.score.held).toBeUndefined();
  });

  it('does not end the song in the middle of a last hold', () => {
    const run = new Run();
    run.load([note(1, 0, 4)], { bpm: 120, duration: 1.5, difficulty: 'normal', mode: 'synth' });
    run.tryHit(0, 1);
    play(run, 1, 4.9, DOWN);
    expect(run.status).toBe('playing');
    play(run, 4.9, 6, DOWN);
    expect(run.status).toBe('results');
    expect(run.score.held).toBe(1);
  });
});

describe('charts with holds', () => {
  it('cuts a hold short of the next note in its lane', () => {
    const [a, , c] = fitHolds([note(1, 0, 2), note(2, 0), note(3, 1, 0.1)]);
    expect(noteEnd(a!)).toBeCloseTo(2 - HOLD_REST);
    expect(c!.hold).toBeUndefined();
  });

  it('reads them from a chart file, and gives each song its own Expert', () => {
    const file = { difficulties: { hard: { notes: [{ timeSec: 1, lane: 0 }] }, expert: { notes: [{ timeSec: 1, lane: 2, type: 'hold', durationSec: 0.8 }] } } } as unknown as VocalChartFileRaw;
    expect(parseVocalChartNotes(file, 'expert')).toMatchObject([{ time: 1, lane: 2, hold: 0.8 }]);
  });

  it('are playable with two thumbs on every made chart, and rise with the difficulty', () => {
    for (const id of TRACK_LIST) {
      const track = buildTrack(id);
      let last = 0;
      for (const level of DIFFICULTIES) {
        const notes = chartFromAccents(track.accents, level, `synth:${id}`, track.bpm);
        expect(notes.length).toBeGreaterThan(last);
        last = notes.length;
        for (const h of notes.filter((n) => n.hold)) {
          expect(h.hold).toBeGreaterThanOrEqual(HOLD_MIN);
          const under = notes.filter((n) => n !== h && n.time > h.time - 0.01 && n.time <= noteEnd(h));
          expect(under.some((n) => n.lane === h.lane || n.hold)).toBe(false);
          expect(new Set(under.map((n) => n.time)).size).toBe(under.length);
        }
      }
    }
  });
});

describe('drawn charts with holds', () => {
  const base = { title: 'A', artist: 'B', bpm: 120, offset: 0.5, duration: 90 };
  const chart: DrawnNote[] = [[0, 0, 48], [24, 1], [96, 0]];

  it('survive a link, together with Expert', () => {
    const code = encodeChart({ ...base, charts: { hard: chart, expert: [[0, 3]] } });
    expect(code[0]).toBe('2');
    expect(decodeChart(code)!.charts).toEqual({ hard: chart, expert: [[0, 3]] });
  });

  it('keep the old link format when they need nothing new', () => {
    expect(encodeChart({ ...base, charts: { hard: [[0, 0], [24, 1]] } })[0]).toBe('1');
  });

  it('trim a hold that runs into the next note, and survive saving', () => {
    expect(tidy([[0, 0, 96], [TICKS * 2, 0]])).toEqual([[0, 0, TICKS * 2 - 6], [TICKS * 2, 0]]);
    expect(readCharts(JSON.parse(JSON.stringify({ hard: chart })))).toEqual({ hard: chart });
    expect(readCharts({ hard: [[0, 0, 'x']] })).toEqual({ hard: [[0, 0]] });
  });
});

describe('the holds lesson', () => {
  it('passes on held notes, not on hits alone', () => {
    const hits = PHRASES.holds.map(([time]) => ({ time, deltaMs: 0, judgement: 'perfect' as const }));
    expect(gradePhrase('holds', hits, 0, false, 0).pass).toBe(false);
    expect(gradePhrase('holds', hits, 0, false, 3).pass).toBe(true);
  });
});
