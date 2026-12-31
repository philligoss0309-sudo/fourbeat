import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('service worker install set', () => {
  const sw = readFileSync('public/sw.js', 'utf8');
  it('installs INSTALL, not the whole SHELL list', () => {
    expect(sw).toContain('cache.addAll(INSTALL)');
    expect(sw).not.toMatch(/addAll\(SHELL/);
  });
});
