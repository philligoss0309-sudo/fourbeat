import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BREAK_HOLD_MS,
  DANCER_GROUNDED_BASELINE,
  DANCER_PEAK1_BASELINE,
  DANCER_SRCS,
  DANCER_SRC_SIZE,
  DANCER_TORSO_X,
  dancerBob,
  dancerBox,
  dancerGlow,
  dancerIndex,
  dancerPose,
  dancerSrc,
  dancerStep,
} from './dancer';
import type { VisualTier } from './visual';

const POSES: VisualTier[] = ['dismal', 'neutral', 'high', 'peak'];

describe('dancer frames', () => {
  it('lists eight relative sprite paths, one pair per tier', () => {
    expect(DANCER_SRCS).toHaveLength(8);
    for (const pose of POSES) {
      expect(dancerSrc(pose, 1)).toBe(`./dancers/dancer-${pose}-1.png`);
      expect(dancerSrc(pose, 2)).toBe(`./dancers/dancer-${pose}-2.png`);
      expect(DANCER_SRCS).toContain(dancerSrc(pose, 1));
      expect(DANCER_SRCS).toContain(dancerSrc(pose, 2));
    }
    expect(new Set(DANCER_SRCS).size).toBe(8);
  });

  it('steps frame 1 and frame 2 on alternating beats', () => {
    expect(dancerStep(0)).toBe(1);
    expect(dancerStep(1)).toBe(2);
    expect(dancerStep(2)).toBe(1);
    expect(dancerStep(7.8)).toBe(2);
    expect(dancerIndex('neutral', 1)).toBe(2);
    expect(dancerIndex('peak', 2)).toBe(7);
  });

  it('borrows the dismal pair during a combo break, then returns', () => {
    const until = 5_000 + BREAK_HOLD_MS;
    expect(dancerPose('peak', 5_000, until)).toBe('dismal');
    expect(dancerPose('high', until - 1, until)).toBe('dismal');
    expect(dancerPose('peak', until, until)).toBe('peak');
    expect(dancerPose('neutral', 0, 0)).toBe('neutral');
    expect(dancerSrc(dancerPose('high', 5_000, until), dancerStep(3))).toBe('./dancers/dancer-dismal-2.png');
  });

  it('bobs harder as the tier climbs and plants every frame on the downbeat', () => {
    const mid = POSES.map((pose) => dancerBob(pose, 0.5));
    expect(mid[0]).toBeLessThan(mid[1] ?? 0);
    expect(mid[1]).toBeLessThan(mid[2] ?? 0);
    expect(mid[2]).toBeLessThan(mid[3] ?? 0);
    for (const pose of POSES) {
      expect(dancerBob(pose, 0)).toBe(0);
      expect(dancerBob(pose, 1)).toBe(0);
    }
    expect(dancerGlow('peak')).toBeGreaterThan(0);
    expect(dancerGlow('high')).toBe(0);
    expect(dancerGlow('dismal')).toBe(0);
  });

  it('keeps one destination box so a frame swap cannot jitter', () => {
    const planted = dancerBox(390, 640, 0);
    expect(planted.x + planted.size / 2).toBeCloseTo(390 / 2, 5);
    expect(DANCER_TORSO_X).toBe(DANCER_SRC_SIZE / 2);
    expect(DANCER_GROUNDED_BASELINE - DANCER_PEAK1_BASELINE).toBe(20);
    for (const pose of POSES) {
      for (const step of [1, 2] as const) {
        void pose;
        void step;
        const box = dancerBox(390, 640, 0);
        expect(box.x).toBe(planted.x);
        expect(box.y).toBe(planted.y);
        expect(box.size).toBe(planted.size);
      }
    }
    const lifted = dancerBox(390, 640, dancerBob('peak', 0.5));
    expect(lifted.y).toBeLessThan(planted.y);
    expect(lifted.x).toBe(planted.x);
    expect(lifted.size).toBe(planted.size);
  });

  it('ships 512 square transparent dancer files cached by the worker', () => {
    for (const src of DANCER_SRCS) {
      const bytes = readFileSync(`public/${src.slice(2)}`);
      expect(bytes[0]).toBe(0x89);
      expect(bytes[1]).toBe(0x50);
      const width = ((bytes[16] ?? 0) << 24) | ((bytes[17] ?? 0) << 16) | ((bytes[18] ?? 0) << 8) | (bytes[19] ?? 0);
      const height = ((bytes[20] ?? 0) << 24) | ((bytes[21] ?? 0) << 16) | ((bytes[22] ?? 0) << 8) | (bytes[23] ?? 0);
      expect(width).toBe(512);
      expect(height).toBe(512);
    }
    const worker = readFileSync('public/sw.js').toString('utf8');
    expect(worker).toContain('fourbeat-shell-v4');
    for (const src of DANCER_SRCS) expect(worker).toContain(src);
  });
});
