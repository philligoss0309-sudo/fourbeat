/**
 * Every page on one host shares localStorage, and a test site lives on the live game's host.
 * Anywhere under another path, saves go under that path's own names. The first visit starts from
 * a copy of the live saves, so records and unlocks carry over, and nothing is ever written back.
 * main.ts imports this before anything that reads a save.
 */
const LIVE_PATH = '/fourbeat/';

export function sitePrefix(host: string, pathname: string): string {
  const path = pathname.replace(/[^/]*$/, '');
  return host.endsWith('.github.io') && path !== LIVE_PATH ? `${path}:` : '';
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

export function separateSaves(real: Store, prefix: string): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const marker = `${prefix}ready`;
  if (real.getItem(marker) === null) {
    const live: string[] = [];
    for (let i = 0; i < real.length; i++) {
      const key = real.key(i);
      if (key?.startsWith('fourbeat')) live.push(key);
    }
    for (const key of live) real.setItem(prefix + key, real.getItem(key) ?? '');
    real.setItem(marker, '1');
  }
  return {
    getItem: (key) => real.getItem(prefix + key),
    setItem: (key, value) => real.setItem(prefix + key, value),
    removeItem: (key) => real.removeItem(prefix + key),
  };
}

if (typeof window !== 'undefined' && typeof location !== 'undefined') {
  try {
    const prefix = sitePrefix(location.hostname, location.pathname);
    if (prefix) Object.defineProperty(window, 'localStorage', { value: separateSaves(window.localStorage, prefix), configurable: true });
  } catch {
    /* storage is blocked: the game already runs without saves */
  }
}
