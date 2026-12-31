import { describe, expect, it, vi } from 'vitest';
import { rollDice } from '../menu/dice';
import { settleTop } from './ranking';
import { resultsHtml, type ResultsModel } from './view';

const stats = { score: 500, accuracy: 90, combo: 0, maxCombo: 20, groove: 60 };
const row = (id: string, extra = {}) => ({ id, name: id.toUpperCase(), character: 'neon' as const, host: id === 'a', stats, dnf: null, ...extra });
const model = (rows: ResultsModel['rows'], me: string): ResultsModel => ({ rows, me, host: me === 'a', code: 'ABCD', matchNo: 1, settings: { trackId: 'neon-01', difficulty: 'normal' }, notice: '' });

vi.stubGlobal('document', { baseURI: 'http://localhost/' });

describe('full-tie dice', () => {
  it('picks one winner regardless of row order, and can pick any contender', () => {
    const wins = new Set<string>();
    for (let n = 0; n < 200; n += 1) {
      const a = rollDice('m' + n, ['a', 'b', 'c']);
      expect(rollDice('m' + n, ['c', 'a', 'b'])).toEqual(a);
      expect(Object.values(a.faces).filter((f) => f === a.faces[a.winner])).toHaveLength(1);
      wins.add(a.winner);
    }
    expect([...wins].sort()).toEqual(['a', 'b', 'c']);
  });
  it('gives every client the same winner for two and four players', () => {
    for (const rows of [[row('a'), row('b')], [row('a'), row('b'), row('c'), row('d')]]) {
      const first = settleTop(rows, 'seed');
      expect(settleTop([...rows].reverse(), 'seed').rows[0]!.id).toBe(first.rows[0]!.id);
      const html = resultsHtml(model(rows, 'a'));
      expect(html).toContain('DICE');
      expect(html).not.toMatch(/draw|>RESULT</i);
      expect(resultsHtml(model([...rows].reverse(), 'b'))).toContain('DICE');
    }
  });
  it('does not roll when only one of the tied players finished', () => {
    const s = settleTop([row('a', { dnf: 'disconnected' }), row('b')], 'seed');
    expect(s.dice).toBeNull();
    expect(s.rows[0]!.id).toBe('b');
  });
});
