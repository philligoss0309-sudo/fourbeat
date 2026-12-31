import { describe, expect, it } from 'vitest';
import { CHARACTER_LIST } from '../dancers/characters';
import { faceOffMs } from '../menu/face-off';
import { softCurve, EFFECT_CEILING } from './sounds';
import { splashTimes } from './times';
import { countdownAt, countStep, COUNT_FROM, LeadWatch, songEnd, StreakWatch } from './watch';

/** Feeds one score line per step and returns the news with its time. */
function follow(rows: [number, (number | null)[]][]) {
  const watch = new LeadWatch();
  return rows.flatMap(([now, scores]) => {
    const news = watch.feed(scores, now);
    return news ? [{ now, ...news }] : [];
  });
}

describe('lead changes', () => {
  it('says nothing about the first leader or a tie', () => {
    expect(follow([[0, [0, 0]], [150, [300, 0]], [900, [300, 300]], [2000, [600, 300]]])).toEqual([]);
  });

  it('calls a new leader once, after holding on for a moment', () => {
    const rows: [number, number[]][] = [[0, [300, 0]]];
    for (let t = 5000; t <= 7000; t += 150) rows.push([t, [300, 600]]);
    const news = follow(rows);
    expect(news).toHaveLength(1);
    expect(news[0]).toMatchObject({ leader: 1, comeback: false });
    expect(news[0]!.now - 5000).toBeGreaterThanOrEqual(350);
  });

  it('ignores a lead that is lost again at once, and stays quiet while the lead keeps swapping', () => {
    expect(follow([[0, [300, 0]], [5000, [300, 600]], [5150, [900, 600]], [5300, [900, 600]], [9000, [900, 600]]])).toEqual([]);
    const swaps: [number, number[]][] = [[0, [300, 0]]];
    for (let t = 1000; t < 21_000; t += 100) swaps.push([t, Math.floor(t / 1000) % 2 ? [300, 600] : [900, 600]]);
    const news = follow(swaps);
    expect(news.length).toBeGreaterThan(1);
    news.slice(1).forEach((n, i) => expect(n.now - news[i]!.now).toBeGreaterThanOrEqual(4000));
  });

  it('calls it a comeback only from well behind', () => {
    const from = (behind: number) => follow([[0, [10_000, 100]], [100, [10_000, behind]], [5000, [10_000, 10_100]], [5400, [10_000, 10_100]]]);
    expect(from(9500)[0]).toMatchObject({ leader: 1, comeback: true }); // 100 at the start was far behind too
    const near = follow([[0, [2000, 1990]], [5000, [2000, 2100]], [5400, [2000, 2100]]]);
    expect(near[0]).toMatchObject({ leader: 1, comeback: false });
  });

  it('leaves out someone who left', () => {
    expect(follow([[0, [300, 200]], [5000, [null, 200]], [5400, [null, 200]]])).toEqual([{ now: 5400, leader: 1, comeback: false }]);
  });
});

describe('streaks', () => {
  it('reports each step once, and again after a break', () => {
    const watch = new StreakWatch();
    expect([10, 49, 50, 51, 99, 104, 0, 50].map((n) => watch.feed(n))).toEqual([0, 0, 50, 0, 0, 100, 0, 50]);
  });
});

describe('the last count', () => {
  it('runs from five to one and is over with the last note', () => {
    for (const bpm of [80, 90, 128, 174]) {
      const step = countStep(bpm);
      expect(step).toBeGreaterThan(0.6);
      expect(countdownAt(100 - step * COUNT_FROM - 0.01, 100, bpm)).toBeNull();
      const seen = [0.1, 1.1, 2.1, 3.1, 4.1].map((n) => countdownAt(100 - step * COUNT_FROM + step * n, 100, bpm)!.n);
      expect(seen).toEqual([5, 4, 3, 2, 1]);
      expect(countdownAt(100, 100, bpm)).toBeNull();
    }
  });

  it('counts a last hold to its end', () => {
    expect(songEnd([{ time: 4 }, { time: 9, hold: 2 }, { time: 10 }])).toBe(11);
  });
});

describe('the splash', () => {
  it('keeps its beats in order for every pair, and lasts the same for both players', () => {
    for (const a of CHARACTER_LIST) {
      expect(splashTimes([a]).impact).toBeGreaterThan(splashTimes([a]).second);
      for (const b of CHARACTER_LIST) {
        const t = splashTimes([a, b]);
        expect([t.first, t.second, t.impact, t.part, t.end]).toEqual([t.first, t.second, t.impact, t.part, t.end].sort((x, y) => x - y));
        expect(faceOffMs([a, b])).toBe(faceOffMs([b, a]));
      }
    }
  });
});

describe('effect loudness', () => {
  it('cannot pass its ceiling, however much plays at once', () => {
    const curve = softCurve();
    expect(Math.max(...curve)).toBeCloseTo(EFFECT_CEILING);
    expect(Math.min(...curve)).toBeCloseTo(-EFFECT_CEILING);
  });
});
