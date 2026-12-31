import { describe, expect, it } from 'vitest';
import {
  GLOVE_JAB_INSET_PX,
  computeCutinMotion,
  computeCutinPortraitMotion,
} from './cutin-canvas';
import { CHARACTER_CHEER_ENTRANCE, ComboCheerTracker } from '../versions/v13_1';

const D = 1200;
const at = (p: number) => p * D;

describe('Cadence glove-jab cheer entrance', () => {
  it('is assigned to Cadence only; the other four keep their entrances', () => {
    expect(CHARACTER_CHEER_ENTRANCE).toEqual({
      neon: 'prism-snap',
      ginger: 'kinetic-pop',
      cherry: 'flashbulb-sweep',
      sage: 'cat-glide',
      cadence: 'glove-jab',
      drifa: 'frost-stomp',
    });
    const cheer = new ComboCheerTracker().onCombo(50, 'cadence', { focusMode: false, calmBackground: false });
    expect(cheer?.entrance).toBe('glove-jab');
    expect(cheer?.silent).toBe(true);
  });

  it('stops short, jabs twice with ~4% scale peaks, settles, holds, and leaves on the usual slide-out', () => {
    const m = (p: number) => computeCutinPortraitMotion('glove-jab', at(p), D, -1, false, 292);
    expect(GLOVE_JAB_INSET_PX).toBe(12);
    // Slide-in lands short (to the right of rest) and stays there until the first jab.
    for (const p of [0, 0.05, 0.18]) expect(m(p)).toEqual({ offsetX: 12, scale: 1 });
    // Mid-slide the usual curve overshoots; the portrait is held at the short stop (absolute offset 12).
    expect(computeCutinMotion(at(0.1), D, -1, false, 292).offsetX + m(0.1).offsetX).toBeCloseTo(12, 5);
    // Overshoot of the usual easeOutBack slide-in is clamped: portrait stays at or right of the short stop.
    for (let q = 0; q < 0.18; q += 0.002) {
      const group = computeCutinMotion(at(q), D, -1, false, 292).offsetX;
      expect(group + m(q).offsetX).toBeGreaterThanOrEqual(12 - 1e-9);
    }
    expect(computeCutinMotion(at(0.109), D, -1, false, 292).offsetX).toBeLessThan(0);
    // Two jabs: forward to the rest position with a scale peak near 1.04.
    const jab1 = m(0.215);
    const jab2 = m(0.315);
    expect(jab1.offsetX).toBeCloseTo(0, 5);
    expect(jab2.offsetX).toBeCloseTo(0, 5);
    expect(jab1.scale).toBeCloseTo(1.04, 5);
    expect(jab2.scale).toBeCloseTo(1.04, 5);
    // Count local scale peaks across the timeline.
    const samples: number[] = [];
    for (let p = 0; p <= 0.85; p += 0.002) samples.push(m(p).scale);
    let peaks = 0;
    for (let i = 1; i < samples.length - 1; i++) {
      if (samples[i]! > 1.03 && samples[i]! >= samples[i - 1]! && samples[i]! > samples[i + 1]!) peaks++;
    }
    expect(peaks).toBe(2);
    // Between jabs it returns to the short stop at scale 1.
    expect(m(0.265)).toEqual({ offsetX: 12, scale: 1 });
    // Settles to the usual rest by 0.42 and holds.
    expect(m(0.42)).toEqual({ offsetX: 0, scale: 1 });
    for (const p of [0.5, 0.7, 0.84]) expect(m(p)).toEqual({ offsetX: 0, scale: 1 });
    // Never moves left of rest, and never scales above ~1.04.
    for (let p = 0; p <= 1; p += 0.002) {
      const s = m(p);
      expect(s.offsetX).toBeGreaterThanOrEqual(0);
      // Relative offset may exceed the inset only to cancel the slide-in overshoot.
      if (p >= 0.18) expect(s.offsetX).toBeLessThanOrEqual(12);
      const group = computeCutinMotion(at(p), D, -1, false, 292).offsetX;
      if (p < 0.85) expect(group + s.offsetX).toBeGreaterThanOrEqual(-1e-9);
      expect(s.scale).toBeLessThanOrEqual(1.0400001);
      expect(s.scale).toBeGreaterThanOrEqual(1);
    }
    // Exit and zip-out: portrait rides the usual slide-out untouched.
    for (const p of [0.85, 0.9, 0.99]) expect(m(p)).toEqual({ offsetX: 0, scale: 1 });
    expect(computeCutinPortraitMotion('glove-jab', 300, D, 40, false, 292)).toEqual({ offsetX: 0, scale: 1 });
  });

  it('reduced motion matches the existing fade with no slide, jabs or scale', () => {
    for (let p = 0; p <= 1; p += 0.01) {
      expect(computeCutinPortraitMotion('glove-jab', at(p), D, -1, true, 292)).toEqual({ offsetX: 0, scale: 1 });
    }
    const rm = computeCutinMotion(600, D, -1, true, 260);
    expect(rm.offsetX).toBe(0);
    expect(rm.alpha).toBe(1);
  });

  it('leaves the existing motion for every other entrance unchanged', () => {
    for (const e of ['prism-snap', 'kinetic-pop', 'flashbulb-sweep', 'cat-glide', 'slide', undefined]) {
      for (const reduced of [false, true]) {
        for (let p = 0; p <= 1.05; p += 0.01) {
          expect(computeCutinPortraitMotion(e, at(p), D, -1, reduced, 292)).toEqual({ offsetX: 0, scale: 1 });
        }
      }
    }
    // Base curve reference values (unchanged slide-in / hold / slide-out).
    expect(computeCutinMotion(0, D, -1, false, 292)).toEqual({ offsetX: expect.closeTo(292 * 1.1, 6), alpha: 0, done: false });
    expect(computeCutinMotion(at(0.18), D, -1, false, 292).offsetX).toBeCloseTo(0, 5);
    expect(computeCutinMotion(at(0.5), D, -1, false, 292)).toEqual({ offsetX: 0, alpha: 1, done: false });
    expect(computeCutinMotion(D, D, -1, false, 292)).toEqual({ offsetX: 292 * 1.2, alpha: 0, done: true });
  });
});
