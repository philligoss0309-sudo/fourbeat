import { describe, expect, it } from 'vitest';
import { builtInNotes } from '../songs/charts';
import { Run } from './game';
import { shake, pulseFor, SLAM_PULSE, SWIPE_PULSE } from './haptics';
import { noteEnd } from './holds';
import { normalizeVisualSettings } from './settings';
import { KeyRoll, StickSwipes, SWIPE_PLANS, SwipeTracker, linkGlide, placeGlides, placeSwipes } from './swipes';
import { buildTrack, TRACK_LIST } from '../songs/tracks';
import { DIFFICULTIES, type Flick, type Note } from './types';
import { applyMirrorToNotes } from '../versions/v11';

const note = (time: number, lane = 0, flick?: Flick): Note => ({ time, lane, judged: false, skipped: false, ...(flick ? { flick } : {}) });
const start = (...notes: Note[]): Run => {
  const run = new Run();
  run.load(notes, { bpm: 120, duration: 60, difficulty: 'hard', mode: 'synth' });
  return run;
};

describe('scoring a swipe', () => {
  it('needs the right direction, and neither a press nor a wrong swipe costs anything', () => {
    const run = start(note(2, 1, 'left'), note(9, 0));
    run.score.combo = 20;
    expect(run.tryHit(1, 2)).toBeNull();
    run.whiff(1, 2);
    run.whiff(3, 1.9);
    run.slideInto(0, 2);
    expect(run.swipe('right', 2)).toBeNull();
    expect(run.score).toMatchObject({ combo: 20, miss: 0 });
    expect(run.score.stray ?? 0).toBe(0);
    expect(run.swipe('left', 2.02)).toBe('perfect');
    expect(run.lastJudge).toMatchObject({ flick: 'left', lane: 1, combo: 21 });
  });

  it('a slam takes a swipe up, and only one note per swipe', () => {
    const run = start(note(2, 1, 'slam'), note(9, 0));
    expect(run.swipe('left', 2)).toBeNull();
    expect(run.swipe('up', 2.16)).toBe('good');
    expect(run.swipe('up', 2.16)).toBeNull();
    expect(run.score.good).toBe(1);
  });

  it('keeps a late swipe open for its whole window, longer than a press on Hard, then misses it once', () => {
    const run = start(note(2, 1, 'up'), note(9, 0));
    run.update(2.14);
    expect(run.score.miss).toBe(0);
    expect(run.swipe('up', 2.14)).toBe('good');
    const late = start(note(2, 1, 'up'), note(9, 0));
    late.update(2.16);
    late.update(2.3);
    expect(late.score.miss).toBe(1);
    expect(late.lastJudge).toMatchObject({ name: 'miss', flick: 'up' });
  });

  it('a press far from any swipe is still a stray', () => {
    const run = start(note(2, 1, 'up'), note(9, 0));
    run.whiff(0, 4);
    expect(run.score.stray).toBe(1);
  });

  it('pays for the notes it replaced', () => {
    const plain = start(note(2, 1, 'up'));
    plain.swipe('up', 2);
    const wide = start({ ...note(2, 1, 'up'), worth: 3 });
    wide.swipe('up', 2);
    expect(Math.abs(wide.score.score - plain.score.score * 3)).toBeLessThanOrEqual(2);
  });

  it('auto-play hits them', () => {
    const run = start(note(2, 1, 'slam'));
    run.hitExact(run.notes[0]!);
    expect(run.lastJudge).toMatchObject({ name: 'perfect', flick: 'slam' });
  });
});

describe('swipes in every built-in song', () => {
  const tracks = TRACK_LIST.map(buildTrack).filter((track) => builtInNotes(track, 'normal'));

  for (const difficulty of DIFFICULTIES) {
    it(`${difficulty}: two thumbs have room, and nothing is moved, added or lost beyond the notes a swipe pays for`, () => {
      const plan = SWIPE_PLANS[difficulty];
      let flicks = 0;
      for (const track of tracks) {
        const before = builtInNotes(track, difficulty)!;
        const after = placeSwipes(before, track.bpm, difficulty, track.id, track.firstBeatOffset);
        const known = new Set(before.map((n) => `${n.time}|${n.lane}|${n.hold ?? 0}`));
        expect(after.every((n) => known.has(`${n.time}|${n.lane}|${n.hold ?? 0}`))).toBe(true);
        expect(after.reduce((sum, n) => sum + (n.worth ?? 1), 0)).toBe(before.length);
        expect(before.some((n) => n.flick)).toBe(false);
        after.forEach((n, i) => {
          if (!n.flick) return;
          flicks += 1;
          expect(n.hold).toBeUndefined();
          if (n.lane === 0) expect(n.flick).not.toBe('left'); // the phone's Back edge
          if (n.lane === 3) expect(n.flick).not.toBe('right');
          for (let j = 0; j < after.length; j += 1) {
            if (j === i) continue;
            const other = after[j]!;
            const gap = Math.abs(other.time - n.time) + 0.002;
            const same = other.lane >> 1 === n.lane >> 1;
            expect(gap).toBeGreaterThan(n.flick === 'slam' ? plan.board : same ? (j < i ? plan.before : plan.after) : plan.any);
            if (other.hold && other.time < n.time) expect(noteEnd(other)).toBeLessThan(n.time);
          }
        });
      }
      expect(flicks).toBeGreaterThan(tracks.length * 4);
    });
  }

  it('is the same every time, and a mirrored song swipes the other way', () => {
    const track = tracks[0]!;
    const notes = builtInNotes(track, 'normal')!;
    const place = (list: Note[]) => placeSwipes(list, track.bpm, 'normal', 'x', track.firstBeatOffset).filter((n) => n.flick);
    expect(place(notes)).toEqual(place(notes));
    const flip = { left: 'right', right: 'left', up: 'up', slam: 'slam' } as const;
    const side = (n: Note) => n.flick;
    const mirrored = new Map(place(applyMirrorToNotes(notes, true)).map((n) => [n.time, side(n)]));
    for (const n of place(notes)) if (mirrored.has(n.time)) expect(mirrored.get(n.time)).toBe(flip[n.flick!]);
    expect(mirrored.size).toBeGreaterThan(5);
  });
});

describe('reading a swipe', () => {
  const path = (tracker: SwipeTracker, from: number, points: Array<[number, number]>, every = 10) =>
    points.map(([x, y], i) => tracker.move(from + (i + 1) * every, x, y)).filter(Boolean);

  it('fires once per flick, in its main direction', () => {
    const tracker = new SwipeTracker(0, 100, 100);
    expect(path(tracker, 0, [[92, 101], [80, 102], [66, 104], [50, 105], [30, 106]])).toEqual(['left']);
  });

  it('ignores a slow drag, a shaky tap and a swipe down', () => {
    expect(path(new SwipeTracker(0, 0, 0), 0, Array.from({ length: 40 }, (_, i) => [i * 2, 0]))).toEqual([]);
    expect(path(new SwipeTracker(0, 0, 0), 0, [[4, 3], [9, 6], [12, 4]])).toEqual([]);
    expect(path(new SwipeTracker(0, 0, 0), 0, [[0, 15], [0, 32], [0, 50]])).toEqual([]);
  });

  it('can go back and forth without lifting', () => {
    const tracker = new SwipeTracker(0, 100, 100);
    expect(path(tracker, 0, [[115, 100], [135, 100], [155, 100], [135, 100], [110, 100], [85, 100]])).toEqual(['right', 'left']);
  });

  it('keys roll either way, within reach and in time', () => {
    const roll = new KeyRoll();
    expect([roll.press(1, 0), roll.press(2, 90), roll.press(1, 180), roll.press(3, 200), roll.press(2, 500)]).toEqual([null, 'right', 'left', null, null]);
  });

  it('a stick swipes once per push', () => {
    const sticks = new StickSwipes();
    const at = (x: number, y: number) => sticks.poll([null, { connected: true, axes: [0, 0, x, y] }]);
    expect([at(0, 0), at(-0.9, 0.1), at(-1, 0), at(0.1, 0), at(0, -1), at(0, 0), at(0, 1)]).toEqual([[], ['left'], [], [], ['up'], [], []]);
  });

  it('shakes differently from a tap, and can be turned off', () => {
    expect(pulseFor('great', 0, 'left')).toBe(SWIPE_PULSE);
    expect(pulseFor('perfect', 0, 'slam')).toBe(SLAM_PULSE);
    expect(pulseFor('miss', 0, 'slam')).toBeNull();
    expect(() => shake('pad', 'perfect', 0, [null], 'slam')).not.toThrow();
    expect(normalizeVisualSettings({}).swipeNotes).toBe(true);
    expect(normalizeVisualSettings({ swipeNotes: false }).swipeNotes).toBe(false);
  });
});

describe('glides', () => {
  const glideRun = (...extra: Note[]): Run => {
    const beads = [0, 1, 2, 3].map((lane) => note(2 + lane * 0.15, lane));
    linkGlide(beads);
    return start(...beads, ...extra, note(9, 0));
  };
  const until = (run: Run, from: number, to: number, each: (t: number) => void = () => {}): void => {
    for (let t = from; t <= to; t += 1 / 60) {
      each(t);
      run.update(t);
    }
  };

  it('one loose, early crossing plays every bead on its own beat', () => {
    const run = glideRun();
    run.tryHit(0, 1.88);
    for (const lane of [1, 2, 3]) run.touchGlide(lane, 1.9 + lane * 0.03);
    run.update(1.99);
    expect(run.score.perfect).toBe(0);
    until(run, 2, 2.6);
    expect(run.score).toMatchObject({ perfect: 4, combo: 4, miss: 0 });
    expect(run.lastJudge?.glide).toMatchObject({ i: 3, n: 4, dir: 1 });
  });

  it('needs the lanes in order, and never costs a stray press', () => {
    const run = glideRun();
    for (const lane of [3, 2, 1]) {
      run.touchGlide(lane, 1.95);
      run.whiff(lane, 1.95);
    }
    until(run, 1.95, 3);
    expect(run.score.miss).toBe(4);
    expect(run.score.stray ?? 0).toBe(0);
  });

  it('a finger that stops loses only the beads it never reached, and can pick the run up again', () => {
    const run = glideRun();
    run.touchGlide(0, 2);
    until(run, 2, 2.42);
    run.touchGlide(2, 2.42);
    until(run, 2.42, 3);
    expect(run.score).toMatchObject({ perfect: 2, miss: 2 });
  });

  it('a stick or a swipe key plays the whole run, only the right way, and a touch flick does not', () => {
    const count = (dir: 'left' | 'right', whole: boolean): number => {
      const run = glideRun();
      run.swipe(dir, 2.05, whole);
      until(run, 2.05, 3);
      return run.score.perfect;
    };
    expect([count('right', true), count('left', true), count('right', false)]).toEqual([4, 0, 0]);
  });

  it('starting over forgets a glide under way', () => {
    const run = glideRun();
    run.swipe('right', 2, true);
    run.reset();
    until(run, 1.9, 3);
    expect(run.score.perfect).toBe(0);
  });

  it('come from quick runs in the songs: same beats, side by side, clear of holds and swipes', () => {
    let glides = 0;
    for (const track of TRACK_LIST.map(buildTrack)) {
      for (const difficulty of DIFFICULTIES) {
        const before = builtInNotes(track, difficulty);
        if (!before) continue;
        const swiped = placeSwipes(before, track.bpm, difficulty, track.id, track.firstBeatOffset);
        const after = placeGlides(swiped, track.bpm, difficulty);
        const times = new Set(before.map((n) => n.time));
        expect(after.every((n) => times.has(n.time))).toBe(true);
        expect(after.reduce((sum, n) => sum + (n.worth ?? 1), 0)).toBe(before.length);
        expect(after.filter((n) => n.flick).length).toBe(swiped.filter((n) => n.flick).length);
        after.forEach((n, i) => {
          if (!n.glide) return;
          expect(n.hold ?? n.flick).toBeUndefined();
          if (n.glide.i) return void expect(n.lane - after[i - 1]!.lane).toBe(n.glide.dir);
          glides += 1;
          const last = after[i + n.glide.n - 1]!;
          expect(last.time).toBe(n.glide.to);
          expect(n.time - (after[i - 1]?.time ?? -9)).toBeGreaterThan(0.238);
          expect((after[i + n.glide.n]?.time ?? 1e9) - last.time).toBeGreaterThan(0.238);
          for (const held of after) if (held.hold && held.time < n.time) expect(noteEnd(held)).toBeLessThan(n.time);
        });
      }
    }
    expect(glides).toBeGreaterThan(60);
  });
});
