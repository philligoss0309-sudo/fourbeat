import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { characterHypeVocal, characterPeakVocal, characterPickerHypeVocal, characterSelectionFollowUp, characterNameVocal } from './barks';
import { CHARACTER_LIST } from '../dancers/characters';
import { GradeCalloutShuffle, gradeCalloutSrc } from './grade-callouts';
import { VersusCalloutShuffle, versusCalloutSrc } from './versus-callouts';
import { STORY_BEATS } from '../versions/v13_1';
import { expectedVocalSetFiles, menuLineVocal, storyLineVocal, vocalSetSrc, RECORDED_VOCAL_SET_FILES } from './vocal-set';

describe('Ginger selection quote', () => {
  it('selecting Ginger plays only her name line', () => {
    expect(characterSelectionFollowUp('ginger', false)).toBeNull();
    expect(characterNameVocal('ginger')).toBe('ginger-name');
  });
  it('tapping Ginger again still plays her peak line', () => {
    expect(characterSelectionFollowUp('ginger', true)).toBe('ginger-peak');
  });
  it('leaves the other dancers unchanged', () => {
    for (const id of CHARACTER_LIST) {
      if (id === 'ginger') continue;
      expect(characterSelectionFollowUp(id, false)).toBe(characterHypeVocal(id));
      expect(characterSelectionFollowUp(id, true)).toBe(characterPeakVocal(id));
    }
  });
  it('opening the picker does not play Ginger hype, and keeps the file', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    expect(characterPickerHypeVocal('ginger')).toBeNull();
    expect(main).toContain('if (open) barks.play(characterPickerHypeVocal(characterId));');
    expect(main).not.toContain('if (open) barks.play(characterHypeVocal(characterId));');
    expect(main).toContain('characterSelectionFollowUp(id, same)');
    expect(readFileSync('public/audio/vocals/ginger-hype-1.mp3').length).toBeGreaterThan(1000);
  });
  it('opening the picker still plays the other dancers hype lines', () => {
    for (const id of CHARACTER_LIST) {
      if (id === 'ginger') continue;
      expect(characterPickerHypeVocal(id)).toBe(characterHypeVocal(id));
    }
  });
});

describe('approved vocal set', () => {
  it('lists 15 Drífa grades, 6 Drífa versus lines, every story line, and 4 menu lines', () => {
    const files = expectedVocalSetFiles();
    const storyLines = STORY_BEATS.reduce((n, b) => n + b.lines.length, 0);
    expect(files.filter((f) => f.name.startsWith('drifa-grade-'))).toHaveLength(15);
    expect(files.filter((f) => f.name.startsWith('drifa-versus-'))).toHaveLength(6);
    expect(files.filter((f) => f.name.startsWith('story-'))).toHaveLength(storyLines);
    expect(files.filter((f) => f.name.startsWith('menu-'))).toHaveLength(4);
    expect(files.some((f) => /duo-link|unlocked/.test(f.name))).toBe(false);
  });
  it('has all 162 recordings on disk and in the service worker precache', () => {
    const files = expectedVocalSetFiles();
    expect(files).toHaveLength(162);
    expect(RECORDED_VOCAL_SET_FILES.size).toBe(162);
    const sw = readFileSync('public/sw.js', 'utf8');
    for (const f of files) {
      expect(readFileSync('public/' + f.src.slice(2)).length).toBeGreaterThan(1000);
      expect(sw).toContain("'" + f.src + "',");
    }
  });
  it('puts Drífa in the grade and versus rotations with the delivered paths', () => {
    expect(new GradeCalloutShuffle().next('drifa', 'S')).toMatch(/^drifa-grade-S-[123]$/);
    expect(new VersusCalloutShuffle().next('drifa', 'win')).toMatch(/^drifa-versus-win-[123]$/);
    expect(gradeCalloutSrc('drifa-grade-S-1') ?? vocalSetSrc('drifa-grade-S-1')).toBe('./audio/grades/drifa-S-1.mp3');
    expect(versusCalloutSrc('drifa-versus-loss-2') ?? vocalSetSrc('drifa-versus-loss-2')).toBe('./audio/versus/drifa-loss-2.mp3');
    expect(storyLineVocal('drifa-beat-1', 0)).toBe('story-drifa-beat-1-1');
  });
  it('speaks delivered story lines and the four menu lines', () => {
    expect(storyLineVocal('neon-beat-1', 0)).toBe('story-neon-beat-1-1');
    expect(storyLineVocal('drifa-beat-1', 1)).toBe('story-drifa-beat-1-2');
    for (const m of ['menu-welcome', 'menu-locked', 'menu-equipped', 'menu-ready'] as const) expect(menuLineVocal(m)).toBe(m);
  });
  it('does not add duo link-up audio or archived menu barks', () => {
    const sw = readFileSync('public/sw.js', 'utf8');
    expect(sw).not.toContain('voice-barks');
    expect([...RECORDED_VOCAL_SET_FILES].some((n) => n.includes('link'))).toBe(false);
  });
});
