import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_VISUAL_SETTINGS, normalizeVisualSettings } from '../rules/settings';
import { BACKDROP_ACTIVE_CENTER_DARKEN, computeStageBackdropVisibility } from './v14';
import {
  BACKDROP_BAKE_BRIGHTNESS,
  BACKDROP_BAKE_FILTER,
  BACKDROP_BAKE_SATURATION,
  backdropVerticalAnchor,
  computeBackdropBakeRect,
} from './v15';

const render = readFileSync('src/stage/render.ts').toString('utf8');

describe('Fourbeat v15.1.1 — Backdrop Visibility Fix', () => {
  it('1. defaults laneDim to 35 and removes the 0.36 lane-glass floor', () => {
    expect(DEFAULT_VISUAL_SETTINGS.laneDim).toBe(35);
    expect(normalizeVisualSettings({}).laneDim).toBe(35);
    expect(render).toContain('Math.max(0, Math.min(0.85, (effectiveDim / 100) * 0.72 * skinTokens.laneGlassAlphaScale))');
    expect(render).not.toContain('Math.max(0.36, Math.min(0.88');
    const glass = (dim: number, scale = 1) => Math.max(0, Math.min(0.85, (dim / 100) * 0.72 * scale));
    expect(glass(35)).toBeCloseTo(0.252, 5);
    expect(glass(0)).toBe(0);
    expect(glass(90)).toBeCloseTo(0.648, 5);
  });

  it('2. uses baseDarken 0.08 and 0.45x vignette whenever a real backdrop is drawn', () => {
    expect(BACKDROP_ACTIVE_CENTER_DARKEN).toBe(0.08);
    for (const o of [{ calmBackground: false, reducedMotion: false }, { calmBackground: false, reducedMotion: true }, { calmBackground: true, reducedMotion: false }]) {
      const v = computeStageBackdropVisibility({ focusMode: false, backdropReady: true, skinCenterDarken: 0.35, ...o });
      expect(v.drawBackdrop).toBe(true);
      expect(v.centerDarken).toBe(0.08);
    }
    expect(computeStageBackdropVisibility({ focusMode: true, calmBackground: false, reducedMotion: false, backdropReady: true }).drawBackdrop).toBe(false);
    expect(render).toContain('(vis.drawBackdrop ? BACKDROP_VIGNETTE_SCALE : 1)');
    expect(render).toContain('const BACKDROP_VIGNETTE_SCALE = 0.45;');
  });

  it('3. lifts the one-time bake 1.18x brightness / 1.12x saturation and anchors portrait crops at 0.42', () => {
    expect(BACKDROP_BAKE_FILTER).toBe('brightness(1.18) saturate(1.12)');
    expect(BACKDROP_BAKE_BRIGHTNESS).toBe(1.18);
    expect(BACKDROP_BAKE_SATURATION).toBe(1.12);
    expect(render).toContain('octx.filter = BACKDROP_BAKE_FILTER;');
    expect(render).toContain('liftBackdropPixels(octx, off.width, off.height)');
    expect(backdropVerticalAnchor(390, 700)).toBe(0.42);
    expect(backdropVerticalAnchor(1280, 600)).toBe(0.46);
    const portrait = computeBackdropBakeRect(2048, 2048, 390, 700, 2);
    expect(portrait.dy).toBeCloseTo((portrait.bakeHeight - portrait.dh) * 0.42, 5);
    const desktop = computeBackdropBakeRect(2048, 2048, 664, 583, 1);
    expect(desktop.dy).toBeCloseTo((desktop.bakeHeight - desktop.dh) * 0.46, 5);
  });

  it('bumps sw.js to fourbeat-shell-v104 and preserves custom PWA icons', () => {
    expect(readFileSync('public/sw.js').toString('utf8')).toContain("const CACHE = 'fourbeat-shell-v104'");
    expect(readFileSync('public/icon-180.png').length).toBe(33460);
    expect(readFileSync('public/icon-192.png').length).toBe(36807);
    expect(readFileSync('public/icon-512.png').length).toBe(165405);
  });
});
