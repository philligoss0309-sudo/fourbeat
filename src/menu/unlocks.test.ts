import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { unlockArt } from './unlocks';
import { COSMETIC_CATALOG } from '../versions/v12';

describe('unlock pictures', () => {
  it('has one for every cosmetic, and outfit pictures that exist and load late', () => {
    for (const item of COSMETIC_CATALOG) {
      const html = unlockArt(item, (src) => src);
      expect(html).toContain(`data-kind="${item.kind}"`);
      if (item.kind !== 'outfit') continue;
      expect(html).toContain('loading="lazy"');
      const file = /src="\.\/([^"?]+)/.exec(html)![1]!;
      expect(existsSync(`public/${file}`)).toBe(true);
    }
  });
});
