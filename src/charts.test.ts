import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { builtInNotes } from './charts';
import { Run } from './game';
import { TRACK_LIST, buildTrack } from './tracks';
import type { Difficulty, Note, TrackId } from './types';
import { recordPersonalBest } from './v11';
import { decodeGhostBlob, encodeGhostBlob, recordGhostReplay, type GhostReplay } from './v12';
import { parseVocalChartNotes } from './v15';

const LEVELS = ['chill', 'normal', 'hard'] as const;
const inCode = TRACK_LIST.filter((id) => !buildTrack(id).chartSrc);

/** The notes a player gets, from the code or from the chart file. */
function shipped(id: TrackId, level: Difficulty): Note[] {
  const track = buildTrack(id);
  if (!track.chartSrc) return builtInNotes(track, level)!;
  return parseVocalChartNotes(JSON.parse(readFileSync('public/' + track.chartSrc.slice(2).split('?')[0], 'utf8')), level);
}

describe('the shipped charts', () => {
  it('has a written chart for every song without a chart file', () => {
    expect(inCode).toHaveLength(8);
    for (const id of inCode) for (const level of LEVELS) expect(builtInNotes(buildTrack(id), level)!.length).toBeGreaterThan(80);
    expect(builtInNotes({ ...buildTrack('neon-03') }, 'hard')).toBeNull();
  });

  it('uses all four lanes evenly on every song and level', () => {
    for (const id of TRACK_LIST) {
      for (const level of LEVELS) {
        const notes = shipped(id, level);
        for (let lane = 0; lane < 4; lane++) {
          expect(notes.filter((n) => n.lane === lane).length / notes.length, `${id} ${level} lane ${lane}`).toBeGreaterThan(0.12);
        }
      }
    }
  });

  it('gets busier from level to level, and stays within what each level should ask for', () => {
    for (const id of TRACK_LIST) {
      const rate = LEVELS.map((level) => {
        const notes = shipped(id, level);
        return notes.length / (notes[notes.length - 1].time - notes[0].time);
      });
      expect(rate[0], id).toBeLessThan(1.8);
      expect(rate[1], id).toBeGreaterThan(rate[0] * 1.3);
      expect(rate[1], id).toBeLessThan(3.4);
      expect(rate[2], id).toBeGreaterThan(rate[1] * 1.25);
      expect(rate[2], id).toBeLessThan(5.3);
    }
  });

  it('is playable: on the grid, no more than two at once, and time to repeat a lane', () => {
    const repeat = { chill: 0.55, normal: 0.3, hard: 0.16 };
    for (const id of TRACK_LIST) {
      const track = buildTrack(id);
      const step = 15 / track.bpm;
      for (const level of LEVELS) {
        const notes = shipped(id, level);
        const last = [-9, -9, -9, -9];
        const together = new Map<number, number>();
        for (const note of notes) {
          const at = (note.time - track.firstBeatOffset) / step;
          expect(Math.abs(at - Math.round(at))).toBeLessThan(0.02);
          together.set(Math.round(at), (together.get(Math.round(at)) ?? 0) + 1);
          expect(note.time - last[note.lane], `${id} ${level} at ${note.time}`).toBeGreaterThan(repeat[level]);
          last[note.lane] = note.time;
        }
        expect(Math.max(...together.values())).toBeLessThanOrEqual(level === 'chill' ? 1 : 2);
        expect(notes[0].time).toBeGreaterThan(1);
        expect(notes[notes.length - 1].time).toBeLessThan(track.duration - 0.5);
      }
    }
  });
});

describe('a flawless run', () => {
  it('is possible on every chart: hitting each note on time leaves no miss', () => {
    for (const id of TRACK_LIST) {
      const track = buildTrack(id);
      for (const level of LEVELS) {
        const run = new Run();
        const notes = shipped(id, level);
        run.load(notes, { bpm: track.bpm, duration: track.duration, difficulty: level, mode: 'synth' });
        for (const note of notes) {
          run.update(note.time);
          expect(run.tryHit(note.lane, note.time), `${id} ${level} at ${note.time}`).toBe('perfect');
        }
        expect([run.score.miss, run.score.maxCombo]).toEqual([0, notes.length]);
      }
    }
  });
});

describe('bests set on an older chart', () => {
  const run = (score: number, accuracy: number, chart?: number) => ({ score, accuracy, grade: 'A' as const, clear: null, chart });

  it('can be beaten on a chart with fewer notes, by accuracy', () => {
    const old = recordPersonalBest({}, 'neon-02', 'chill', run(900_000, 93)).next;
    expect(recordPersonalBest(old, 'neon-02', 'chill', run(500_000, 92, 4)).improved).toBe(false);
    const { next, improved } = recordPersonalBest(old, 'neon-02', 'chill', run(500_000, 94, 4));
    expect(improved).toBe(true);
    expect(recordPersonalBest(next, 'neon-02', 'chill', run(490_000, 95, 4)).improved).toBe(false);
  });

  it('works the same way for ghosts, and a shared ghost keeps its edition', () => {
    const ghost = (score: number, accuracy: number, chart?: number): GhostReplay => ({
      v: 1, trackKey: 'neon-02', trackTitle: 'x', difficulty: 'chill', characterId: 'neon', score, accuracy, grade: 'A', maxCombo: 9, samples: [], createdAt: '2026-12-30', chart,
    });
    const old = recordGhostReplay({}, ghost(900_000, 93)).next;
    expect(recordGhostReplay(old, ghost(500_000, 92, 4)).improved).toBe(false);
    expect(recordGhostReplay(old, ghost(500_000, 94, 4)).improved).toBe(true);
    expect(decodeGhostBlob(encodeGhostBlob(ghost(5, 90, 4)))?.chart).toBe(4);
  });
});
