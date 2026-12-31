import { describe, expect, it, vi } from 'vitest';
import type { VisualSettings } from '../rules/settings';
import { faceOffMs } from '../menu/face-off';
import { SPLIT_KEYS, SPLIT_SWIPE_KEYS, SPLIT_SWIPE_LABELS, resultsView, sideRenderer, splitKey, splitSwipe } from './split';

const calls = vi.hoisted(() => [] as string[]);
vi.mock('../stage/render', () => ({
  Renderer: class {
    duoDisabled = false;
    setSettings(): void {}
    setCharacter(id: string): void {
      calls.push(`dancer ${id}`);
    }
    armAssets(): void {
      calls.push('load song art');
    }
  },
}));

describe('local stage', () => {
  it('loads the dancer, venue and crowd for each side', () => {
    const renderer = sideRenderer({} as HTMLCanvasElement, {} as VisualSettings, 'ginger');
    expect(calls).toEqual(['dancer ginger', 'load song art']);
    expect(renderer.duoDisabled).toBe(true);
  });
});

describe('the face-off before the count', () => {
  it('lasts until both names have been said, and Ginger has the long line', () => {
    expect(faceOffMs(['neon', 'sage'])).toBe(3390);
    expect(faceOffMs(['ginger', 'neon'])).toBeGreaterThan(2900 + 1000);
  });
});

describe('local split-screen swipe keys', () => {
  it('gives each player left, up and right on keys nobody plays lanes with', () => {
    const lanes = SPLIT_KEYS.flat();
    const keys = SPLIT_SWIPE_KEYS.flatMap((set) => Object.keys(set));
    expect(new Set([...lanes, ...keys]).size).toBe(16);
    for (const player of [0, 1] as const) {
      expect(new Set(Object.values(SPLIT_SWIPE_KEYS[player]!))).toEqual(new Set(['left', 'up', 'right']));
      for (const dir of ['left', 'up', 'right'] as const) expect(splitSwipe(`Key${SPLIT_SWIPE_LABELS[player]![dir]}`)).toEqual({ player, dir });
    }
    expect(splitSwipe('KeyA')).toBeNull();
  });
});

describe('local split-screen keys (as mocked)', () => {
  it('gives each player four distinct keys', () => {
    expect(splitKey('KeyA')).toEqual({ player: 0, lane: 0 });
    expect(splitKey('Semicolon')).toEqual({ player: 1, lane: 3 });
    expect(splitKey('ArrowLeft')).toBeNull();
    expect(new Set(SPLIT_KEYS.flat()).size).toBe(8);
  });
});

describe('local results (rev7 wording)', () => {
  const t = (score: number, accuracy: number, maxCombo: number) => ({ score, accuracy, maxCombo });
  it('decides by score, then accuracy, then max combo', () => {
    expect(resultsView(t(184320, 96.4, 112), t(171905, 91.2, 64), 's')).toMatchObject({ winner: 0, pill: 'WINNER DECIDED BY SCORE', badge: '12,415', unit: 'POINTS' });
    expect(resultsView(t(100, 94.1, 9), t(100, 96.4, 3), 's')).toMatchObject({ winner: 1, pill: 'SCORES TIED · WINNER BY ACCURACY', badge: '+2.3%' });
    expect(resultsView(t(100, 96.4, 128), t(100, 96.4, 112), 's')).toMatchObject({ winner: 0, pill: 'SCORE AND ACCURACY TIED · WINNER BY MAX COMBO', badge: '+16' });
  });
  it('rolls dice when all three are equal, the same way for the same match', () => {
    const view = resultsView(t(100, 96.4, 12), t(100, 96.4, 12), 'match-1');
    expect(view.how).toBe('dice');
    expect(resultsView(t(100, 96.4, 12), t(100, 96.4, 12), 'match-1')).toEqual(view);
    const { faces, winner } = view.dice!;
    expect(winner).toBe(view.winner === 0 ? 'p1' : 'p2');
    expect(faces[winner]!).toBeGreaterThan(faces[winner === 'p1' ? 'p2' : 'p1']!);
  });
});
