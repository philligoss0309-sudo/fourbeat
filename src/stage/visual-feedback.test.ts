import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  FeverMilestoneTracker,
  JOSTLE_CAP_PX,
  beatDipPx,
  cabinetJostle,
  clampJostle,
  cometState,
  cometsAllowed,
  crowdJumpPx,
  feverEnvelope,
  feverLayoutMode,
  hitKickStrength,
  milestoneKickPx,
  FEVER_WORD_ASSET,
} from './visual-feedback';
import { layoutComets } from './fever-comets';
import { TIER_VIBRANCY, VISUALIZER_LAYER_ASSET } from './side-visualizer';

const none = { calmBackground: false, focusMode: false, reducedMotion: false };
const calm = { ...none, calmBackground: true };
const reduced = { ...none, reducedMotion: true };
const focus = { ...none, focusMode: true };

describe('milestone FEVER trigger', () => {
  it('fires once at 50, 100, 150, 200 and nowhere else', () => {
    const t = new FeverMilestoneTracker();
    const hits: number[] = [];
    for (let c = 1; c <= 220; c++) {
      const m = t.onCombo(c);
      if (m) hits.push(m);
    }
    expect(hits).toEqual([50, 100, 150, 200]);
  });

  it('re-arms after a combo break', () => {
    const t = new FeverMilestoneTracker();
    expect(t.onCombo(50)).toBe(50);
    expect(t.onCombo(51)).toBe(0);
    t.onBreak();
    expect(t.onCombo(50)).toBe(50);
  });

  it('uses the Image Studio lettering asset', () => {
    expect(FEVER_WORD_ASSET).toBe('fever/fever-disco-rainbow-gutter.png');
  });

  it('hides FEVER in Focus, keeps it still under Calm and reduced motion', () => {
    expect(feverEnvelope(300, focus).visible).toBe(false);
    expect(feverEnvelope(60, calm).scale).toBe(1);
    expect(feverEnvelope(60, reduced).still).toBe(true);
    expect(feverEnvelope(60, none).scale).toBeLessThan(1);
    expect(feverEnvelope(300, none).visible).toBe(true);
    expect(feverEnvelope(1400, none).visible).toBe(false);
  });

  it('places FEVER on the sides above 960 px and on the pads at or below', () => {
    expect(feverLayoutMode(1280)).toBe('desktop');
    expect(feverLayoutMode(961)).toBe('desktop');
    expect(feverLayoutMode(960)).toBe('mobile');
    expect(feverLayoutMode(390)).toBe('mobile');
  });
});

describe('comets', () => {
  it('fires one burst after the 120 ms scale-in and ends by 420 ms', () => {
    expect(cometState(-1, none, true).active).toBe(false);
    expect(cometState(10, none, true).active).toBe(true);
    expect(cometState(419, none, true).active).toBe(true);
    expect(cometState(420, none, true).active).toBe(false);
  });

  it('no comets under Calm, reduced motion, Focus, or when FEVER is hidden', () => {
    expect(cometState(100, calm, true).active).toBe(false);
    expect(cometState(100, reduced, true).active).toBe(false);
    expect(cometState(100, focus, true).active).toBe(false);
    expect(cometState(100, none, false).active).toBe(false);
    expect(cometsAllowed(none)).toBe(true);
  });

  it('counts 6 per desktop word and 4 on mobile, desktop comets never aim at the cabinet', () => {
    const pill = { left: 40, top: 300, right: 260, bottom: 345 };
    const left = layoutComets({ mode: 'desktop', side: 'left', pill });
    const right = layoutComets({ mode: 'desktop', side: 'right', pill });
    expect(left).toHaveLength(6);
    expect(right).toHaveLength(6);
    for (const c of left) expect(c.dx).toBeLessThanOrEqual(0);
    for (const c of right) expect(c.dx).toBeGreaterThanOrEqual(0);
    const mob = layoutComets({ mode: 'mobile', side: 'mobile', pill });
    expect(mob).toHaveLength(4);
    for (const c of mob) expect(Math.abs(c.dy)).toBeLessThan(0.3);
  });
});

describe('whole-cabinet jostle', () => {
  const base = { prefs: none, playing: true, groovePhase: 0, tier: 'peak' as const, milestoneElapsedMs: -1, hitElapsedMs: -1, hitStrength: 0 };

  it('caps at 3 px even when beat, milestone and hit stack', () => {
    const off = cabinetJostle({ ...base, milestoneElapsedMs: 0, hitElapsedMs: 0, hitStrength: 1 });
    expect(Math.abs(off.y)).toBeLessThanOrEqual(JOSTLE_CAP_PX);
    expect(off.y).toBe(3);
    expect(off.x).toBe(0);
    expect(clampJostle(9)).toBe(3);
    expect(clampJostle(-9)).toBe(-3);
  });

  it('milestone kick starts at 3 px and decays over 220 ms', () => {
    expect(milestoneKickPx(0)).toBe(3);
    expect(milestoneKickPx(110)).toBeGreaterThan(0);
    expect(milestoneKickPx(220)).toBe(0);
  });

  it('beat dip is about 1 px scaled by tier', () => {
    expect(beatDipPx(0, 'high')).toBeCloseTo(1, 5);
    expect(beatDipPx(0, 'dismal')).toBeCloseTo(0.5, 5);
    expect(beatDipPx(0, 'peak')).toBeCloseTo(1.15, 5);
  });

  it('hit kick only for Perfect/Great inside the beat window', () => {
    expect(hitKickStrength('perfect', 0.05)).toBe(1);
    expect(hitKickStrength('great', 0.05)).toBe(0.5);
    expect(hitKickStrength('good', 0.05)).toBe(0);
    expect(hitKickStrength('perfect', 0.4)).toBe(0);
  });

  it('is zero under Calm, reduced motion and Focus', () => {
    for (const prefs of [calm, reduced, focus]) {
      const off = cabinetJostle({ ...base, prefs, milestoneElapsedMs: 0, hitElapsedMs: 0, hitStrength: 1 });
      expect(off).toEqual({ x: 0, y: 0 });
    }
  });

  it('is zero when not playing', () => {
    expect(cabinetJostle({ ...base, playing: false }).y).toBe(0);
  });
});

describe('crowd milestone jump', () => {
  it('rises up to 12 px and returns within 280 ms', () => {
    expect(crowdJumpPx(0, none)).toBeCloseTo(0, 5);
    expect(crowdJumpPx(140, none)).toBeCloseTo(-12, 5);
    expect(crowdJumpPx(280, none)).toBe(0);
  });
  it('no jump under Calm, reduced motion, Focus', () => {
    expect(crowdJumpPx(140, calm)).toBe(0);
    expect(crowdJumpPx(140, reduced)).toBe(0);
    expect(crowdJumpPx(140, focus)).toBe(0);
  });
});

describe('visualizer', () => {
  it('tier vibrancy opacities follow the spec', () => {
    expect(TIER_VIBRANCY).toEqual({ dismal: 0.16, neutral: 0.22, high: 0.28, peak: 0.35 });
  });
  it('uses the GW2 per-character layers', () => {
    for (const c of ['neon', 'ginger', 'cherry', 'sage'] as const) {
      expect(VISUALIZER_LAYER_ASSET[c]).toBe('fever/visualizer-gw2-' + c + '-layer.png');
    }
  });
});

describe('staged pass keeps existing rules', () => {
  it('adds no audio calls and leaves the service worker cache alone', () => {
    for (const f of ['stage/visual-feedback.ts', 'stage/visual-feedback-view.ts', 'stage/fever-comets.ts', 'stage/side-visualizer.ts']) {
      const src = readFileSync('src/' + f).toString('utf8');
      expect(src).not.toMatch(/new Audio|createOscillator|\.play\(|AudioContext\(/);
    }
    const sw = readFileSync('public/sw.js').toString('utf8');
    expect(sw).toContain("fourbeat-shell-v101");
  });
  it('Sage Purrfect judgment text is unchanged', () => {
    const src = readFileSync('src/stage/judge-label.ts').toString('utf8');
    expect(src.toLowerCase()).toContain('purrfect');
  });
});
