import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { separateSaves, sitePrefix } from './site';

function fakeStore(start: Record<string, string>) {
  const map = new Map(Object.entries(start));
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() { return map.size; },
  };
}

describe('sites sharing one host', () => {
  it('leaves the live address and local servers on the plain names', () => {
    expect(sitePrefix('philligoss0309-sudo.github.io', '/fourbeat/')).toBe('');
    expect(sitePrefix('philligoss0309-sudo.github.io', '/fourbeat/index.html')).toBe('');
    expect(sitePrefix('localhost', '/')).toBe('');
    expect(sitePrefix('philligoss0309-sudo.github.io', '/fourbeat-claude/')).toBe('/fourbeat-claude/:');
  });

  it('starts from the live saves once and never writes to them', () => {
    const real = fakeStore({ 'fourbeat-prefs-v1': 'live', other: 'x' });
    const saves = separateSaves(real, '/t/:');
    expect(saves.getItem('fourbeat-prefs-v1')).toBe('live');
    expect(saves.getItem('other')).toBeNull();
    saves.setItem('fourbeat-prefs-v1', 'test');
    expect(real.map.get('fourbeat-prefs-v1')).toBe('live');
    real.setItem('fourbeat-prefs-v1', 'newer');
    expect(separateSaves(real, '/t/:').getItem('fourbeat-prefs-v1')).toBe('test');
  });

  it('is the first import of the game', () => {
    expect(readFileSync('src/main.ts', 'utf8')).toMatch(/^import '\.\/app\/site';/);
  });

  it.each([
    ['/fourbeat-claude/', ['fourbeat-shell-v101', 'fourbeat-shell-v101@/fourbeat-claude/'], []],
    ['/fourbeat-claude/', ['fourbeat-shell-v101', 'fourbeat-shell-v60@/fourbeat-claude/'], ['fourbeat-shell-v60@/fourbeat-claude/']],
    ['/fourbeat/', ['fourbeat-shell-v65', 'fourbeat-shell-v101', 'fourbeat-shell-v101@/fourbeat-claude/'], ['fourbeat-shell-v65']],
  ])('at %s the worker only clears its own old files', async (path, keys, gone) => {
    const deleted: string[] = [];
    const handlers: Record<string, (e: { waitUntil: (p: Promise<unknown>) => void }) => void> = {};
    const self = {
      registration: { scope: `https://x.github.io${path}` }, location: { href: `https://x.github.io${path}sw.js` },
      addEventListener: (name: string, fn: never) => { handlers[name] = fn; }, clients: { claim: async () => undefined }, skipWaiting: async () => undefined,
    };
    const caches = { keys: async () => keys, delete: async (k: string) => deleted.push(k), open: async () => ({ keys: async () => [] }) };
    new Function('self', 'caches', readFileSync('public/sw.js', 'utf8'))(self, caches);
    let done: Promise<unknown> = Promise.resolve();
    handlers.activate!({ waitUntil: (p) => { done = p; } });
    await done;
    expect(deleted).toEqual(gone);
  });
});
