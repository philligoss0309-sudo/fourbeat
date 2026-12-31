import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Run } from '../rules/game';
import {
  BASE_SCROLL_PX_PER_SEC,
  DEFAULT_VISUAL_SETTINGS,
  LANE_PALETTES,
  clampLaneDim,
  clampOffsetMs,
  clampScrollSpeed,
  findDoubleNotePairs,
  formatTimeMMSS,
  normalizeVisualSettings,
  paletteColors,
  scrollPxPerSec,
  scrollSpeedLabel,
} from '../rules/settings';
import type { Note } from '../rules/types';

function makeNote(time: number, lane: number): Note {
  return { time, lane, judged: false, skipped: false };
}

describe('v10 readability, settings, double-note bridge & restart', () => {
  it('defaults to zero-red De-Conflicted palette, Character Unique notes, Subtle beat grid, and Slate miss feedback', () => {
    expect(DEFAULT_VISUAL_SETTINGS.lanePalette).toBe('deconflicted');
    expect(LANE_PALETTES.deconflicted).toEqual(['#2EE9FF', '#E040FB', '#FFD23F', '#38F2A8']);
    expect(DEFAULT_VISUAL_SETTINGS.noteStyle).toBe('character');
    expect(DEFAULT_VISUAL_SETTINGS.beatGrid).toBe('subtle');
    expect(DEFAULT_VISUAL_SETTINGS.missFeedback).toBe('slate');
    expect(DEFAULT_VISUAL_SETTINGS.compactPlayUi).toBe(false);
    expect(DEFAULT_VISUAL_SETTINGS.laneDim).toBe(35);
  });

  it('clamps and normalizes persisted VisualSettings cleanly', () => {
    const clean = normalizeVisualSettings({
      compactPlayUi: true,
      scrollSpeed: 9.9,
      laneDim: 120,
      calmBackground: true,
      noteStyle: 'classic',
      lanePalette: 'high-contrast',
      beatGrid: 'bright',
      missFeedback: 'pulse',
      earlyLate: true,
      offsetMs: -350,
    });
    expect(clean).toMatchObject({
      compactPlayUi: true,
      scrollSpeed: 2.0,
      laneDim: 90,
      calmBackground: true,
      noteStyle: 'classic',
      lanePalette: 'high-contrast',
      beatGrid: 'bright',
      missFeedback: 'pulse',
      earlyLate: true,
      offsetMs: -200,
    });
    expect(clampScrollSpeed(0.1)).toBe(0.8);
    expect(clampLaneDim(-10)).toBe(0);
    expect(clampOffsetMs(250)).toBe(200);
    expect(paletteColors('classic')[0]).toBe('#ff3d8a');
  });

  it('computes constant scroll speed decoupled from canvas height & difficulty', () => {
    expect(scrollPxPerSec(1.0)).toBe(BASE_SCROLL_PX_PER_SEC);
    expect(scrollPxPerSec(1.5)).toBe(BASE_SCROLL_PX_PER_SEC * 1.5);
    expect(scrollSpeedLabel(0.8)).toContain('CHILL');
    expect(scrollSpeedLabel(1.2)).toContain('NORMAL');
    expect(scrollSpeedLabel(1.4)).toContain('FAST');
    expect(scrollSpeedLabel(1.9)).toContain('TURBO');
  });

  it('pairs simultaneous double notes without pairing staggered singles', () => {
    const notes = [
      makeNote(1.0, 2),
      makeNote(1.0, 0),
      makeNote(1.25, 1),
      makeNote(1.3, 3), // 50ms apart = staggered singles, NOT a chord
      makeNote(2.0, 1),
      makeNote(2.002, 3), // within 8ms = simultaneous chord
    ];
    const pairs = findDoubleNotePairs(notes, 0, 3.0, 1000);
    expect(pairs).toHaveLength(2);
    expect(pairs[0]![0].lane).toBe(0);
    expect(pairs[0]![1].lane).toBe(2);
    expect(pairs[1]![0].lane).toBe(1);
    expect(pairs[1]![1].lane).toBe(3);
  });

  it('tracks early/late timingDelta and resets chart cleanly on Run.reset()', () => {
    const run = new Run();
    const notes = [makeNote(1.0, 0), makeNote(2.0, 1)];
    run.load(notes, { bpm: 128, duration: 60, difficulty: 'normal', mode: 'synth' });

    // Early hit (-0.025s = FAST)
    const hit1 = run.tryHit(0, 0.975);
    expect(hit1).toBe('perfect');
    expect(run.lastJudge?.timingDelta).toBeCloseTo(-0.025, 4);
    expect(run.score.combo).toBe(1);

    // Late hit (+0.06s = SLOW)
    const hit2 = run.tryHit(1, 2.06);
    expect(hit2).toBe('great');
    expect(run.lastJudge?.timingDelta).toBeCloseTo(0.06, 4);
    expect(run.score.combo).toBe(2);

    // Clean restart resets score, combo, notes, cursor
    run.reset();
    expect(run.status).toBe('playing');
    expect(run.score.score).toBe(0);
    expect(run.score.combo).toBe(0);
    expect(run.lastJudge).toBeNull();
    expect(run.notes.every((n) => !n.judged && !n.skipped)).toBe(true);
    expect(run.tryHit(0, 1.0)).toBe('perfect');
  });

  it('formats pause timestamps cleanly and removes unconfirmed topbar Quit + static scanlines', () => {
    expect(formatTimeMMSS(0)).toBe('00:00');
    expect(formatTimeMMSS(74.8)).toBe('01:14');
    const html = readFileSync('index.html').toString('utf8');
    const css = readFileSync('src/style.css').toString('utf8');
    expect(html).not.toContain('id="quit-btn"');
    expect(html).toContain('id="restart-btn"');
    expect(html).toContain('id="visuals-modal"');
    expect(css).not.toContain('.stage::after');
    expect(css).not.toContain('.stage.miss-flash');
  });
});
