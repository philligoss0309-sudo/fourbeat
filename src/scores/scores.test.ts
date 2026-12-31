import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Run } from '../rules/game';
import { forThumbs, shareThumbs } from '../rules/holds';
import { placeMoves } from '../rules/moves';
import { mulberry32 } from '../rules/prng';
import { DIFFICULTIES, type Difficulty, type Note, type TrackId } from '../rules/types';
import { builtInNotes } from '../songs/charts';
import { CHART_VERSION, TRACK_LIST, buildTrack } from '../songs/tracks';
import { boardKey, shapesOf } from './board';
import { buildLimits, perfectLog } from './build-limits';
import { LIMITS, LIMITS_FOR } from './limits';
import { playedByHand, replay, scoreOf } from './log';
import { isName, makeName } from './names';

const chart = (id: TrackId, level: Difficulty, moves: boolean): Note[] => {
  const track = buildTrack(id);
  const notes = builtInNotes(track, level)!;
  return moves ? placeMoves(notes, { id, bpm: track.bpm, firstBeat: track.firstBeatOffset }, level) : notes;
};

/** A player who hits most notes, late or early, misses some, lets holds go and presses empty lanes. */
function play(notes: Note[], level: Difficulty, seed: number, skill: number): Run {
  const rand = mulberry32(seed);
  const run = new Run();
  run.load(notes.map((note) => ({ ...note })), { bpm: 120, duration: 400, difficulty: level, mode: 'synth' });
  const jobs: Array<{ at: number; go: (now: number) => void }> = [];
  const down = [false, false, false, false];
  for (const note of run.notes) {
    const at = note.time + (rand() - 0.5) * 0.16;
    if (rand() > skill) continue;
    if (note.flick) jobs.push({ at, go: (now) => run.swipe(note.flick === 'slam' ? 'up' : note.flick!, now) });
    else if (note.glide) jobs.push({ at: note.time, go: (now) => run.touchGlide(note.lane, now) });
    else {
      jobs.push({ at, go: (now) => { down[note.lane] = true; if (!run.tryHit(note.lane, now)) run.whiff(note.lane, now); } });
      jobs.push({ at: note.time + (note.hold ?? 0) * (rand() > 0.3 ? 1 : 0.4) + 0.05, go: () => { down[note.lane] = false; } });
    }
    if (rand() > 0.93) jobs.push({ at: note.time + 0.2, go: (now) => run.whiff(Math.floor(rand() * 4), now) });
    if (rand() > 0.97) jobs.push({ at: note.time + 0.2, go: (now) => run.slideInto(Math.floor(rand() * 4), now) });
  }
  jobs.sort((a, b) => a.at - b.at);
  for (let now = 0, i = 0; run.status === 'playing' && now < 500; now += 1 / 60) {
    while (i < jobs.length && jobs[i]!.at <= now) jobs[i++]!.go(now);
    run.update(now, down);
  }
  return run;
}

describe('run log', () => {
  it('gives the same score as the game, and fits its board', () => {
    let holds = 0;
    let strays = 0;
    for (const id of ['neon-01', 'cherry-02', 'sage-02'] as const) for (const level of ['normal', 'expert'] as const) for (const moves of [false, true]) for (const touch of [false, true]) for (const skill of [0.7, 0.97]) {
      const notes = chart(id, level, moves);
      const run = play(touch ? shareThumbs(forThumbs(notes)) : notes, level, 7 + skill * 100, skill);
      expect(run.status).toBe('results');
      const log = run.log.join('');
      expect(replay(log)!.score).toEqual(run.score);
      expect(scoreOf(log, shapesOf(boardKey(id, level))!)).toEqual(run.score);
      expect(playedByHand(log, run.times)).toBe(true);
      holds += (run.score.held ?? 0) * (run.score.dropped ?? 0);
      strays += run.score.stray ?? 0;
    }
    expect(holds).toBeGreaterThan(0);
    expect(strays).toBeGreaterThan(0);
  });

  it('starts over with the song', () => {
    const run = play(chart('neon-01', 'chill', false), 'chill', 1, 0.9);
    run.reset();
    expect(run.log).toEqual([]);
  });

  it('refuses logs that no full run could make', () => {
    const shapes = shapesOf(boardKey('neon-01', 'hard'))!;
    const real = perfectLog(chart('neon-01', 'hard', true));
    expect(scoreOf(real, shapes)).not.toBeNull();
    expect(scoreOf(`${real}p`, shapes)).toBeNull(); // a note too many
    expect(scoreOf(real.slice(0, 90), shapes)).toBeNull(); // left early
    expect(scoreOf(`${real}H`, shapes)).toBeNull(); // a hold too many
    expect(scoreOf(real.replace('p', 'p9'), shapes)).toBeNull(); // a note that pays more
    expect(scoreOf('score=999999', shapes)).toBeNull();
    expect(scoreOf('', shapes)).toBeNull();
  });
});

describe('hit times', () => {
  const log = 'p'.repeat(40);
  const hand = Array.from({ length: 40 }, (_, i) => (i % 9) * 4 - 16);
  it('takes times a hand could make', () => {
    expect(playedByHand(log, hand.join(','))).toBe(true);
    expect(playedByHand(`${log}Hmp2t`, [...hand, 0, -5].join(','))).toBe(true);
  });

  it('takes the steadiest players on every chart, also where glides count as dead on', () => {
    const rand = mulberry32(3);
    const wobble = (): number => Math.round(4 * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand()));
    for (const id of TRACK_LIST) for (const level of DIFFICULTIES) {
      const plain = builtInNotes(buildTrack(id), level);
      if (!plain) continue; // its chart is a file
      const notes = placeMoves(plain, { id, bpm: buildTrack(id).bpm, firstBeat: buildTrack(id).firstBeatOffset }, level);
      expect(playedByHand(perfectLog(notes), [...notes].sort((a, b) => a.time - b.time).map((note) => (note.glide ? 0 : wobble())).join(','))).toBe(true);
    }
  });

  it('refuses times that are missing, all alike, too few or outside the judgement', () => {
    for (const times of ['', 'x', Array(40).fill(0).join(','), Array(40).fill(12).join(','), hand.slice(1).join(','), [...hand.slice(1), 90].join(',')]) expect(playedByHand(log, times)).toBe(false);
  });
});

describe('boards', () => {
  it('knows the notes of today’s charts. After a chart change: npm run scores:limits, then update the server', () => {
    expect(LIMITS_FOR).toBe(CHART_VERSION);
    expect(LIMITS).toEqual(buildLimits((path) => readFileSync(`public/${path}`).toString('utf8')));
  });

  it('has no board for other songs, levels or editions', () => {
    expect(shapesOf(boardKey('neon-01', 'hard'))).not.toBeNull();
    for (const board of ['neon-01:hard:5', 'own-1:hard:6', 'neon-01:easy:6', 'constructor:6', 'neon-01', '']) expect(shapesOf(board)).toBeNull();
  });

  it('takes only names from its lists', () => {
    for (let i = 0; i < 50; i++) expect(isName(makeName())).toBe(true);
    for (const name of ['TURBO MANGO', 'turbo mango 42', 'RUDE WORD 42', 'TURBO MANGO 42 X', 'TURBO MANGO 4', null]) expect(isName(name)).toBe(false);
  });
});
