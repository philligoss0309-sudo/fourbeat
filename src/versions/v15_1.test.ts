import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isPauseOverlayTouch } from '../rules/input';
import {
  DEFAULT_VISUAL_SETTINGS,
  clampDancerOpacity,
  effectiveDancerOpacity,
  normalizeVisualSettings,
} from '../rules/settings';

const render = readFileSync('src/stage/render.ts').toString('utf8');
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

  it('bumps public/sw.js to fourbeat-shell-v106 and keeps custom PWA icons byte-for-byte', () => {
    const sw = readFileSync('public/sw.js').toString('utf8');
    expect(sw).toContain("const CACHE = 'fourbeat-shell-v106';");
    expect(readFileSync('public/icon-180.png').length).toBe(33460);
    expect(readFileSync('public/icon-192.png').length).toBe(36807);
    expect(readFileSync('public/icon-512.png').length).toBe(165405);
  });
});

describe('Fourbeat v15.1.2 — Hype Crowd Visibility + Beat-Synced Idol Penlights', () => {
  const crowd = readFileSync('src/stage/crowd.ts').toString('utf8');
  it('raises the crowd (floorY h*0.72, taller baseH) and boosts silhouette + rim', () => {
    expect(crowd).toContain('const floorY = h * 0.72;');
    expect(crowd).toContain('const baseH = Math.min(h * 0.22, Math.max(72, w * 0.26));');
    expect(crowd).toContain('const rowAlpha = pass === 0 ? 0.68 + density * 0.22 : 0.84 + density * 0.14;');
    expect(crowd).toContain("const fill = pass === 0 ? '#090616' : '#05030d';");
    expect(crowd).toMatch(/const rimAlpha = Math\.min\(\s*0\.72,/);
    expect(crowd).toContain('ctx.lineWidth = pass === 0 ? 1.6 : 2.2;');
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
  it('bumps sw.js to fourbeat-shell-v106', () => {
    expect(readFileSync('public/sw.js').toString('utf8')).toContain("const CACHE = 'fourbeat-shell-v106'");
  });
});

describe('Fourbeat v15.1.3 — Concert-poster backlit footlight glow', () => {
  const crowd = readFileSync('src/stage/crowd.ts').toString('utf8');
  it('replaces the dark haze band with additive horizon wash + center stage-lip spill before the rows', () => {
    expect(crowd).not.toContain("ctx.fillStyle = '#090612';");
    expect(crowd).toContain('const hazeAlpha = Math.min(0.68, 0.16 + density * 0.36 + pulse * look.pulse * 0.16);');
    expect(crowd).toContain('ctx.createLinearGradient(0, top, 0, floorY + baseH * 0.28)');
    expect(crowd).toContain('const top = floorY - baseH * 1.25;');
    expect(crowd).toContain('wash.addColorStop(0.78, hexFadeCrowd(flashAccent, hazeAlpha * 0.60));');
    expect(crowd).toContain('if (density > 0.20)');
    expect(crowd).toContain('Math.min(0.42, (density - 0.18) * 0.34 + pulse * look.pulse * 0.14)');
    expect(crowd).toContain('Math.min(0.52, (density - 0.18) * 0.44 + pulse * look.pulse * 0.10)');
    expect(crowd).toContain('if (density > 0.45)');
    expect(crowd).toContain('const beamAlpha = Math.min(0.24, (density - 0.45) * 0.32 + pulse * 0.08);');
    expect(crowd).toContain('Math.max(w * 0.62, baseH * 1.75)');
    expect(crowd).toContain("const bounceAmp = look.tier === 'peak' ? 9.5 : look.tier === 'high' ? 5.5 : 2.2;");
    expect(crowd.indexOf('const wash = ctx.createLinearGradient')).toBeLessThan(crowd.indexOf('for (let pass = 0; pass < 2; pass++)'));
    expect(crowd).not.toContain('shadowBlur =');
  });
  it('keeps crowd suppressed for dismal, calmBackground and focusMode', () => {
    expect(crowd).toContain("if (tier === 'dismal' || !Number.isFinite(energy) || energy < 40) return 0;");
    expect(render).toContain('const calm = this.settings.calmBackground || focus;');
    expect(render).toContain('if (!calm) {\n      this.crowdDensityShown = drawCrowdLayer(');
  });
});

describe('Fourbeat v15.1.4 — combo-50 hitch fix (cut-in pre-warm + staggered Duo decode)', () => {
  const mainSrc = readFileSync('src/main.ts').toString('utf8');
  const renderSrc = readFileSync('src/stage/render.ts').toString('utf8');
  const html = readFileSync('index.html').toString('utf8');
  const css = readFileSync('src/style.css').toString('utf8');
  it('preloads + decodes the cut-in strip immediately at character select and song start', () => {
    expect(mainSrc).not.toContain('requestIdleCallback(run, { timeout: 800 })');
    expect(mainSrc).toContain('img.decode().catch(() => {});');
    expect(mainSrc.split('scheduleCutinStripPreload(id, equippedOutfitFor(cosmetics, id));').length - 1).toBeGreaterThanOrEqual(1);
    expect(mainSrc).toContain('scheduleCutinStripPreload(characterId, equippedOutfitFor(cosmetics, characterId));');
  });
  it('keeps the cut-in composited (no display:none) and uses a warm <img> instead of background-image', () => {
    expect(html).toContain('class="combo-cutin is-warm-hidden"');
    expect(html).not.toContain('id="combo-cutin" class="combo-cutin" hidden');
    expect(css).toContain('.combo-cutin.is-warm-hidden {');
    expect(mainSrc).not.toContain('comboCutinEl.hidden = true;');
    expect(mainSrc).toContain("comboCutinCanvas.trigger(");
    expect(mainSrc).not.toContain('comboCutinStrip.style.backgroundImage = ' + String.fromCharCode(96));
  });
  it('stagger-decodes Duo frames one per animation frame and pre-warms at character select', () => {
    expect(renderSrc).toContain('scheduleDuoDecodeStep(step);');
    expect(renderSrc).toContain('const advance = () => scheduleDuoDecodeStep(step);');
    expect(renderSrc).toContain('// v15.1.4: pre-warm Duo frames (staggered) at character select / song setup, well before combo 50.');
    expect(renderSrc).toContain('const queue: Array<[HTMLImageElement, string]> = [];');
  });
  it('bumps sw.js to fourbeat-shell-v106', () => {
    expect(readFileSync('public/sw.js').toString('utf8')).toContain("const CACHE = 'fourbeat-shell-v106'");
  });
});
