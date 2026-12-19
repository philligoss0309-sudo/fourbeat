import { describe, expect, it } from 'vitest';
import { chartFromAccents, generateYoutubeChart } from './chart';
import { Run } from './game';
import { buildTrack } from './tracks';
import { HOLD_GRACE, type Note } from './types';

function holdNote(time: number, lane: number, duration: number): Note {
  return { time, lane, judged: false, skipped: false, duration };
}

function start(notes: Note[]): Run {
  const run = new Run();
  run.load(notes, { bpm: 120, duration: 8, difficulty: 'normal', mode: 'synth' });
  return run;
}

describe('hold notes', () => {
  it('judges the hold head with the normal timing window', () => {
    const run = start([holdNote(1, 0, 1)]);
    expect(run.tryHit(0, 1)).toBe('perfect');
    expect(run.notes[0]?.holding).toBe(true);
    expect(run.score.combo).toBe(1);
    expect(run.score.perfect).toBe(1);
    expect(run.holdingLane(0)).toBe(true);
  });

  it('ticks bonus score and groove while the hold stays down', () => {
    const run = start([holdNote(1, 1, 1.5)]);
    run.tryHit(1, 1);
    const afterHead = run.score.score;
    const groove = run.score.groove;
    run.update(1.3, [false, true, false, false]);
    expect(run.notes[0]?.holding).toBe(true);
    expect(run.score.score).toBeGreaterThan(afterHead);
    expect(run.score.groove).toBeGreaterThan(groove);
    expect(run.score.combo).toBe(1);
  });

  it('completes a hold released inside the grace window', () => {
    const run = start([holdNote(1, 2, 1)]);
    run.tryHit(2, 1);
    const before = run.score.score;
    run.release(2, 2 - HOLD_GRACE + 0.01);
    expect(run.notes[0]?.holding).toBe(false);
    expect(run.notes[0]?.holdDone).toBe(true);
    expect(run.notes[0]?.holdBroken).toBe(false);
    expect(run.score.combo).toBe(1);
    expect(run.score.score).toBeGreaterThan(before);
    expect(run.lastHold?.kind).toBe('complete');
  });

  it('breaks a hold released well before the tail without adding a miss', () => {
    const run = start([holdNote(1, 0, 1.5)]);
    run.tryHit(0, 1);
    run.update(1.2, [true, false, false, false]);
    const misses = run.score.miss;
    run.release(0, 1.4);
    expect(run.notes[0]?.holdBroken).toBe(true);
    expect(run.notes[0]?.holding).toBe(false);
    expect(run.score.combo).toBe(0);
    expect(run.score.miss).toBe(misses);
    expect(run.lastHold?.kind).toBe('break');
  });

  it('holds one lane while another lane taps, including a second hold', () => {
    const run = start([holdNote(1, 0, 1.2), { time: 1.2, lane: 3, judged: false, skipped: false, duration: 0 }, holdNote(1.4, 2, 0.8)]);
    expect(run.tryHit(0, 1)).toBe('perfect');
    run.update(1.15, [true, false, false, false]);
    expect(run.tryHit(3, 1.2)).toBe('perfect');
    expect(run.holdingLane(0)).toBe(true);
    expect(run.score.combo).toBe(2);
    expect(run.tryHit(2, 1.4)).toBe('perfect');
    expect(run.holdingLane(0)).toBe(true);
    expect(run.holdingLane(2)).toBe(true);
    run.update(1.55, [true, false, true, false]);
    expect(run.holdingLane(0)).toBe(true);
    run.release(0, 2.2);
    run.release(2, 2.2);
    expect(run.notes[0]?.holdDone).toBe(true);
    expect(run.notes[2]?.holdDone).toBe(true);
    expect(run.score.combo).toBe(3);
    expect(run.score.miss).toBe(0);
  });

  it('keeps generated holds off other notes on the same lane', () => {
    const track = buildTrack('atrial');
    const charts = [
      chartFromAccents(track.accents, 'normal', 'synth:atrial', track.bpm),
      generateYoutubeChart('dQw4w9WgXcQ', 128, 'hard', 90),
    ];
    for (const notes of charts) {
      const holds = notes.filter((note) => (note.duration || 0) > 0);
      expect(holds.length).toBeGreaterThan(0);
      for (const hold of holds) {
        expect(hold.duration || 0).toBeGreaterThan(0.2);
        expect(hold.duration || 0).toBeLessThanOrEqual((60 / (notes === charts[0] ? track.bpm : 128)) * 3 + 1e-6);
        const end = hold.time + (hold.duration || 0);
        for (const other of notes) {
          if (other === hold || other.lane !== hold.lane) continue;
          expect(other.time < hold.time - 1e-4 || other.time > end + 0.05).toBe(true);
        }
      }
    }
  });
});
