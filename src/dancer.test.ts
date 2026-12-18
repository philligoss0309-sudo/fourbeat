import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BREAK_HOLD_MS,
  DANCER_GROUNDED_BASELINE,
  DANCER_SRCS,
  DANCER_SRC_SIZE,
  DANCER_TORSO_X,
  IMPACT_MS,
  PEAK_ARC,
  chordCountForLane,
  dancerFrame,
  dancerGlow,
  dancerIndex,
  dancerPose,
  dancerSrc,
  impactEnvelope,
  motionScaleX,
  motionScaleY,
  sampleMotion,
  writeDancerBox,
  writeImpulse,
  type DancerFrame,
  type DancerImpulse,
  type DancerMotion,
} from './dancer';
import type { JudgementName } from './types';
import type { VisualTier } from './visual';

const POSES: VisualTier[] = ['dismal', 'neutral', 'high', 'peak'];
const FRAMES: DancerFrame[] = [1, 2, 3, 4, 5, 6];

function fresh(): DancerImpulse {
  return { pop: 0, squash: 0, lean: 0, nudge: 0, glow: 0, drop: 0, at: -1e9 };
}

function motion(): DancerMotion {
  return { pop: 0, squash: 0, lean: 0, nudge: 0, glow: 0, drop: 0 };
}

function hit(judgement: JudgementName, lane = 0, chords = 1): DancerImpulse {
  return writeImpulse(fresh(), judgement, lane, chords, 1_000);
}

describe('dancer frames', () => {
  it('lists twenty-four relative sprite paths, six per tier', () => {
    expect(DANCER_SRCS).toHaveLength(24);
    for (const pose of POSES) {
      for (const frame of FRAMES) {
        const src = dancerSrc(pose, frame);
        expect(src).toBe(`./dancers/dancer-${pose}-${frame}.png`);
        expect(DANCER_SRCS).toContain(src);
      }
    }
    expect(new Set(DANCER_SRCS).size).toBe(24);
    expect(dancerIndex('dismal', 1)).toBe(0);
    expect(dancerIndex('neutral', 1)).toBe(6);
    expect(dancerIndex('high', 3)).toBe(14);
    expect(dancerIndex('peak', 6)).toBe(23);
  });

  it('walks frames 1 through 6 and wraps, paced by the groove tier', () => {
    expect(dancerFrame('dismal', 0)).toBe(1);
    expect(dancerFrame('dismal', 0.99)).toBe(1);
    expect(dancerFrame('dismal', 1)).toBe(2);
    expect(dancerFrame('dismal', 2)).toBe(3);
    expect(dancerFrame('dismal', 3)).toBe(4);
    expect(dancerFrame('dismal', 4)).toBe(5);
    expect(dancerFrame('dismal', 5)).toBe(6);
    expect(dancerFrame('dismal', 6)).toBe(1);

    expect(dancerFrame('neutral', 0)).toBe(1);
    expect(dancerFrame('neutral', 0.49)).toBe(1);
    expect(dancerFrame('neutral', 0.5)).toBe(2);
    expect(dancerFrame('neutral', 1)).toBe(3);
    expect(dancerFrame('neutral', 1.5)).toBe(4);
    expect(dancerFrame('neutral', 2)).toBe(5);
    expect(dancerFrame('neutral', 2.5)).toBe(6);
    expect(dancerFrame('neutral', 3)).toBe(1);

    for (const pose of ['high', 'peak'] as const) {
      expect(dancerFrame(pose, 0)).toBe(1);
      expect(dancerFrame(pose, 1 / 3)).toBe(2);
      expect(dancerFrame(pose, 2 / 3)).toBe(3);
      expect(dancerFrame(pose, 1)).toBe(4);
      expect(dancerFrame(pose, 1 + 1 / 3)).toBe(5);
      expect(dancerFrame(pose, 1 + 2 / 3)).toBe(6);
      expect(dancerFrame(pose, 2)).toBe(1);
    }
    expect(dancerFrame('high', 1)).toBe(dancerFrame('peak', 1));
    expect(dancerFrame('dismal', 1)).not.toBe(dancerFrame('neutral', 1));
    expect(dancerFrame('neutral', 1)).not.toBe(dancerFrame('high', 1));
  });

  it('borrows the dismal loop on a combo break, then returns', () => {
    const until = 5_000 + BREAK_HOLD_MS;
    expect(dancerPose('peak', 5_000, until)).toBe('dismal');
    expect(dancerPose('high', until - 1, until)).toBe('dismal');
    expect(dancerPose('peak', until, until)).toBe('peak');
    expect(dancerFrame(dancerPose('peak', 5_000, until), 1)).toBe(2);
    expect(dancerSrc(dancerPose('high', 5_000, until), 3)).toBe('./dancers/dancer-dismal-3.png');
  });

  it('keeps one destination box so a frame swap cannot jitter', () => {
    const planted = writeDancerBox(390, 640, { x: 0, y: 0, size: 0 });
    const again = writeDancerBox(390, 640, { x: 1, y: 1, size: 1 });
    expect(again.x).toBe(planted.x);
    expect(again.y).toBe(planted.y);
    expect(again.size).toBe(planted.size);
    expect(planted.x + planted.size / 2).toBeCloseTo(390 / 2, 5);
    expect(DANCER_TORSO_X).toBe(DANCER_SRC_SIZE / 2);
    expect(PEAK_ARC[0]).toBe(DANCER_GROUNDED_BASELINE);
    expect(PEAK_ARC).toEqual([488, 482, 472, 462, 474, 484]);
    expect(dancerGlow('peak')).toBeGreaterThan(0);
    expect(dancerGlow('high')).toBe(0);
  });

  it('punches harder for cleaner hits, leans with the lane, and springs back to rest', () => {
    const perfect = hit('perfect', 0, 1);
    const great = hit('great', 0, 1);
    const good = hit('good', 0, 1);
    const chord = hit('perfect', 0, 2);
    expect(perfect.pop).toBeGreaterThan(great.pop);
    expect(great.pop).toBeGreaterThan(good.pop);
    expect(good.pop).toBeGreaterThan(0);
    expect(perfect.squash).toBeGreaterThan(great.squash);
    expect(great.squash).toBeGreaterThan(good.squash);
    expect(perfect.glow).toBeGreaterThan(great.glow);
    expect(great.glow).toBeGreaterThan(good.glow);
    expect(chord.pop).toBeGreaterThan(perfect.pop);
    expect(motionScaleY(perfect.pop)).toBeGreaterThan(motionScaleY(great.pop));
    expect(motionScaleY(good.pop)).toBeGreaterThan(1);
    expect(motionScaleX(perfect.squash)).toBeLessThan(motionScaleX(good.squash));
    expect(motionScaleX(good.squash)).toBeLessThan(1);

    const left = hit('perfect', 1, 1);
    const right = hit('great', 2, 1);
    expect(left.lean).toBeLessThan(0);
    expect(left.nudge).toBeLessThan(0);
    expect(hit('perfect', 0, 1).lean).toBeLessThan(0);
    expect(right.lean).toBeGreaterThan(0);
    expect(right.nudge).toBeGreaterThan(0);
    expect(hit('perfect', 3, 1).nudge).toBeGreaterThan(0);

    const pose = motion();
    sampleMotion(perfect, perfect.at, pose);
    const full = pose.pop;
    sampleMotion(perfect, perfect.at + 40, pose);
    expect(pose.pop).toBeLessThan(full);
    expect(pose.pop).toBeGreaterThan(0);
    sampleMotion(perfect, perfect.at + 130, pose);
    expect(pose.pop).toBeLessThan(0);
    sampleMotion(perfect, perfect.at + IMPACT_MS, pose);
    expect(pose.pop).toBe(0);
    expect(pose.squash).toBe(0);
    expect(pose.lean).toBe(0);
    expect(pose.nudge).toBe(0);
    expect(pose.glow).toBe(0);
    expect(impactEnvelope(0)).toBe(1);
    expect(impactEnvelope(IMPACT_MS)).toBe(0);
  });

  it('recoils downward on a miss while the dismal pose is showing', () => {
    const miss = hit('miss', 3, 2);
    expect(miss.pop).toBe(0);
    expect(miss.glow).toBe(0);
    expect(miss.drop).toBeGreaterThan(0);
    expect(miss.nudge).toBeGreaterThan(0);
    const pose = motion();
    sampleMotion(miss, miss.at, pose);
    expect(pose.drop).toBe(miss.drop);
    sampleMotion(miss, miss.at + 50, pose);
    expect(pose.drop).toBeGreaterThan(0);
    expect(pose.drop).toBeLessThan(miss.drop);
    sampleMotion(miss, miss.at + IMPACT_MS, pose);
    expect(pose.drop).toBe(0);
    const until = miss.at + BREAK_HOLD_MS;
    expect(dancerPose('peak', miss.at, until)).toBe('dismal');
    const notes = [
      { time: 1, lane: 0, judged: true, skipped: false },
      { time: 1.01, lane: 2, judged: false, skipped: false },
      { time: 2, lane: 1, judged: true, skipped: false },
    ];
    expect(chordCountForLane(notes, 0)).toBe(2);
    expect(chordCountForLane(notes, 1)).toBe(1);
  });

  it('ships 512 square transparent dancer files cached by the worker', () => {
    for (const src of DANCER_SRCS) {
      const bytes = readFileSync(`public/${src.slice(2)}`);
      expect(bytes[0]).toBe(0x89);
      expect(bytes[1]).toBe(0x50);
      expect(bytes[25]).toBe(6);
      const width = ((bytes[16] ?? 0) << 24) | ((bytes[17] ?? 0) << 16) | ((bytes[18] ?? 0) << 8) | (bytes[19] ?? 0);
      const height = ((bytes[20] ?? 0) << 24) | ((bytes[21] ?? 0) << 16) | ((bytes[22] ?? 0) << 8) | (bytes[23] ?? 0);
      expect(width).toBe(512);
      expect(height).toBe(512);
    }
    const worker = readFileSync('public/sw.js').toString('utf8');
    expect(worker).toContain('fourbeat-shell-v6');
    for (const src of DANCER_SRCS) expect(worker).toContain(src);
    expect(worker).not.toContain('fourbeat-shell-v5');
  });
});
