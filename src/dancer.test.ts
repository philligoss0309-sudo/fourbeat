import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BREAK_HOLD_MS,
  DANCER_GROUNDED_BASELINE,
  DANCER_SRCS,
  DANCER_SRC_SIZE,
  DANCER_TORSO_X,
  IMPACT_MS,
  JUMP_MS,
  SHEET_CELL,
  SHEET_FRAMES,
  breathBob,
  cheerEnvelope,
  cheerFor,
  chordCountForLane,
  dancerPhase,
  dancerPose,
  dancerPresence,
  hitPulse,
  hitZoneAccent,
  hitZoneStops,
  jumpLift,
  jumpSquash,
  nextPerfectStreak,
  sheetSrc,
  streakGlow,
  WINK_MS,
  impactEnvelope,
  motionScaleX,
  motionScaleY,
  sampleMotion,
  writeDancerBox,
  writeImpulse,
  writeSheetSample,
  type DancerImpulse,
  type DancerMotion,
  type SheetSample,
} from './dancer';
import type { JudgementName } from './types';
import type { VisualTier } from './visual';

const POSES: VisualTier[] = ['dismal', 'neutral', 'high', 'peak'];

function blankSample(): SheetSample {
  return { frameA: 0, frameB: 0, alphaA: 0, alphaB: 0, sxA: 0, syA: 0, sxB: 0, syB: 0 };
}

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
  it('lists four relative sprite sheets', () => {
    expect(DANCER_SRCS).toHaveLength(4);
    for (const pose of POSES) {
      expect(sheetSrc(pose)).toBe(`./dancers/dancer-${pose}-sheet.webp?v=1`);
      expect(DANCER_SRCS).toContain(sheetSrc(pose));
    }
    expect(new Set(DANCER_SRCS).size).toBe(4);
  });

  it('cross-fades a 12-frame loop, paced faster as the groove climbs', () => {
    expect(dancerPhase('dismal', 0)).toBe(0);
    expect(dancerPhase('dismal', 0.5)).toBeCloseTo(1);
    expect(dancerPhase('dismal', 6)).toBe(0);
    expect(dancerPhase('neutral', 0.25)).toBeCloseTo(1);
    expect(dancerPhase('neutral', 3)).toBe(0);
    expect(dancerPhase('high', 0.5)).toBeCloseTo(3);
    expect(dancerPhase('peak', 2)).toBe(0);
    expect(dancerPhase('high', 1)).toBe(dancerPhase('peak', 1));
    expect(dancerPhase('dismal', 1)).toBeLessThan(dancerPhase('neutral', 1));
    expect(dancerPhase('neutral', 1)).toBeLessThan(dancerPhase('high', 1));

    const sample = blankSample();
    writeSheetSample(0, sample);
    expect(sample.frameA).toBe(0);
    expect(sample.frameB).toBe(1);
    expect(sample.alphaB).toBe(0);
    expect(sample.alphaA).toBe(1);
    expect(sample.sxA).toBe(0);
    expect(sample.syA).toBe(0);

    writeSheetSample(0.25, sample);
    expect(sample.frameA).toBe(0);
    expect(sample.frameB).toBe(1);
    expect(sample.alphaB).toBeCloseTo(0.15625);
    expect(sample.alphaB).toBeLessThan(0.25);
    expect(sample.alphaA + sample.alphaB).toBeCloseTo(1);

    writeSheetSample(0.5, sample);
    expect(sample.alphaB).toBeCloseTo(0.5);

    writeSheetSample(5.5, sample);
    expect(sample.frameA).toBe(5);
    expect(sample.frameB).toBe(6);
    expect(sample.sxA).toBe(5 * SHEET_CELL);
    expect(sample.syA).toBe(0);
    expect(sample.sxB).toBe(0);
    expect(sample.syB).toBe(SHEET_CELL);

    writeSheetSample(11.9, sample);
    expect(sample.frameA).toBe(11);
    expect(sample.frameB).toBe(0);
    expect(sample.sxA).toBe(5 * SHEET_CELL);
    expect(sample.syA).toBe(SHEET_CELL);
    expect(sample.sxB).toBe(0);
    expect(sample.syB).toBe(0);
    expect(SHEET_FRAMES).toBe(12);
  });

  it('borrows the dismal loop on a combo break, then returns', () => {
    const until = 5_000 + BREAK_HOLD_MS;
    expect(dancerPose('peak', 5_000, until)).toBe('dismal');
    expect(dancerPose('high', until - 1, until)).toBe('dismal');
    expect(dancerPose('peak', until, until)).toBe('peak');
    expect(dancerPhase(dancerPose('peak', 5_000, until), 1)).toBeCloseTo(2);
    expect(sheetSrc(dancerPose('high', 5_000, until))).toBe('./dancers/dancer-dismal-sheet.webp?v=1');
  });

  it('keeps one destination box so a frame swap cannot jitter', () => {
    const planted = writeDancerBox(390, 640, { x: 0, y: 0, size: 0 });
    const again = writeDancerBox(390, 640, { x: 1, y: 1, size: 1 });
    expect(again.x).toBe(planted.x);
    expect(again.y).toBe(planted.y);
    expect(again.size).toBe(planted.size);
    expect(planted.x + planted.size / 2).toBeCloseTo(390 / 2, 5);
    expect(DANCER_TORSO_X).toBe(DANCER_SRC_SIZE / 2);
    expect(DANCER_GROUNDED_BASELINE).toBe(488);
    expect(dancerPresence('dismal')).toBe(0.7);
    expect(dancerPresence('neutral')).toBeGreaterThan(dancerPresence('dismal'));
    expect(dancerPresence('high')).toBeGreaterThan(dancerPresence('neutral'));
    expect(dancerPresence('peak')).toBe(0.84);
    expect(breathBob('peak', 0.25)).toBeGreaterThan(breathBob('dismal', 0.25));
    expect(breathBob('neutral', 0)).toBe(0);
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

  it('counts perfect streaks and picks the wink or the jump', () => {
    let streak = 0;
    for (let i = 0; i < 9; i++) streak = nextPerfectStreak(streak, 'perfect', false);
    expect(streak).toBe(9);
    expect(cheerFor(streak)).toBe('none');
    streak = nextPerfectStreak(streak, 'perfect', false);
    expect(streak).toBe(10);
    expect(cheerFor(streak)).toBe('wink');
    expect(cheerFor(20)).toBe('wink');
    expect(cheerFor(90)).toBe('wink');
    expect(cheerFor(100)).toBe('jump');
    expect(cheerFor(110)).toBe('wink');
    expect(cheerFor(200)).toBe('jump');
    expect(nextPerfectStreak(10, 'great', false)).toBe(0);
    expect(nextPerfectStreak(10, 'good', false)).toBe(0);
    expect(nextPerfectStreak(10, 'miss', false)).toBe(0);
    expect(nextPerfectStreak(50, 'perfect', true)).toBe(0);
    expect(cheerEnvelope(350, 'wink')).toBeGreaterThan(0.9);
    expect(cheerEnvelope(0, 'wink')).toBe(0);
    expect(cheerEnvelope(WINK_MS, 'wink')).toBe(0);
    expect(jumpLift(JUMP_MS / 2)).toBeGreaterThan(jumpLift(80));
    expect(jumpLift(0)).toBe(0);
    expect(jumpLift(JUMP_MS)).toBe(0);
    expect(jumpSquash(JUMP_MS * 0.86)).toBeGreaterThan(0);
    expect(jumpSquash(JUMP_MS * 0.2)).toBe(0);
  });

  it('shifts the hit zone from slate to a peak prism', () => {
    expect(hitZoneStops('dismal')).toEqual(['#243049', '#8ea0c4', '#243049']);
    expect(hitZoneStops('neutral')).toEqual(['#2ee9ff', '#b07cff', '#2ee9ff']);
    expect(hitZoneStops('high')).toEqual(['#ff3d8a', '#2ee9ff', '#ff3d8a']);
    expect(hitZoneStops('peak')).toEqual(['#ffe56a', '#ff4fd8', '#2ee9ff']);
    expect(hitZoneAccent('neutral')).toBe('#b07cff');
    expect(hitZoneAccent('peak')).toBe('#ff4fd8');
    expect(hitPulse('perfect')).toBeGreaterThan(hitPulse('great'));
    expect(hitPulse('great')).toBeGreaterThan(hitPulse('good'));
    expect(hitPulse('miss')).toBeGreaterThan(hitPulse('good'));
    expect(streakGlow(0)).toBe(0);
    expect(streakGlow(50)).toBeCloseTo(0.5);
    expect(streakGlow(100)).toBe(1);
    expect(streakGlow(180)).toBe(1);
  });

  it('ships 3072 by 1024 dancer sheets cached by the worker', () => {
    const ascii = (bytes: { [index: number]: number }, start: number, end: number): string => {
      let out = '';
      for (let i = start; i < end; i++) out += String.fromCharCode(bytes[i] ?? 0);
      return out;
    };
    for (const src of DANCER_SRCS) {
      const bytes = readFileSync(`public/${src.slice(2).split('?')[0]}`);
      expect(ascii(bytes, 0, 4)).toBe('RIFF');
      expect(ascii(bytes, 8, 12)).toBe('WEBP');
      expect(ascii(bytes, 12, 16)).toBe('VP8X');
      expect((bytes[20] ?? 0) & 0x10).toBe(0x10);
      const width = 1 + ((bytes[24] ?? 0) | ((bytes[25] ?? 0) << 8) | ((bytes[26] ?? 0) << 16));
      const height = 1 + ((bytes[27] ?? 0) | ((bytes[28] ?? 0) << 8) | ((bytes[29] ?? 0) << 16));
      expect(width).toBe(3072);
      expect(height).toBe(1024);
    }
    const worker = readFileSync('public/sw.js').toString('utf8');
    expect(worker).toContain('fourbeat-shell-v14');
    for (const src of DANCER_SRCS) expect(worker).toContain(src);
    expect(worker).not.toContain('fourbeat-shell-v12');
    expect(worker).not.toContain('dancer-dismal-1.png');
  });
});
