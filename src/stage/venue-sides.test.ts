import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  FIGURE_ART,
  PROP_ART,
  VENUE_FIGURE_ASSET,
  VENUE_PROP_ASSET,
  layoutGutters,
  venueAlpha,
  venueMotion,
} from './venue-sides';

const open = { calmBackground: false, focusMode: false, reducedMotion: false };
const stage = { left: 308, top: 89, right: 972, bottom: 672 };
const cutin = { left: 976, top: 226, right: 1268, bottom: 446 };
// Word positions are always laid out, even when FEVER is not showing.
const words = [
  { side: 'left', pill: { left: 34, top: 358, right: 274, bottom: 403 } },
  { side: 'right', pill: { left: 1006, top: 129, right: 1246, bottom: 174 } },
];

describe('venue side props and figures (review build)', () => {
  it('ships new prop and figure art for all four characters', () => {
    for (const c of ['neon', 'ginger', 'cherry', 'sage'] as const) {
      for (const asset of [VENUE_PROP_ASSET[c], VENUE_FIGURE_ASSET[c]]) {
        const buf = readFileSync('public/' + asset);
        expect([buf[1], buf[2], buf[3]].map((b) => String.fromCharCode(b ?? 0)).join('')).toBe('PNG');
      }
    }
    expect(PROP_ART).toEqual({ w: 260, h: 280 });
    expect(FIGURE_ART).toEqual({ w: 72, h: 104 });
  });

  it('lays out props and two figures in each desktop gutter, clear of the cabinet and screen edge', () => {
    const g = layoutGutters({ viewport: { w: 1280, h: 800 }, stage, cutin, words });
    expect(g).toHaveLength(2);
    for (const side of g) {
      expect(side.prop).not.toBeNull();
      expect(side.figures).toHaveLength(2);
      expect(side.prop!.x).toBeGreaterThanOrEqual(side.clip.left);
      expect(side.prop!.x + side.prop!.w).toBeLessThanOrEqual(side.clip.right + 0.01);
    }
    expect(g[0]!.clip.right).toBeLessThanOrEqual(stage.left - 16);
    expect(g[1]!.clip.left).toBeGreaterThanOrEqual(stage.right + 16);
    expect(g[0]!.clip.left).toBeGreaterThanOrEqual(12);
    expect(g[1]!.clip.right).toBeLessThanOrEqual(1280 - 12);
    expect(g[1]!.prop!.mirror).toBe(true);
  });

  it('keeps left figures above the left FEVER word and right figures above the right cut-in', () => {
    const g = layoutGutters({ viewport: { w: 1280, h: 800 }, stage, cutin, words });
    const leftContentTop = 358 - 45 * ((363 - 238) / 98);
    for (const f of g[0]!.figures) expect(f.footY).toBeLessThanOrEqual(leftContentTop - 12);
    for (const f of g[1]!.figures) expect(f.footY).toBeLessThanOrEqual(cutin.top - 12);
    // Right gutter is not collapsed by the right FEVER word position.
    expect(g[1]!.prop).not.toBeNull();
  });

  it('reacts to the beat, hits and milestones, and is still under Calm, reduced motion and Focus', () => {
    const base = { groovePhase: 0, tier: 'high' as const, hitElapsedMs: -1, hitStrength: 0, milestoneElapsedMs: -1, crowdJumpPx: 0 };
    const beat = venueMotion({ ...base, prefs: open });
    expect(beat.figureBob).toBeLessThan(0);
    const hit = venueMotion({ ...base, prefs: open, hitElapsedMs: 20, hitStrength: 1 });
    expect(hit.figureBob).toBeLessThan(beat.figureBob);
    const ms = venueMotion({ ...base, prefs: open, groovePhase: 0.9, milestoneElapsedMs: 260 });
    expect(ms.figureBob).toBeLessThan(-6);
    for (const prefs of [
      { ...open, calmBackground: true },
      { ...open, reducedMotion: true },
      { ...open, focusMode: true },
    ]) {
      const m = venueMotion({ ...base, prefs, hitElapsedMs: 20, hitStrength: 1, milestoneElapsedMs: 260, crowdJumpPx: -12 });
      expect(m).toEqual({ propBob: 0, figureBob: 0, figureSway: 0, glow: 0, still: true });
    }
  });

  it('dims with lower tiers and when still, and stays below note brightness', () => {
    expect(venueAlpha('dismal', false, 0)).toBeLessThan(venueAlpha('peak', false, 0));
    expect(venueAlpha('peak', true, 0)).toBeLessThan(venueAlpha('peak', false, 0));
    expect(venueAlpha('peak', false, 1)).toBeLessThanOrEqual(0.85);
  });

  it('hides gutter props on narrow screens and in Focus, and draws stage-edge figures behind the notes', () => {
    const view = readFileSync('src/stage/visual-feedback-view.ts').toString('utf8');
    expect(view).toContain('desktop: mode === \'desktop\'');
    const venue = readFileSync('src/stage/venue-sides.ts').toString('utf8');
    expect(venue).toContain("if (input.prefs.focusMode) return void (this.report = { ...base, hidden: 'focus' });");
    const render = readFileSync('src/stage/render.ts').toString('utf8');
    const crowd = render.indexOf('drawStageEdgeFigures({');
    const lanes = render.indexOf('// Z4–Z7: Highway Glass');
    expect(crowd).toBeGreaterThan(0);
    expect(crowd).toBeLessThan(lanes);
    // Edge figures live in the crowd branch, which Calm and Focus skip.
    expect(render.indexOf('if (!calm) {\n      this.crowdDensityShown')).toBeLessThan(crowd);
  });
});
