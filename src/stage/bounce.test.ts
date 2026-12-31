import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BOUNCE_HOP_PX,
  BOUNCE_SQUASH,
  COMBINED_SQUASH_CAP,
  MAX_POSE_CADENCE,
  MIN_POSE_CADENCE,
  bounceActive,
  breathBob,
  cappedBounceSquash,
  effectivePoseCadence,
  emptyBounce,
  grooveBeatPos,
  sampleBounce,
} from '../dancers/dancer';
import type { VisualTier } from '../rules/visual';

const TIERS: VisualTier[] = ['dismal', 'neutral', 'high', 'peak'];
const NORMAL = { calm: false, reducedMotion: false };

function sample(tier: VisualTier, g: number, active = true) {
  return sampleBounce(tier, g, active, emptyBounce());
}

function peakLift(tier: VisualTier): number {
  let m = 0;
  for (let i = 0; i <= 1000; i++) m = Math.max(m, sample(tier, i / 1000).lift);
  return m;
}

describe('Staged low-tier bounce (UI & VFX spec)', () => {
  it('uses the spec hop heights and landing squash per tier', () => {
    expect(BOUNCE_HOP_PX).toEqual({ dismal: 7, neutral: 9, high: 5.5, peak: 0 });
    expect(BOUNCE_SQUASH).toEqual({ dismal: 0.035, neutral: 0.045, high: 0.02, peak: 0 });
  });

  it('hops strongest at dismal/neutral, a little at high, none added at peak', () => {
    expect(peakLift('neutral')).toBeCloseTo(9, 6);
    expect(peakLift('dismal')).toBeCloseTo(7, 6);
    expect(peakLift('high')).toBeCloseTo(5.5, 6);
    expect(peakLift('neutral')).toBeGreaterThan(peakLift('dismal'));
    expect(peakLift('dismal')).toBeGreaterThan(peakLift('high'));
    // Bigger than today's centered sine at each bounced tier.
    expect(peakLift('dismal')).toBeGreaterThan(1.5 * 2);
    expect(peakLift('neutral')).toBeGreaterThan(2.8 * 2);
    expect(peakLift('high')).toBeGreaterThan(3.8);
  });

  it('lands on the groove beat, tops halfway, never sinks below the baseline', () => {
    for (const tier of ['dismal', 'neutral', 'high'] as VisualTier[]) {
      for (const beat of [0, 1, 5, 12]) {
        expect(sample(tier, beat).lift).toBeCloseTo(0, 9);
        expect(sample(tier, beat + 0.5).lift).toBeCloseTo(BOUNCE_HOP_PX[tier], 6);
      }
      for (let i = 0; i <= 400; i++) expect(sample(tier, i / 100).lift).toBeGreaterThanOrEqual(0);
    }
  });

  it('keeps peak exactly as v15.1.7 breathBob, active or not', () => {
    expect(bounceActive('peak', NORMAL)).toBe(false);
    for (let i = 0; i <= 300; i++) {
      const g = i / 37;
      expect(sample('peak', g, true).lift).toBe(breathBob('peak', g));
      expect(sample('peak', g, true).squash).toBe(0);
    }
    expect(breathBob('peak', 0.25)).toBeCloseTo(4.6, 9);
  });

  it('landing squash starts at the groove beat and recovers by 22% of it', () => {
    for (const tier of ['dismal', 'neutral', 'high'] as VisualTier[]) {
      expect(sample(tier, 3).squash).toBeCloseTo(BOUNCE_SQUASH[tier], 9);
      expect(sample(tier, 3.11).squash).toBeGreaterThan(0);
      expect(sample(tier, 3.11).squash).toBeLessThan(BOUNCE_SQUASH[tier]);
      expect(sample(tier, 3.22).squash).toBe(0);
      expect(sample(tier, 3.5).squash).toBe(0);
      expect(sample(tier, 3.95).squash).toBe(0);
    }
  });

  it('Calm Background / Focus and reduced motion keep today\'s breath', () => {
    for (const tier of TIERS) {
      expect(bounceActive(tier, { calm: true, reducedMotion: false })).toBe(false);
      expect(bounceActive(tier, { calm: false, reducedMotion: true })).toBe(false);
      for (let i = 0; i <= 100; i++) {
        const g = i / 23;
        const s = sample(tier, g, false);
        expect(s.lift).toBe(breathBob(tier, g));
        expect(s.squash).toBe(0);
      }
    }
    expect(bounceActive('dismal', NORMAL)).toBe(true);
    expect(bounceActive('neutral', NORMAL)).toBe(true);
    expect(bounceActive('high', NORMAL)).toBe(true);
  });

  it('adds q to hit squash under the existing 0.08 combined cap', () => {
    expect(COMBINED_SQUASH_CAP).toBe(0.08);
    expect(cappedBounceSquash(0, 0.045)).toBeCloseTo(0.045, 9);
    expect(cappedBounceSquash(0.04, 0.045)).toBeCloseTo(0.04, 9);
    expect(cappedBounceSquash(0.08, 0.045)).toBe(0);
    expect(cappedBounceSquash(-0.02, 0.045)).toBeCloseTo(0.045, 9);
    expect(cappedBounceSquash(0.04, 0)).toBe(0);
  });

  it('rides the groove clock, so songs above 115 BPM hop once per groove beat', () => {
    expect(grooveBeatPos(2, 160)).toBe(1);
    expect(sample('neutral', grooveBeatPos(2, 160)).lift).toBeCloseTo(0, 9);
    expect(sample('neutral', grooveBeatPos(1, 160)).lift).toBeCloseTo(9, 6);
    expect(sample('neutral', grooveBeatPos(0.5, 100)).lift).toBeCloseTo(9, 6);
  });

  it('does not change pose cadence: still clamped to 1.2-3.2 poses/sec', () => {
    for (const tier of TIERS) {
      for (const bpm of [60, 90, 100, 115, 116, 128, 152, 164, 180, 220]) {
        const c = effectivePoseCadence(tier, bpm);
        expect(c).toBeGreaterThanOrEqual(MIN_POSE_CADENCE);
        expect(c).toBeLessThanOrEqual(MAX_POSE_CADENCE);
      }
    }
  });

  it('render wires bounce without touching sway, pulse, or pose frames', () => {
    const src = readFileSync('src/stage/render.ts').toString('utf8');
    expect(src).toContain('sampleBounce(pose, gBeat, bounceOn, this.tierBounce)');
    expect(src).toContain('const sway = breathSway(pose, gBeat);');
    expect(src).toContain('const pulse = breathPulse(pose, gBeat);');
    expect(src).toContain('ctx.scale(scaleX * bScale * (1 + bounceQ), scaleY * bScale * (1 - bounceQ));');
    expect(src).toContain('bounce.squash * massScale');
  });
});
