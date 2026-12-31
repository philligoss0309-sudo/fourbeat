import { describe, expect, it } from 'vitest';
import { Run } from '../rules/game';
import { PHRASES, STEP_ORDER, TutorialCoach, gradePhrase, type CoachSample, type StepId } from './tutorial';

const BPM = 116;
const FIRST = 0.483;
const DURATION = 90.044;

/** Plays the tutorial on a fake clock with the real judging code. */
function rig(startAt = 0) {
  const run = new Run();
  run.noFail = true;
  run.load([], { bpm: BPM, duration: DURATION, difficulty: 'chill', mode: 'synth' });
  const state = { time: startAt, done: false, seeks: 0 };
  const coach = new TutorialCoach({
    time: () => state.time,
    bpm: BPM,
    firstBeat: FIRST,
    duration: DURATION,
    setNotes: (notes) => run.replaceNotes(notes),
    samples: () => run.hitSamples,
    score: () => run.score,
    setGroove: (v) => { run.score.groove = v; },
    seek: (t) => { state.time = t; state.seeks += 1; },
    tapFx: () => {},
    keys: () => ['D', 'F', 'J', 'K'],
    judgeWord: (n) => n.toUpperCase(),
    onDone: () => { state.done = true; },
  });
  const press = (lane: number) => {
    if (coach.press(lane)) return;
    if (!run.tryHit(lane, state.time)) run.whiff(lane, state.time);
  };
  const step = (player: (() => void) | null) => {
    const dt = 1 / 120;
    state.time += dt;
    coach.update(dt);
    player?.();
    // The clean player keeps each hold down.
    run.update(state.time, [0, 1, 2, 3].map((lane) => player !== null && run.notes.some((n) => n.lane === lane && n.held === 'on')));
  };
  const perfect = () => {
    for (const n of run.notes) {
      if (n.judged || n.time > state.time) continue;
      if (n.flick) run.swipe(n.flick === 'slam' ? 'up' : n.flick, state.time);
      else if (n.glide) run.touchGlide(n.lane, state.time);
      else press(n.lane);
    }
  };
  return { run, state, coach, press, step, perfect };
}

function playThrough(r: ReturnType<typeof rig>, maxSec: number) {
  for (let i = 0; i < maxSec * 120 && !r.coach.done; i++) {
    const v = r.coach.view();
    if (v.phase === 'intro') for (const lane of [0, 1, 2, 3]) r.press(lane);
    r.step(r.perfect);
  }
}

describe('tutorial', () => {
  it('a clean player finishes every lesson with no misses or stray presses', () => {
    const r = rig();
    playThrough(r, 180);
    expect(r.state.done).toBe(true);
    expect(r.run.score.miss).toBe(0);
    expect(r.run.score.stray ?? 0).toBe(0);
    expect([r.run.score.held, r.run.score.dropped]).toEqual([4, undefined]);
    expect(r.run.status).toBe('playing');
  });

  it('loops the song instead of running off its end', () => {
    const r = rig(70);
    playThrough(r, 180);
    expect(r.state.done).toBe(true);
    expect(r.state.seeks).toBeGreaterThan(0);
  });

  it('waits forever for a player who only reads, without ending the run', () => {
    const r = rig();
    for (let i = 0; i < 200 * 120; i++) r.step(null);
    expect(r.coach.view().step).toBe(1);
    expect(r.run.status).toBe('playing');
  });

  it('repeats a missed lesson and can be skipped', () => {
    const r = rig();
    for (const lane of [0, 1, 2, 3]) r.press(lane);
    for (let i = 0; i < 3 * 120; i++) r.step(null);
    expect(r.coach.view().step).toBe(2);
    r.press(0);
    for (let i = 0; i < 60 * 120 && r.coach.view().phase !== 'retry'; i++) r.step(null);
    expect(r.coach.view()).toMatchObject({ step: 2, phase: 'retry' });
    for (let i = 0; i < 4 * 120; i++) r.step(null);
    expect(r.coach.view()).toMatchObject({ step: 2, phase: 'play' });
    for (let i = 0; i < STEP_ORDER.length; i++) r.coach.skip();
    expect(r.coach.done).toBe(true);
  });

  it('every phrase is playable: valid lanes, two lanes at most, doubles really paired', () => {
    for (const [id, phrase] of Object.entries(PHRASES)) {
      const at = new Map<number, Set<number>>();
      for (const [beat, lane] of phrase) {
        expect(lane).toBeGreaterThanOrEqual(0);
        expect(lane).toBeLessThan(4);
        const set = at.get(beat) ?? new Set<number>();
        expect(set.has(lane)).toBe(false);
        at.set(beat, set.add(lane));
        expect(set.size).toBeLessThanOrEqual(2);
      }
      if (id === 'doubles') for (const set of at.values()) expect(set.size).toBe(2);
    }
  });

  it('tells early and late players which way to move', () => {
    const lean = (id: Exclude<StepId, 'lanes'>, ms: number): CoachSample[] =>
      PHRASES[id].map(([beat]) => ({ time: beat, deltaMs: ms, judgement: 'good' }));
    expect(gradePhrase('timing', lean('timing', -120), 0, false)).toMatchObject({ pass: false, message: expect.stringContaining('early') });
    expect(gradePhrase('timing', lean('timing', 120), 0, false)).toMatchObject({ pass: false, message: expect.stringContaining('late') });
  });

  it('hitting one side of each double is not enough', () => {
    const oneSide: CoachSample[] = PHRASES.doubles.map(([beat], i) => ({ time: beat, deltaMs: 0, judgement: i % 2 ? 'miss' : 'perfect' }));
    expect(gradePhrase('doubles', oneSide, 0, false).pass).toBe(false);
  });
});
