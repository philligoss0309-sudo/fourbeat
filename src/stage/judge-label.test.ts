import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { judgeDisplayText } from './judge-label';
import { FULL_CHARACTER_LIST } from '../dancers/characters';

describe('Sage Purrfect judgment text', () => {
  it('shows Purrfect only for Sage on a perfect hit', () => {
    expect(judgeDisplayText('perfect', 'sage')).toBe('Purrfect');
    for (const id of FULL_CHARACTER_LIST) {
      if (id !== 'sage') expect(judgeDisplayText('perfect', id)).toBe('perfect');
    }
  });
  it('leaves other judgements unchanged for every character', () => {
    for (const id of FULL_CHARACTER_LIST) {
      for (const c of ['great', 'good', 'miss', 'break', 'offbeat']) {
        expect(judgeDisplayText(c, id)).toBe(c);
      }
    }
  });
  it('main.ts changes only the text, keeping the judgement CSS class', () => {
    const main = readFileSync('src/main.ts').toString('utf8');
    expect(main).toContain('judgeEl.textContent = judgeDisplayText(callout, characterId);');
    expect(main).toContain('judgeEl.className = `judge ${callout}`;');
    const css = readFileSync('src/style.css').toString('utf8');
    expect(css).toContain('#judge.perfect { color: #ffe56a; }');
    expect(css).toMatch(/#judge \{[^}]*text-transform: uppercase;/);
  });
});
