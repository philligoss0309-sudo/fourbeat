import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateYoutubeChart } from './chart';
import { builtInNotes } from './charts';
import { Run } from './game';
import { forThumbs, playsByTouch, shareThumbs, thinDoubles, THUMB_REST } from './holds';
import { normalizeVisualSettings } from './settings';
import { buildTrack, TRACK_LIST } from './tracks';
import { STEP_ORDER, TutorialCoach } from './tutorial';
import { DIFFICULTIES, type Difficulty, type Note } from './types';
import { parseVocalChartNotes } from './v15';

const DOWN = [true, true, true, true];

function chartOf(id: (typeof TRACK_LIST)[number], difficulty: Difficulty): Note[] {
  const track = buildTrack(id);
  if (!track.chartSrc) return builtInNotes(track, difficulty)!;
  const file = track.chartSrc.replace(/^\.?\//, '').split('?')[0];
  return parseVocalChartNotes(JSON.parse(readFileSync(`public/${file}`, 'utf8')), difficulty);
}

/** Same thumb twice within THUMB_REST. A pair on one side would show up as a gap of 0. */
const rushed = (notes: readonly Note[]): number[] => {
  const last = [-9, -9];
  const gaps: number[] = [];
  for (const note of notes) {
    const side = note.lane < 2 ? 0 : 1;
    if (note.time - last[side]! < THUMB_REST) gaps.push(note.time - last[side]!);
    last[side] = note.time;
  }
  return gaps;
};

const perfectScore = (notes: Note[], difficulty: Difficulty): number => {
  const run = new Run();
  run.load(notes, { bpm: 120, duration: 400, difficulty, mode: 'synth' });
  for (const note of notes) {
    run.update(note.time, DOWN);
    run.tryHit(note.lane, note.time);
  }
  run.update(notes[notes.length - 1]!.time + 7, DOWN);
  return run.score.score;
};

describe('playing by touch', () => {
  it('goes by what played last, then by the screen', () => {
    expect(playsByTouch(null, false, true)).toBe(true);
    expect(playsByTouch(null, true, true)).toBe(false);
    expect(playsByTouch(null, false, false)).toBe(false);
    expect(playsByTouch('keys', false, true)).toBe(false);
    expect(playsByTouch('pad', true, true)).toBe(false);
    expect(playsByTouch('touch', true, false)).toBe(true);
  });
  it('keeps holds off unless the player asks for them', () => {
    expect(normalizeVisualSettings({}).touchHolds).toBe(false);
    expect(normalizeVisualSettings({ touchHolds: true }).touchHolds).toBe(true);
  });
  it('pays a tapped hold like a finished one, and a missed one nothing', () => {
    const note = (extra: object): Note => ({ time: 1, lane: 0, judged: false, skipped: false, ...extra });
    expect(perfectScore(forThumbs([note({ hold: 1 })]), 'normal')).toBe(perfectScore([note({ hold: 1 })], 'normal'));
    const run = new Run();
    run.load(forThumbs([note({ hold: 1 })]), { bpm: 120, duration: 9, difficulty: 'normal', mode: 'synth' });
    run.update(3, DOWN);
    expect(run.score.score).toBe(0);
    expect(run.score.held ?? 0).toBe(0);
  });
  it('has no hold lesson in the tutorial', () => {
    const host = { setNotes() {}, holds: false } as never;
    expect(new TutorialCoach(host)['order']).toEqual(STEP_ORDER.filter((id) => id !== 'holds'));
  });
});

describe('every chart under two thumbs', () => {
  for (const difficulty of DIFFICULTIES) {
    it(`${difficulty}: same notes, no holds, same top score, no rushed runs`, () => {
      for (const id of TRACK_LIST) {
        const full = chartOf(id, difficulty);
        const taps = shareThumbs(forThumbs(full));
        expect(taps.map((n) => n.time)).toEqual(full.map((n) => n.time));
        expect(taps.some((n) => n.hold !== undefined)).toBe(false);
        const best = perfectScore(full.map((n) => ({ ...n })), difficulty);
        const ratio = perfectScore(taps.map((n) => ({ ...n })), difficulty) / best;
        const left = rushed(taps);
        if (process.env.SHOW) console.log(difficulty, id, 'moved', taps.filter((n, i) => n.lane !== full[i]!.lane).length, '/', full.length, 'rushed', rushed(full).length, '->', left.length, left.map((g) => g.toFixed(3)).join(' '), 'score', ratio.toFixed(4));
        expect(Math.abs(ratio - 1), id).toBeLessThan(0.01);
        // Drífa's third song keeps a few doubles inside runs, which one thumb can still reach at this gap.
        expect(Math.min(...left, 9), id).toBeGreaterThan(0.15);
      }
    });
    it(`${difficulty}: charts made for YouTube and SoundCloud keep every beat and lose the rush`, () => {
      for (const bpm of [80, 100, 128, 150, 174]) {
        for (const video of ['dQw4w9WgXcQ', 'jNQXAC9IVRw', 'abcdefghijk']) {
          const full = generateYoutubeChart(video, bpm, difficulty, 180);
          const taps = thinDoubles(shareThumbs(forThumbs(full)));
          const left = rushed(taps).length;
          if (process.env.SHOW) console.log(difficulty, bpm, video, full.length, 'dropped', full.length - taps.length, 'rushed', rushed(full).length, '->', left, 'score', (perfectScore(taps.map((n) => ({ ...n })), difficulty) / perfectScore(full, difficulty)).toFixed(3));
          expect(left).toBeLessThanOrEqual(full.length * 0.01);
          expect(new Set(taps.map((n) => n.time))).toEqual(new Set(full.map((n) => n.time)));
          expect(taps.length).toBeGreaterThan(full.length * 0.88);
        }
      }
    });
  }
});
