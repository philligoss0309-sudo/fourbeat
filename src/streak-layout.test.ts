import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('streak layout', () => {
  it('keeps the combo counter and judgement words below the dancer', () => {
    const css = readFileSync('src/style.css').toString('utf8');
    const combo = css.slice(css.indexOf('#float-combo {'), css.indexOf('#float-combo.pop'));
    const judge = css.slice(css.indexOf('#judge {'), css.indexOf('#judge.show'));
    expect(combo).toContain('bottom: 24%');
    expect(combo).toContain('left: 8px');
    expect(combo).not.toContain('top: 10%');
    expect(judge).toContain('bottom: 16%');
    expect(judge).not.toContain('top: 64%');
  });
});
