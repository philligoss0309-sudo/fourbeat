import { describe, expect, it } from 'vitest';
import { Run } from '../rules/game';
import { GLIDE_GAP } from '../rules/swipes';
import { applyMirrorToNotes } from '../versions/v11';
import { countNotes, decodeChart, drawnNotes, encodeChart, fromNotes, glideStep, moveGrid, placeNote, readCharts, repeatBar, tapTool, tickTime, tidy, toggleNote, type DrawnNote } from './chart';
import { madeChart, type OwnSong } from './songs';

const beat = { bpm: 120, offset: 0.5 };
// Links made by the version before the moves.
const OLD_PLAIN = '1IVsiT2xkIiwiTWUiLDEyMCwwLjUsNjAsIm5lb24tMDEiXQADADMxAA';
const OLD_HOLDS = '2IVsiT2xkIiwiTWUiLDEyMCwwLjUsNjAsIm5lb24tMDEiXQAAAgHBAYQDAgI0';

describe('hand-drawn charts', () => {
  it('puts ticks on the beat and back', () => {
    expect(tickTime(beat, 24)).toBeCloseTo(1);
    expect(fromNotes([{ time: 1, lane: 2 }, { time: 0.75, lane: 0 }], beat)).toEqual([[12, 0], [24, 2]]);
    expect(drawnNotes([[-96, 0], [24, 1], [24000, 2]], beat, 60).map((n) => n.time)).toEqual([1]);
  });

  it('adds a note, then takes it away', () => {
    const one = toggleNote([], 24, 1);
    expect(one).toEqual([[24, 1]]);
    expect(toggleNote(one, 24, 1)).toEqual([]);
    expect(tidy([[24, 1], [0, 3], [24, 1], [1.5, 0], [2, 9]])).toEqual([[0, 3], [24, 1]]);
  });

  it('repeats a bar over the next one', () => {
    expect(repeatBar([[0, 0], [24, 1], [100, 3]], 1)).toEqual([[0, 0], [24, 1], [96, 0], [120, 1]]);
  });

  it('keeps notes on the music when the tempo is doubled or the first beat moves', () => {
    const chart: DrawnNote[] = [[24, 0], [36, 1]];
    for (const to of [{ bpm: 240, offset: 0.5 }, { bpm: 120, offset: 1 }]) {
      const moved = moveGrid({ hard: chart }, beat, to)!.hard!;
      moved.forEach(([tick], i) => expect(tickTime(to, tick)).toBeCloseTo(tickTime(beat, chart[i][0]), 3));
    }
  });

  it('travels in a link that stays short', () => {
    const hard = Array.from({ length: 600 }, (_, i): DrawnNote => [i * 6, i % 4]);
    const shared = { title: 'Çok güzel 夜', artist: 'Me', bpm: 128.5, offset: 0.21, duration: 90, base: 'neon-01', charts: { chill: [[0, 1]] as DrawnNote[], hard } };
    const code = encodeChart(shared);
    expect(code.length).toBeLessThan(1000);
    expect(code).toMatch(/^[\w-]+$/);
    expect(decodeChart(code)).toEqual(shared);
  });

  it('refuses broken or hostile links', () => {
    for (const bad of ['', '1', '1AAAA', '2abc', '1!!!!', `1${'_'.repeat(400)}`]) expect(decodeChart(bad)).toBeNull();
    expect(readCharts({ hard: [[1, 2], 'x', [3]] })).toEqual({ hard: [[1, 2]] });
    expect(readCharts('x')).toBeUndefined();
  });
});

describe('swipes, slams and glides drawn by hand', () => {
  const glide: DrawnNote = [48, 0, { to: 3, step: 6 }];
  const moves: DrawnNote[] = [[0, 1, 'left'], [12, 2, 'up'], [24, 0, 'slam'], glide, [96, 3, 24], [144, 2]];

  it('become the notes the game plays', () => {
    const notes = drawnNotes(moves, beat, 60);
    expect(notes).toHaveLength(9);
    expect(countNotes(moves)).toBe(9);
    expect(notes.map((n) => n.flick)).toEqual(['left', 'up', 'slam', ...Array(6).fill(undefined)]);
    expect(notes.slice(3, 7).map((n) => [n.lane, n.glide?.i, n.glide?.n, n.glide?.dir])).toEqual([[0, 0, 4, 1], [1, 1, 4, 1], [2, 2, 4, 1], [3, 3, 4, 1]]);
    expect(fromNotes(notes, beat)).toEqual(moves);
    const run = new Run();
    run.load(notes, { bpm: 120, duration: 60, difficulty: 'normal', mode: 'synth' });
    expect(run.swipe('left', 0.5)).toBe('perfect');
    expect(run.swipe('up', 0.75)).toBe('perfect');
    expect(run.swipe('up', 1)).toBe('perfect'); // the slam
  });

  it('turn round with a mirrored chart', () => {
    const notes = applyMirrorToNotes(drawnNotes(moves, beat, 60), true);
    expect(notes[0]).toMatchObject({ lane: 2, flick: 'right' });
    expect(notes[3]).toMatchObject({ lane: 3, glide: { dir: -1 } });
  });

  it('keep the board to themselves where they need it', () => {
    expect(tidy([[0, 0, 'left'], [0, 3, 'right']])).toEqual([[0, 0, 'right'], [0, 3, 'left']]);
    expect(tidy([[24, 1], [24, 3, 'slam'], glide, [54, 3], [60, 0], [66, 0], [72, 0]])).toEqual([[24, 3, 'slam'], glide, [72, 0]]);
    expect(tidy([[0, 2, 96], [24, 0, 'slam']])).toEqual([[0, 2, 18], [24, 0, 'slam']]);
    expect(placeNote([[24, 1], [54, 3], [72, 0]], glide)).toEqual([[24, 1], glide, [72, 0]]);
    expect(placeNote([glide], [54, 3])).toEqual([[54, 3]]);
  });

  it('are placed, turned and removed by tapping', () => {
    let chart: DrawnNote[] = [[0, 1]];
    const seen = [];
    for (let i = 0; i < 4; i++) { chart = tapTool(chart, 'swipe', 0, 1, 6); seen.push(chart[0]?.[2]); }
    expect(seen).toEqual(['left', 'right', 'up', undefined]);
    expect(chart).toEqual([]);
    const slam = tapTool([[0, 1], [0, 2]], 'slam', 0, 0, 6);
    expect(slam).toEqual([[0, 0, 'slam']]);
    expect(tapTool(slam, 'slam', 0, 3, 6)).toEqual([]);
    expect(tapTool(slam, 'tap', 0, 3, 6)).toEqual([]);
    const run = tapTool([], 'glide', 48, 0, 6);
    expect(run).toEqual([glide]);
    expect(tapTool(run, 'glide', 60, 2, 6)).toEqual([]);
  });

  it('give a glide a comfortable speed at every tempo and snap', () => {
    for (const bpm of [30, 60, 87, 120, 174, 240, 440]) for (const grid of [24, 12, 8, 6, 4, 3]) {
      const gap = (glideStep(bpm, grid) * 60) / bpm / 24;
      expect(gap).toBeGreaterThanOrEqual(GLIDE_GAP.min);
      expect(gap).toBeLessThanOrEqual(GLIDE_GAP.max);
    }
  });

  it('travel in links and storage, and stay on the music when the tempo changes', () => {
    const shared = { title: 'A', artist: 'B', bpm: 120, offset: 0.5, duration: 60, base: undefined, charts: { hard: moves } };
    const code = encodeChart(shared);
    expect(code[0]).toBe('2');
    expect(decodeChart(code)).toEqual(shared);
    expect(readCharts(JSON.parse(JSON.stringify({ hard: moves })))).toEqual({ hard: moves });
    const to = { bpm: 240, offset: 0.5 };
    expect(moveGrid({ hard: moves }, beat, to)!.hard![3]).toEqual([96, 0, { to: 3, step: 12 }]);
    expect(readCharts({ hard: [[0, 0, 'down'], [24, 1, { to: 1, step: 6 }], [48, 1, { to: 9, step: 6 }], [72, 1, null]] })).toEqual({ hard: [[0, 0], [24, 1], [48, 1], [72, 1]] });
  });

  it('opens links made before the moves existed', () => {
    expect(decodeChart(OLD_PLAIN)?.charts).toEqual({ normal: [[0, 0], [12, 3], [24, 1]] });
    expect(decodeChart(OLD_HOLDS)?.charts).toEqual({ hard: [[0, 0, 24], [48, 2]], expert: [[0, 1], [6, 2]] });
  });

  it('come with the notes Fourbeat makes', () => {
    const hits: OwnSong['hits'] = Array.from({ length: 480 }, (_, i) => [0.5 + i * 0.25, i % 4 === 2 ? 1 : i % 2 ? 2 : 0, 1]);
    const song: OwnSong = { v: 1, id: 'own:t', title: 'T', artist: '', file: '', size: 0, duration: 125, ...beat, steadiness: 1, preview: [0, 10], hits, added: 0 };
    const kinds = new Set(madeChart(song, 'hard').map((n) => (typeof n[2] === 'object' ? 'glide' : n[2])));
    for (const kind of ['up', 'slam', 'glide']) expect(kinds).toContain(kind);
  });
});
