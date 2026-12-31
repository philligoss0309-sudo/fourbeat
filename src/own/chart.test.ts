import { describe, expect, it } from 'vitest';
import { decodeChart, drawnNotes, encodeChart, fromNotes, moveGrid, readCharts, repeatBar, tickTime, tidy, toggleNote, type DrawnNote } from './chart';

const beat = { bpm: 120, offset: 0.5 };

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
