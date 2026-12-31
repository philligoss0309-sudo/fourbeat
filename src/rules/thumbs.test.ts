import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateYoutubeChart } from '../songs/chart';
import { builtInNotes } from '../songs/charts';
import { Run } from './game';
import { forThumbs, playsByTouch, shareThumbs, thinDoubles, THUMB_REST } from './holds';
import { normalizeVisualSettings } from './settings';
import { buildTrack, TRACK_LIST } from '../songs/tracks';
import { placeGlides, placeSwipes, SWIPE_PLANS } from './swipes';
import { STEP_ORDER, TutorialCoach } from '../menu/tutorial';
import { DIFFICULTIES, type Difficulty, type Note } from './types';
import { parseVocalChartNotes } from '../versions/v15';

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
    // One finger slides through a glide, so only its first bead is a new press.
    if (note.time - last[side]! < THUMB_REST && !note.glide?.i) gaps.push(note.time - last[side]!);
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

describe('swipes under two thumbs', () => {
  for (const difficulty of DIFFICULTIES) {
    it(`${difficulty}: a swipe stays in its lane, and no moved note crowds it`, () => {
      const plan = SWIPE_PLANS[difficulty];
      let flicks = 0;
      const check = (full: Note[], bpm: number, id: string, firstBeat: number, made: boolean): void => {
        const placed = placeGlides(placeSwipes(full, bpm, difficulty, id, firstBeat), bpm, difficulty);
        const shared = shareThumbs(forThumbs(placed));
        const taps = made ? thinDoubles(shared) : shared;
        const swipes = placed.filter((n) => n.flick);
        flicks += swipes.length;
        if (process.env.SHOW) console.log(difficulty, id, bpm, 'swipes', swipes.length, 'rushed', rushed(taps).map((g) => g.toFixed(3)).join(' '));
        expect(taps.filter((n) => n.flick).map((n) => [n.time, n.lane, n.flick]), id).toEqual(swipes.map((n) => [n.time, n.lane, n.flick]));
        const beads = (list: Note[]) => list.filter((n) => n.glide).map((n) => [n.time, n.lane]);
        expect(beads(taps), id).toEqual(beads(placed));
        for (const swipe of swipes) {
          for (const other of taps) {
            const gap = other.time - swipe.time;
            if (other.time === swipe.time && other.lane === swipe.lane) continue;
            const same = other.lane < 2 === swipe.lane < 2;
            const need = swipe.flick === 'slam' ? plan.board : same ? (gap < 0 ? plan.before : plan.after) : plan.any;
            expect(Math.abs(gap) + 0.002, id).toBeGreaterThan(need);
          }
        }
        if (made) expect(rushed(taps).length, id).toBeLessThanOrEqual(full.length * 0.01);
        else expect(Math.min(...rushed(taps), 9), id).toBeGreaterThan(0.15);
      };
      for (const id of TRACK_LIST) {
        const track = buildTrack(id);
        check(chartOf(id, difficulty), track.bpm, id, track.firstBeatOffset, false);
      }
      for (const bpm of [80, 128, 174]) check(generateYoutubeChart('dQw4w9WgXcQ', bpm, difficulty, 180), bpm, 'made', 0, true);
      expect(flicks).toBeGreaterThan(TRACK_LIST.length * 4);
    });
  }
});
