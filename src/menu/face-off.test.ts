import { describe, expect, it, vi } from 'vitest';
import { faceOffHtml, faceOffMs } from './face-off';
import type { MatchInfo } from '../online/protocol';
import { faceHtml, resultsHtml } from '../online/view';

vi.stubGlobal('document', { baseURI: 'http://localhost/' });
const columns = (html: string): number[][] => [...html.matchAll(/--l:([\d.]+)px;--w:([\d.]+)px;--x:([\d.]+)px/g)].map((m) => m.slice(1).map(Number));

describe('the face-off before a versus match', () => {
  it('covers the whole width with two, three or four dancers', () => {
    for (const cast of [['neon', 'sage'], ['neon', 'sage', 'drifa'], ['neon', 'neon', 'ginger', 'cherry']] as const) {
      const sides = columns(faceOffHtml(cast.map((character) => ({ character, color: '#fff' }))));
      expect(sides).toHaveLength(cast.length);
      let end = 0;
      for (const [left, width, middle] of sides as [number, number, number][]) {
        expect(left).toBeCloseTo(end);
        end = left + width;
        // Every dancer stands on the 1280 px canvas, which starts 1000 px in.
        expect(left + middle).toBeGreaterThan(1000);
        expect(left + middle).toBeLessThan(2280);
      }
      expect(end).toBeCloseTo(3280);
    }
  });

  it('lasts the same for every player, whoever is listed first', () => {
    expect(faceOffMs(['ginger', 'neon'])).toBe(faceOffMs(['neon', 'ginger']));
  });

  it('puts this player on the left online', () => {
    const player = (id: string, name: string) => ({ id, name, character: 'neon' as const, ready: true });
    const match: MatchInfo = { matchNo: 1, hostId: 'a', settings: { trackId: 'neon-01', difficulty: 'normal' }, players: [player('a', 'DUCK-11'), player('b', 'MANGO-22')] };
    const html = faceHtml(match, 'b');
    expect(html.indexOf('MANGO-22')).toBeLessThan(html.indexOf('DUCK-11'));
    expect(html).toContain('MANGO-22<i>YOU</i>');
  });
});

describe('online results when a rival leaves', () => {
  it('gives the match to the player who finished, even from behind', () => {
    const row = (id: string, score: number, dnf: 'disconnected' | null) => ({ id, name: id.toUpperCase(), character: 'neon' as const, host: id === 'a', dnf, stats: { score, accuracy: 90, combo: 0, maxCombo: 9, groove: 60 } });
    const html = resultsHtml({ rows: [row('left', 900, 'disconnected'), row('stayed', 100, null)], me: 'stayed', host: true, code: 'ABCD', matchNo: 1, settings: { trackId: 'neon-01', difficulty: 'normal' }, notice: '' });
    expect(html.indexOf('data-card="STAYED"')).toBeLessThan(html.indexOf('data-card="LEFT"'));
    expect(html).toContain('OTHER PLAYER DID NOT FINISH');
  });
});
