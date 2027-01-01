import { describe, expect, it } from 'vitest';
import { chartFromAccents, generateYoutubeChart } from './chart';
import { accuracyOf, describeOffset, letterGrade } from '../rules/grade';
import { Run, classify, scoreMultiplier, windowsFor } from '../rules/game';
import { parseYouTubeInput } from './parseUrl';
import { readFileSync } from 'node:fs';
import { TRACK_LIST, buildTrack, gridTime, trackMeta } from './tracks';
import { GROOVE_START, type Difficulty, type Note } from '../rules/types';
import { friendlyYouTubeError } from './youtube';

function doubles(notes: Note[]): number {
  const counts = new Map<number, number>();
  for (const note of notes) {
    const key = Math.round(note.time * 1000);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.values()].filter((count) => count >= 2).length;
}

function assertPlayable(notes: Note[], bpm: number, difficulty: Difficulty): void {
  const minGap = (60 / bpm) * (difficulty === 'hard' ? 0.22 : 0.46);
  expect(notes.length).toBeGreaterThan(40);
  let previous = -1;
  for (const note of notes) {
    expect(note.lane).toBeGreaterThanOrEqual(0);
    expect(note.lane).toBeLessThan(4);
    expect(note.time).toBeGreaterThanOrEqual(previous - 1e-9);
    expect('duration' in note).toBe(false);
    previous = note.time;
  }
  const at = new Map<number, number>();
  for (const note of notes) {
    const key = Math.round(note.time * 1000);
    at.set(key, (at.get(key) ?? 0) + 1);
  }
  for (const count of at.values()) {
    expect(count).toBeLessThanOrEqual(2);
    if (difficulty === 'chill') expect(count).toBe(1);
  }
  for (let lane = 0; lane < 4; lane++) {
    const laneNotes = notes.filter((note) => note.lane === lane);
    for (let i = 1; i < laneNotes.length; i++) {
      const gap = laneNotes[i].time - laneNotes[i - 1].time;
      expect(gap).toBeGreaterThanOrEqual(minGap - 0.002);
    }
  }
}

describe('YouTube links', () => {
  it('reads a YouTube Music playlist page', () => {
    expect(parseYouTubeInput('https://music.youtube.com/playlist?list=PLHr-R-505ZIs')).toEqual({ kind: 'playlist', id: 'PLHr-R-505ZIs' });
  });

  it('parses videos, shorts, and playlist pages', () => {
    expect(parseYouTubeInput('https://youtu.be/dQw4w9WgXcQ')).toEqual({ kind: 'video', id: 'dQw4w9WgXcQ' });
    expect(parseYouTubeInput('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({ kind: 'video', id: 'dQw4w9WgXcQ' });
    expect(parseYouTubeInput('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toEqual({ kind: 'video', id: 'dQw4w9WgXcQ' });
    expect(parseYouTubeInput('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLHr-R-505ZIs')).toEqual({
      kind: 'video',
      id: 'dQw4w9WgXcQ',
    });
    expect(parseYouTubeInput('https://music.youtube.com/playlist?list=PLHr-R-505ZIs')).toEqual({
      kind: 'playlist',
      id: 'PLHr-R-505ZIs',
    });
    expect(parseYouTubeInput('not a link')).toBeNull();
    expect(parseYouTubeInput('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  });
});

describe('grades', () => {
  it('assigns S through D from accuracy', () => {
    expect(letterGrade(97)).toBe('S');
    expect(letterGrade(96.9)).toBe('A');
    expect(letterGrade(90)).toBe('A');
    expect(letterGrade(89.9)).toBe('B');
    expect(letterGrade(80)).toBe('B');
    expect(letterGrade(79.9)).toBe('C');
    expect(letterGrade(68)).toBe('C');
    expect(letterGrade(67.9)).toBe('D');
  });

  it('weights perfect hits above goods and misses', () => {
    expect(accuracyOf({ perfect: 1, great: 0, good: 0, miss: 0 })).toBe(100);
    expect(accuracyOf({ perfect: 0, great: 0, good: 0, miss: 1 })).toBe(0);
    expect(accuracyOf({ perfect: 1, great: 0, good: 0, miss: 1 })).toBe(50);
    expect(describeOffset(40)).toContain('earlier');
    expect(describeOffset(-20)).toContain('later');
    expect(describeOffset(0)).toContain('centered');
  });
});

describe('judgement windows', () => {
  it('gives YouTube a wider window than the synth clock', () => {
    const synth = windowsFor('synth', 'hard');
    const youtube = windowsFor('youtube', 'hard');
    expect(youtube.perfect).toBeGreaterThan(synth.perfect);
    expect(youtube.good).toBeGreaterThan(youtube.great);
    expect(youtube.great).toBeGreaterThan(youtube.perfect);
    expect(classify(0.01, synth)).toBe('perfect');
    expect(classify(10, synth)).toBeNull();
  });

  it('scores a perfect hit and misses notes that fall through', () => {
    const run = new Run();
    run.load([{ time: 1, lane: 0, judged: false, skipped: false }], {
      bpm: 120,
      duration: 4,
      difficulty: 'normal',
      mode: 'synth',
    });
    expect(run.tryHit(0, 0.5)).toBeNull();
    expect(run.tryHit(0, 1)).toBe('perfect');
    expect(run.score.combo).toBe(1);
    expect(run.score.score).toBeGreaterThan(1000);

    run.load(
      [
        { time: 1, lane: 1, judged: false, skipped: false },
        { time: 2, lane: 2, judged: false, skipped: false },
      ],
      { bpm: 120, duration: 4, difficulty: 'normal', mode: 'synth' },
    );
    run.update(1.3);
    expect(run.score.miss).toBe(1);
    expect(run.score.combo).toBe(0);
    expect(run.tryHit(2, 2)).toBe('perfect');
    expect(run.score.combo).toBe(1);
  });

  it('makes a perfect worth more groove than a good, and a miss break a streak', () => {
    const perfect = new Run();
    perfect.load([{ time: 1, lane: 0, judged: false, skipped: false }], {
      bpm: 120,
      duration: 4,
      difficulty: 'normal',
      mode: 'synth',
    });
    perfect.tryHit(0, 1);
    const good = new Run();
    good.load([{ time: 1, lane: 0, judged: false, skipped: false }], {
      bpm: 120,
      duration: 4,
      difficulty: 'normal',
      mode: 'synth',
    });
    good.tryHit(0, 1.1);
    expect(perfect.score.groove).toBeGreaterThan(good.score.groove);
    expect(perfect.score.score).toBeGreaterThan(good.score.score);
    expect(scoreMultiplier(50, 100)).toBeGreaterThan(scoreMultiplier(1, 20));

    const run = new Run();
    const notes = Array.from({ length: 11 }, (_, index) => ({
      time: index * 0.5,
      lane: index % 4,
      judged: false,
      skipped: false,
    }));
    run.load(notes, { bpm: 120, duration: 8, difficulty: 'normal', mode: 'synth' });
    for (let index = 0; index < 10; index++) {
      const note = notes[index];
      if (!note) continue;
      expect(run.tryHit(note.lane, note.time)).not.toBeNull();
    }
    expect(run.score.combo).toBe(10);
    expect(run.lastJudge?.milestone).toBe(10);
    const banked = run.score.score;
    const groove = run.score.groove;
    run.update(notes[10]!.time + 0.2);
    expect(run.score.miss).toBe(1);
    expect(run.score.combo).toBe(0);
    expect(run.score.groove).toBeLessThan(groove);
    expect(run.score.score).toBeLessThan(banked);
    expect(run.lastJudge?.broken).toBe(10);
    expect(run.lastJudge?.empty).toBe(false);
  });

  it('stings an empty mash without counting it as a chart miss', () => {
    const run = new Run();
    run.load([{ time: 2, lane: 0, judged: false, skipped: false }], {
      bpm: 120,
      duration: 4,
      difficulty: 'normal',
      mode: 'synth',
    });
    run.whiff(1, 0.2);
    expect(run.score.groove).toBe(GROOVE_START);
    expect(run.lastJudge).toBeNull();
    run.whiff(0, 1.85);
    expect(run.score.groove).toBe(GROOVE_START);
    expect(run.lastJudge).toBeNull();
    run.whiff(1, 1.9);
    expect(run.score.miss).toBe(0);
    expect(run.score.groove).toBeLessThan(GROOVE_START);
    expect(run.lastJudge?.empty).toBe(true);
    expect(run.lastJudge?.broken).toBe(0);

    const streak = new Run();
    const notes = Array.from({ length: 8 }, (_, index) => ({
      time: index * 0.5,
      lane: index % 4,
      judged: false,
      skipped: false,
    }));
    streak.load(notes, { bpm: 120, duration: 8, difficulty: 'normal', mode: 'synth' });
    for (const note of notes) streak.tryHit(note.lane, note.time);
    expect(streak.score.combo).toBe(8);
    const banked = streak.score.score;
    streak.whiff(0, notes[7]!.time + 0.3);
    expect(streak.score.miss).toBe(0);
    expect(streak.score.combo).toBe(0);
    expect(streak.score.score).toBeLessThan(banked);
    expect(streak.lastJudge?.broken).toBe(8);
  });
});

describe('charts', () => {
  it('builds a deterministic, playable chart for each demo MP3 track', () => {
    for (const id of TRACK_LIST) {
      const track = buildTrack(id);
      expect(track.accents.some((accent) => accent.kind === 'kick')).toBe(true);
      expect(track.accents.some((accent) => accent.kind === 'snare')).toBe(true);
      expect(track.accents.some((accent) => accent.kind === 'hat')).toBe(true);
      expect(track.duration).toBeGreaterThan(55);
      expect(track.duration).toBeLessThan(100);
      expect(track.audioSrc).toMatch(/^\.\/audio\/tracks\/[a-z0-9-]+\.mp3\?v=\d+$/);
      expect(readFileSync('public/' + track.audioSrc.slice(2).split('?')[0]).length).toBeGreaterThan(100000);
      const step = 60 / track.bpm / 4;
      for (const accent of track.accents) {
        const k = (accent.time - track.firstBeatOffset) / step;
        expect(Math.abs(k - Math.round(k))).toBeLessThan(1e-6);
        expect(accent.time).toBeLessThan(track.duration - 0.5);
      }
      const times = new Set(track.accents.map((accent) => accent.time.toFixed(5)));
      for (const difficulty of ['chill', 'normal', 'hard'] as const) {
        const notes = chartFromAccents(track.accents, difficulty, `synth:${id}`, track.bpm);
        assertPlayable(notes, track.bpm, difficulty);
        expect(notes[0]?.time).toBeGreaterThanOrEqual(gridTime(track.bpm, track.firstBeatOffset, 16) - 0.001);
        for (const note of notes) expect(times.has(note.time.toFixed(5))).toBe(true);
      }
      const chill = chartFromAccents(track.accents, 'chill', `synth:${id}`, track.bpm);
      const normal = chartFromAccents(track.accents, 'normal', `synth:${id}`, track.bpm);
      const hard = chartFromAccents(track.accents, 'hard', `synth:${id}`, track.bpm);
      expect(normal.length).toBeGreaterThan(chill.length);
      expect(hard.length).toBeGreaterThan(normal.length);
      expect(doubles(chill)).toBe(0);
      expect(doubles(hard)).toBeGreaterThan(2);
    }
  });

  it('pairs the 8 Creator-tier OST tracks with the right titles, tempi, offsets, and jackets', () => {
    const originals = TRACK_LIST.filter((id) => !id.startsWith('cadence-') && !id.startsWith('drifa-'));
    expect(originals).toHaveLength(12);
    expect(originals.map((id) => trackMeta(id).title)).toEqual([
      'Hyperdrive Neon',
      'Overclocked Rush',
      'Electric Encore',
      'Booty Bounce Blueprint',
      'Subwoofer Rodeo',
      'Bounce Queen',
      'Midnight Velvet',
      'Crimson Afterhours',
      'Beso de Fuego',
      'Sunlit Liquid',
      'Barefoot Drift',
      'Floating Free',
    ]);
    expect(originals.map((id) => trackMeta(id).jacket)).toEqual([
      'neon', 'neon', 'neon', 'ginger', 'ginger', 'ginger', 'cherry', 'cherry', 'cherry', 'sage', 'sage', 'sage',
    ]);
    const built = originals.map((id) => buildTrack(id));
    expect(built[0]!.bpm).toBeCloseTo(155.99, 2);
    expect(built[0]!.firstBeatOffset).toBeCloseTo(0.384, 3);
    expect(built[3]!.bpm).toBe(106);
    expect(built[3]!.firstBeatOffset).toBeCloseTo(0.569, 3);
    expect(built[6]!.bpm).toBe(122);
    expect(built[6]!.firstBeatOffset).toBeCloseTo(0.495, 3);
    expect(built[9]!.bpm).toBe(166);
    expect(built[9]!.firstBeatOffset).toBeCloseTo(0.365, 3);
    expect(built[6]!.audioSrc).toBe('./audio/tracks/cherry-01-midnight-velvet.mp3?v=2');
  });

  it('thins the Midnight Velvet chart through its breakdown and stops cleanly at the outro', () => {
    const track = buildTrack('cherry-01');
    const dipStart = gridTime(track.bpm, track.firstBeatOffset, 448);
    const dipEnd = gridTime(track.bpm, track.firstBeatOffset, 512);
    for (const difficulty of ['chill', 'normal', 'hard'] as const) {
      const notes = chartFromAccents(track.accents, difficulty, 'synth:cherry-01', track.bpm);
      const dip = notes.filter((note) => note.time >= dipStart && note.time < dipEnd);
      const body = notes.filter((note) => note.time >= dipEnd && note.time < 84);
      expect(body.length / (84 - dipEnd)).toBeGreaterThan((dip.length / (dipEnd - dipStart)) * 1.4);
      for (const note of notes) expect(note.time).toBeLessThanOrEqual(gridTime(track.bpm, track.firstBeatOffset, 688) + 1e-6);
    }
  });

  it('keeps Zero-G Ginga sparse through its atmospheric intro and locks the drop on the grid', () => {
    const track = buildTrack('sage-01');
    const drop = gridTime(track.bpm, track.firstBeatOffset, 128);
    expect(drop).toBeGreaterThan(11.4);
    expect(drop).toBeLessThan(12.0);
    for (const difficulty of ['chill', 'normal', 'hard'] as const) {
      const notes = chartFromAccents(track.accents, difficulty, `synth:sage-01`, track.bpm);
      const intro = notes.filter((note) => note.time < 10);
      const body = notes.filter((note) => note.time >= drop && note.time < 34);
      expect(intro.length).toBeGreaterThan(0);
      // Intro notes land on beats only.
      for (const note of intro) {
        const beat = (note.time - track.firstBeatOffset) / (60 / track.bpm);
        expect(Math.abs(beat - Math.round(beat))).toBeLessThan(1e-6);
      }
      const introRate = intro.length / 10;
      const bodyRate = body.length / (34 - drop);
      expect(bodyRate).toBeGreaterThan(introRate * 1.5);
    }
  });

  it('keeps YouTube charts stable for a video, bpm, and difficulty', () => {
    const video = 'dQw4w9WgXcQ';
    const first = generateYoutubeChart(video, 128, 'hard', 90);
    const second = generateYoutubeChart(video, 128, 'hard', 90);
    expect(first.map((note) => [note.time, note.lane])).toEqual(second.map((note) => [note.time, note.lane]));

    const other = generateYoutubeChart('jNQXAC9IVRw', 128, 'hard', 90);
    expect(other.map((note) => [note.time, note.lane])).not.toEqual(first.map((note) => [note.time, note.lane]));

    for (const difficulty of ['chill', 'normal', 'hard'] as const) {
      const notes = generateYoutubeChart(video, 160, difficulty, 90);
      assertPlayable(notes, 160, difficulty);
    }
    const chill = generateYoutubeChart(video, 128, 'chill', 90);
    const normal = generateYoutubeChart(video, 128, 'normal', 90);
    const hard = generateYoutubeChart(video, 128, 'hard', 90);
    expect(normal.length).toBeGreaterThan(chill.length);
    expect(hard.length).toBeGreaterThan(normal.length);
    expect(doubles(chill)).toBe(0);
    expect(doubles(hard)).toBeGreaterThan(2);
    expect(doubles(hard)).toBeLessThan(hard.length * 0.45);
  });
});

describe('YouTube errors', () => {
  it('tells the player how to recover', () => {
    for (const code of [100, 101, 150, 'script', 'empty'] as const) {
      const message = friendlyYouTubeError(code);
      expect(message).toMatch(/Instant Play/i);
      expect(message.toLowerCase()).toMatch(/public|connection/);
    }
  });
});
