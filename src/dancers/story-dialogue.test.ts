import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { portraitSrc } from './characters';
import { dialogueBustSrc, dialogueCast, isLastLine, NEON_DIALOGUE_BUST } from './story-dialogue';
import { STORY_BEATS } from '../versions/v13_1';

const beat = (id: string) => STORY_BEATS.find((b) => b.id === id)!;
const text = (path: string) => readFileSync(path, 'utf8');

describe('story dialogue screen', () => {
  it('lays out by speaker count, not beat category', () => {
    expect(dialogueCast(beat('neon-beat-1'))).toEqual(['neon', 'ginger', 'sage']);
    expect(dialogueCast(beat('duo-neon-ginger-1'))).toEqual(['neon', 'ginger']);
    expect(beat('neon-beat-2').category).toBe('solo');
    expect(dialogueCast(beat('neon-beat-2'))).toHaveLength(2);
    expect(dialogueCast(beat('crew-encore-finale'))).toHaveLength(4);
    for (const b of STORY_BEATS) {
      expect(dialogueCast(b).length).toBeGreaterThanOrEqual(2);
      expect(dialogueCast(b).length).toBeLessThanOrEqual(4);
    }
  });

  it('knows the last line', () => {
    const b = beat('neon-beat-1');
    expect(isLastLine(b, 0)).toBe(false);
    expect(isLastLine(b, b.lines.length - 1)).toBe(true);
  });

  it('uses the glowstick Neon bust on the dialogue screen only', () => {
    expect(dialogueBustSrc('neon')).toBe(NEON_DIALOGUE_BUST);
    expect(dialogueBustSrc('ginger')).toBe(portraitSrc('ginger'));
    expect(portraitSrc('neon')).toContain('neon-bust.png');
    expect(text('public/sw.js')).toContain(NEON_DIALOGUE_BUST);
  });

  it('replaces the inline readers with one hidden overlay', () => {
    const html = text('index.html');
    expect(html).toMatch(/id="story-dialogue"[^>]*hidden/);
    expect(html).not.toContain('story-reader');
    expect(html).not.toContain('REVIEW MOCKUP');
  });
});
