import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { VERSUS_CALLOUT_CHARACTERS, VERSUS_CALLOUT_STORAGE_KEY, VersusCalloutShuffle, versusCalloutSrc, type VersusResult } from './versus-callouts';

const RESULTS: VersusResult[] = ['win', 'loss'];

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
}

describe('versus callouts', () => {
  it('ships 30 clips and caches each one', () => {
    const sw = readFileSync('public/sw.js').toString('utf8');
    for (const id of VERSUS_CALLOUT_CHARACTERS)
      for (const result of RESULTS)
        for (const take of [1, 2, 3]) {
          const src = versusCalloutSrc(`${id}-versus-${result}-${take}`)!;
          expect(existsSync(`public/${src.slice(2)}`), src).toBe(true);
          expect(sw).toContain(`'${src}'`);
        }
    expect(versusCalloutSrc('neon-grade-S-1')).toBeNull();
  });

  it('plays all three before repeating, never opens a round with the last take, and persists', () => {
    const store = memory();
    let shuffle = new VersusCalloutShuffle(store);
    const played: string[] = [];
    for (let i = 0; i < 300; i += 1) {
      if (i % 7 === 0) shuffle = new VersusCalloutShuffle(store); // reload
      played.push(shuffle.next('ginger', 'win')!);
    }
    for (let i = 0; i < played.length; i += 3) expect(new Set(played.slice(i, i + 3)).size).toBe(3);
    for (let i = 1; i < played.length; i += 1) expect(played[i]).not.toBe(played[i - 1]);
    expect(played.every((p) => p.startsWith('ginger-versus-win-'))).toBe(true);
    expect(store.getItem(VERSUS_CALLOUT_STORAGE_KEY)).toContain('ginger-win');
    expect(shuffle.next('ginger', 'loss')).toMatch(/^ginger-versus-loss-[123]$/);
  });
});
