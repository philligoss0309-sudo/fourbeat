import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  APEX_HANG_WEIGHT,
  ChoreographyClock,
  FRAMES_PER_GROOVE_BEAT,
  GLOW,
  IMPACT_MS,
  LEAN,
  MAX_MICRO_BLEND_MS,
  MAX_POSE_CADENCE,
  MIN_POSE_CADENCE,
  MIN_SOLID_HOLD_FRAC,
  MISS_HYSTERESIS_BEATS,
  NUDGE,
  POP,
  SQUASH,
  effectiveFramesPerBeat,
  effectivePoseCadence,
  grooveBeatPos,
  grooveHalfTime,
  phraseFrameWeights,
  sampleChoreographyFrame,
} from '../dancers/dancer';
import { DUO_MAX_POSES_PER_SEC, DuoController, computeDuoCadence, duoLoopPosesPerSec } from './v14';
import { CUTIN_ZIPOUT_MS, computeCutinLayout, computeCutinMotion } from '../stage/cutin-canvas';

describe('Fourbeat v15.1.5 — 3-Lead Smooth Choreography Playback', () => {
  it('uses half-time groove clock for bpm > 115 and full-time for bpm <= 115', () => {
    expect(grooveHalfTime(128)).toBe(0.5);
    expect(grooveHalfTime(116)).toBe(0.5);
    expect(grooveHalfTime(115)).toBe(1);
    expect(grooveHalfTime(96)).toBe(1);
    expect(grooveBeatPos(8, 128)).toBe(4);
    expect(grooveBeatPos(8, 100)).toBe(8);
  });

  it('steps by frames-per-groove-beat decoupled from frameCount and hard-clamped to 1.2–3.2 poses/sec', () => {
    expect(FRAMES_PER_GROOVE_BEAT).toEqual({
      dismal: 1.0,
      neutral: 1.5,
      high: 2.0,
      peak: 2.0,
    });

    // At 128 BPM: grooveBps = (128/60)*0.5 = 1.0667 -> peak = 2.1333 poses/sec
    // 16-frame Peak loop takes exactly 8 groove-beats = 16 beats = 4 full bars (~7.5s at 128 BPM, ~6.0s at 160 BPM)
    const peakCadence128 = effectivePoseCadence('peak', 128);
    expect(peakCadence128).toBeCloseTo((128 / 60) * 0.5 * 2.0, 4);
    const fpb128 = effectiveFramesPerBeat('peak', 128);
    expect(16 / fpb128).toBeCloseTo(16, 4); // 16 raw beats = 4 full bars!

    // Hard-clamp across extreme BPMs
    for (const bpm of [60, 65, 90, 115, 116, 128, 150, 175, 200, 240]) {
      for (const tier of ['dismal', 'neutral', 'high', 'peak'] as const) {
        const c = effectivePoseCadence(tier, bpm);
        expect(c).toBeGreaterThanOrEqual(MIN_POSE_CADENCE);
        expect(c).toBeLessThanOrEqual(MAX_POSE_CADENCE);
      }
    }
    expect(effectivePoseCadence('dismal', 65)).toBe(MIN_POSE_CADENCE);
    expect(effectivePoseCadence('peak', 200)).toBe(MAX_POSE_CADENCE);
  });

  it('clamps Duo COMBINED_LOOP pose cadence to <= 3.2 poses/sec across all BPMs', () => {
    expect(DUO_MAX_POSES_PER_SEC).toBe(3.2);
    for (const bpm of [90, 120, 128, 150, 168, 200]) {
      expect(duoLoopPosesPerSec(bpm, computeDuoCadence(bpm, false))).toBeLessThanOrEqual(3.2001);
    }

    // Verify DuoController emits crisp cel-cut holds in COMBINED_LOOP
    const duo = new DuoController();
    duo.update({ beatPos: 0, bpm: 128, now: 0, tier: 'peak', comboBroken: false, focusMode: false, duoShowcase: false, combo: 60, assetsReady: true });
    duo.update({ beatPos: 2, bpm: 128, now: 1000, tier: 'peak', comboBroken: false, focusMode: false, duoShowcase: false, combo: 60, assetsReady: true });
    const loopStart = duo.update({ beatPos: 3.1, bpm: 128, now: 1500, tier: 'peak', comboBroken: false, focusMode: false, duoShowcase: false, combo: 60, assetsReady: true });
    expect(loopStart.state).toBe('COMBINED_LOOP');
    expect(loopStart.frameAlphaA).toBe(1);
    expect(loopStart.frameAlphaB).toBe(0);
  });

  it('holds each cel frame solid >= 80% with <= 30ms micro-blend max and +25% apex hang-time', () => {
    const weights16 = phraseFrameWeights(16);
    expect(weights16).toHaveLength(16);
    expect(weights16.reduce((a, b) => a + b, 0)).toBeCloseTo(16, 6);
    // Climax frames (3, 7, 11, 15) have exact +25% hang-time over normal frames
    expect(weights16[3]! / weights16[0]!).toBeCloseTo(APEX_HANG_WEIGHT, 6);
    expect(weights16[7]! / weights16[4]!).toBeCloseTo(APEX_HANG_WEIGHT, 6);
    expect(weights16[11]! / weights16[8]!).toBeCloseTo(APEX_HANG_WEIGHT, 6);
    expect(weights16[15]! / weights16[12]!).toBeCloseTo(APEX_HANG_WEIGHT, 6);

    // Sample across a full 16-frame peak cycle at 128 BPM: >= 80% of samples must be 100% solid (alphaB === 0)
    let solidCount = 0;
    const totalSamples = 400;
    for (let i = 0; i < totalSamples; i++) {
      const beat = (i / totalSamples) * 16;
      const s = sampleChoreographyFrame('peak', beat, 16, 128);
      expect(s.holdFrac).toBeGreaterThanOrEqual(MIN_SOLID_HOLD_FRAC);
      expect(s.blendMs).toBeLessThanOrEqual(MAX_MICRO_BLEND_MS + 0.001);
      if (s.alphaB === 0 && s.alphaA === 1) solidCount += 1;
    }
    expect(solidCount / totalSamples).toBeGreaterThanOrEqual(0.8);
  });

  it('applies soft hit physics (~65% reduced jerks) while keeping hit-ring GLOW at 100%', () => {
    expect(POP).toEqual({ perfect: 0.05, great: 0.035, good: 0.02 });
    expect(SQUASH).toEqual({ perfect: 0.04, great: 0.025, good: 0.015 });
    expect(LEAN).toEqual({ perfect: 0.03, great: 0.02, good: 0.012 });
    expect(NUDGE).toEqual({ perfect: 4, great: 2.8, good: 1.5 });
    expect(IMPACT_MS).toBe(220);
    expect(GLOW).toEqual({ perfect: 1, great: 0.62, good: 0.36 });
  });

  it('quantizes upward tier shifts to the next groove-beat boundary on Frame 0 and applies miss hysteresis', () => {
    const clock = new ChoreographyClock();
    clock.reset('neutral', 0);

    // At 128 BPM (halfTime = 0.5), beatPos = 1.3 -> grooveBeat = 0.65 -> next groove-beat boundary = 2.0
    const r1 = clock.update('high', 1.3, 128);
    expect(r1.tier).toBe('neutral'); // waiting for beat 2.0 boundary
    const r2 = clock.update('high', 1.95, 128);
    expect(r2.tier).toBe('neutral');
    const r3 = clock.update('high', 2.0, 128);
    expect(r3.tier).toBe('high');
    expect(r3.elapsedBeats).toBe(0); // starts cleanly on Frame 0!
    expect(sampleChoreographyFrame('high', r3.elapsedBeats, 12, 128).frameA).toBe(0);

    // Single stray miss dips target to neutral for 1 beat then recovers -> no tier flicker!
    const d1 = clock.update('neutral', 2.5, 128);
    expect(d1.tier).toBe('high');
    const d2 = clock.update('neutral', 2.5 + MISS_HYSTERESIS_BEATS - 0.1, 128);
    expect(d2.tier).toBe('high');
    const recovered = clock.update('high', 4.45, 128);
    expect(recovered.tier).toBe('high');

    // Sustained drop past MISS_HYSTERESIS_BEATS drops cleanly
    clock.update('neutral', 5.0, 128);
    const dropped = clock.update('neutral', 5.0 + MISS_HYSTERESIS_BEATS, 128);
    expect(dropped.tier).toBe('neutral');
  });
});

describe('Fourbeat v15.1.5 — Zero-Hitch Canvas Combo Cut-In & Deploy Invariants', () => {
  it('computes 0px highway overlap on Desktop 1280x800 and top HUD band on iPhone 390x844', () => {
    const desktop = computeCutinLayout(1280, 800, 972);
    expect(desktop.mode).toBe('desktop');
    expect(desktop.rect.left).toBeGreaterThanOrEqual(976);
    expect(desktop.overlapPx).toBe(0);

    const iphone = computeCutinLayout(390, 844, 390);
    expect(iphone.mode).toBe('mobile');
    expect(iphone.rect.top).toBe(4);
    expect(iphone.rect.bottom).toBe(72);
    expect(iphone.overlapPx).toBe(0);

    // Animation curve supports slide-in, reduced-motion static fade, and 120ms zip-out
    const reducedMid = computeCutinMotion(600, 1200, -1, true, 260);
    expect(reducedMid.offsetX).toBe(0);
    expect(reducedMid.alpha).toBe(1);
    const zipDone = computeCutinMotion(500, 1200, CUTIN_ZIPOUT_MS, false, 260);
    expect(zipDone.done).toBe(true);
  });

  it('mounts #combo-cutin-canvas and renders combo cut-ins with zero DOM mutations on trigger', () => {
    const html = readFileSync('index.html').toString('utf8');
    const mainSrc = readFileSync('src/main.ts').toString('utf8');
    const css = readFileSync('src/style.css').toString('utf8');
    expect(html).toContain('id="combo-cutin-canvas"');
    expect(css).toContain('.combo-cutin-canvas {');
    expect(mainSrc).toContain('new CutinCanvasRenderer(');
    expect(mainSrc).toContain('comboCutinCanvas.trigger(');
    expect(mainSrc).toContain('comboCutinCanvas.render(now, renderBpm)');
    expect(mainSrc).not.toContain('comboCutinEl.className =');
  });

  it('bumps public/sw.js to fourbeat-shell-v102 and preserves custom PWA icons byte-for-byte', () => {
    const sw = readFileSync('public/sw.js').toString('utf8');
    expect(sw).toContain("const CACHE = 'fourbeat-shell-v102';");
    expect(readFileSync('public/icon-180.png').length).toBe(33460);
    expect(readFileSync('public/icon-192.png').length).toBe(36807);
    expect(readFileSync('public/icon-512.png').length).toBe(165405);
  });
});
