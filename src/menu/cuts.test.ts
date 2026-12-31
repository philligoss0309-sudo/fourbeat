import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ROUTES } from './cuts';

const read = (path: string): string => readFileSync(path).toString('utf8');

describe('cuts between menus', () => {
  it('names only buttons the game has', () => {
    const pages = ['tour', 'own', 'battle', 'local', 'online'].flatMap((dir) =>
      readdirSync(`src/${dir}`).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')).map((f) => read(`src/${dir}/${f}`)),
    );
    const source = [read('index.html'), ...pages].join('\n');
    for (const [selector] of ROUTES) {
      for (const [, id] of selector.matchAll(/#([\w-]+)/g)) expect(source, id).toMatch(new RegExp(`id="${id}"|id = '${id}'`));
      for (const [, name, value] of selector.matchAll(/\[data-(act|own)="(\w+)"\]/g)) {
        expect(source, value).toMatch(new RegExp(`data-${name}="${value}"|btn\\('${value}'|, '${value}', '|'close'\\)`));
      }
    }
  });

  it('has a word for every way in, and none for the way back', () => {
    expect(ROUTES.filter(([, word]) => !word)).toHaveLength(1);
    expect(ROUTES.at(-1)![1]).toBe('');
  });

  it('keeps panels still for people who ask for less motion', () => {
    const css = read('src/menu/cuts.css');
    const before = css.slice(0, css.indexOf('@media (prefers-reduced-motion: no-preference)'));
    expect(before).not.toContain('animation');
  });
});
