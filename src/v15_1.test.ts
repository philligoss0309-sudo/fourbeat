import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isPauseOverlayTouch } from './input';
import {
  DEFAULT_VISUAL_SETTINGS,
  clampDancerOpacity,
  effectiveDancerOpacity,
  normalizeVisualSettings,
} from './settings';

const render = readFileSync('src/render.ts').toString('utf8');
const main = readFileSync('src/main.ts').toString('utf8');

describe('Fourbeat v15.1 — dancer Z3 layering & true-100% opacity', () => {
  it('draws the dancer at Z3: after lane glass + beat grid, before notes/bridges', () => {
    const laneGlass = render.indexOf('// Lane Dim scrim');
    const beatGrid = render.indexOf('this.drawBeatGrid(w, h, margin');
    const dancer = render.indexOf('this.drawDancer(w, h, beatPos');
    const notes = render.indexOf('// Visible notes & double-note bridges');
    const receptors = render.indexOf('drawReceptorGlow');
    expect(laneGlass).toBeGreaterThan(0);
    expect(beatGrid).toBeGreaterThan(laneGlass);
    expect(dancer).toBeGreaterThan(beatGrid);
    expect(notes).toBeGreaterThan(dancer);
    if (receptors > 0) expect(receptors).toBeGreaterThan(dancer);
    expect(render.split('this.drawDancer(w, h, beatPos').length - 1).toBe(1);
  });

  it('re-asserts crisp pixel-board smoothing right after the HD dancer and before notes', () => {
    const dancer = render.indexOf('this.drawDancer(w, h, beatPos');
    const reassert = render.indexOf('ctx.imageSmoothingEnabled = !pixelBoard;', dancer);
    const notes = render.indexOf('// Visible notes & double-note bridges');
    expect(reassert).toBeGreaterThan(dancer);
    expect(reassert).toBeLessThan(notes);
    expect(render).toContain('ctx.imageSmoothingEnabled = true;');
  });

  it('renders Solo & Duo at true 1.0 base presence (0 only in Focus Mode)', () => {
    expect(render).toContain('const presence = focusMode ? 0 : 1.0;');
    expect(render).not.toContain('computeDancerOpacity(pose, focusMode)');
    expect(render).toContain('ctx.globalAlpha = presence * soloMix * frameAlphaA * idolOpacity;');
    expect(render).toContain('ctx.globalAlpha = presence * duoSample.duoMix * duoSample.frameAlphaA * idolOpacity;');
    // At 100% slider u = 1.0, so alpha = 1.0 * soloMix * frameAlpha
    expect(effectiveDancerOpacity(1, false)).toBe(1);
    // 0% slider or Focus Mode short-circuits without touching the saved value
    expect(effectiveDancerOpacity(0, false)).toBe(0);
    expect(effectiveDancerOpacity(0.6, true)).toBe(0);
    const saved = clampDancerOpacity(0.6);
    effectiveDancerOpacity(saved, true);
    expect(saved).toBe(0.6);
    expect(render).toContain('if (idolOpacity > 0.001 && soloMix > 0.005 && imgA)');
  });

  it('keeps Ghost Dancer at 0.55*u (0.75*u during Sync-Lock flourish)', () => {
    expect(render).toContain('ctx.globalAlpha = (syncFlourish ? 0.75 : 0.55) * idolOpacity;');
  });
});

describe('Fourbeat v15.1 — dancerOpacity persistence in fourbeat-prefs-v1', () => {
  it('serializes dancerOpacity when saving prefs', () => {
    const start = main.indexOf("'fourbeat-prefs-v1', JSON.stringify(prefs)");
    const objStart = main.lastIndexOf('const prefs = {', start);
    expect(main.slice(objStart, start)).toContain('dancerOpacity: clampDancerOpacity(visuals.dancerOpacity)');
  });

  it('hydrates dancerOpacity from stored prefs (0..1, snapped to 5%)', () => {
    expect(normalizeVisualSettings({ dancerOpacity: 0.6 }).dancerOpacity).toBe(0.6);
    expect(normalizeVisualSettings({ dancerOpacity: 0.62 }).dancerOpacity).toBe(0.6);
    expect(normalizeVisualSettings({ dancerOpacity: 4 }).dancerOpacity).toBe(1);
    expect(normalizeVisualSettings({ dancerOpacity: -1 }).dancerOpacity).toBe(0);
    expect(normalizeVisualSettings({}).dancerOpacity).toBe(DEFAULT_VISUAL_SETTINGS.dancerOpacity);
    // round trip through JSON like localStorage
    const stored = JSON.parse(JSON.stringify({ dancerOpacity: clampDancerOpacity(60 / 100) }));
    expect(normalizeVisualSettings(stored).dancerOpacity).toBe(0.6);
  });
});

describe('Fourbeat v15.1 — stage touchmove pause guard', () => {
  const fake = (match: string | null) =>
    ({ closest: (sel: string) => (match && sel.includes(match) ? {} : null) }) as unknown as Element;

  it('returns early for touches inside any pause overlay surface or while paused', () => {
    for (const sel of ['.pause-overlay', '.pause-layer', '.pause-card', '#pause-layer']) {
      expect(isPauseOverlayTouch(fake(sel), false)).toBe(true);
    }
    expect(isPauseOverlayTouch(fake(null), true)).toBe(true);
    expect(isPauseOverlayTouch(fake(null), false)).toBe(false);
    expect(isPauseOverlayTouch(null, false)).toBe(false);
  });

  it('guards the stage touchmove listener in main.ts', () => {
    const idx = main.indexOf("stage.addEventListener(\n  'touchmove'");
    expect(idx).toBeGreaterThan(0);
    const block = main.slice(idx, idx + 400);
    expect(block).toContain("isPauseOverlayTouch(event.target, !pauseLayer.hidden || game.status === 'paused')");
    expect(block.indexOf('return;')).toBeLessThan(block.indexOf('event.preventDefault()'));
  });
});

describe('Fourbeat v15.1 — desktop cut-in clearance, sw v26, icons', () => {
  const css = readFileSync('src/style.css').toString('utf8');
  it('insets the desktop ribbon and callout copy inside .combo-cutin', () => {
    expect(css).toContain('inset: auto 0 26px 26px;');
    expect(css).not.toMatch(/\.combo-cutin-copy \{\s*position: absolute;\s*left: -14px;/);
  });

  it('bumps public/sw.js to fourbeat-shell-v28 and keeps custom PWA icons byte-for-byte', () => {
    const sw = readFileSync('public/sw.js').toString('utf8');
    expect(sw).toContain("const CACHE = 'fourbeat-shell-v28';");
    expect(readFileSync('public/icon-180.png').length).toBe(33460);
    expect(readFileSync('public/icon-192.png').length).toBe(36807);
    expect(readFileSync('public/icon-512.png').length).toBe(165405);
  });
});

describe('Fourbeat v15.1.2 — Hype Crowd Visibility + Beat-Synced Idol Penlights', () => {
  const crowd = readFileSync('src/crowd.ts').toString('utf8');
  it('raises the crowd (floorY h*0.72, taller baseH) and boosts silhouette + rim', () => {
    expect(crowd).toContain('const floorY = h * 0.72;');
    expect(crowd).toContain('const baseH = Math.min(h * 0.22, Math.max(72, w * 0.26));');
    expect(crowd).toContain('const rowAlpha = pass === 0 ? 0.36 + density * 0.24 : 0.48 + density * 0.30;');
    expect(crowd).toContain("const fill = pass === 0 ? '#110c22' : '#16102b';");
    expect(crowd).toMatch(/const rimAlpha = Math\.min\(\s*0\.46,/);
    expect(crowd).toContain('ctx.lineWidth = pass === 0 ? 1.4 : 2.0;');
  });
  it('draws beat-synced neon penlight wands on raised hands and keeps calm suppression', () => {
    expect(crowd).toContain('const wandLen = headR * 1.45;');
    expect(crowd).toContain("ctx.globalCompositeOperation = 'lighter';");
    expect(crowd).toContain('ctx.lineWidth = 5;');
    expect(crowd).toContain('(0.2 + 0.12 * beatGlow) * handLift * fade');
    expect(crowd).toContain('ctx.lineWidth = 1.6;');
    expect(crowd).toContain('(0.45 + 0.2 * beatGlow) * handLift * fade');
    expect(render).toContain('if (!calm) {\n      this.crowdDensityShown = drawCrowdLayer(');
  });
  it('bumps sw.js to fourbeat-shell-v28', () => {
    expect(readFileSync('public/sw.js').toString('utf8')).toContain("const CACHE = 'fourbeat-shell-v28'");
  });
});
