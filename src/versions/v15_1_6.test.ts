import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CutinCanvasRenderer, computeCutinMotion } from '../stage/cutin-canvas';
import { ComboCheerTracker } from './v13_1';
import { DUO_MIN_POSES_PER_SEC, DUO_MAX_POSES_PER_SEC, computeDuoCadence, duoLoopPosesPerSec } from './v14';
import type { ComboCheerEvent } from './v13_1';

/** Minimal recording 2D context stub (node test env has no canvas). */
function stubCanvas() {
  const calls: string[] = [];
  const ctx: Record<string, unknown> = {};
  const noop = (name: string) => (..._a: unknown[]) => {
    calls.push(name);
  };
  for (const m of ['save', 'restore', 'clearRect', 'beginPath', 'rect', 'clip', 'translate', 'moveTo', 'lineTo', 'closePath', 'fill', 'stroke', 'fillRect', 'drawImage', 'fillText', 'setTransform']) {
    ctx[m] = noop(m);
  }
  ctx.createLinearGradient = () => ({ addColorStop: () => {} });
  const canvas = { getContext: () => ctx, width: 1280, height: 800 } as unknown as HTMLCanvasElement;
  return { canvas, calls };
}

function cheer(milestone: number): ComboCheerEvent {
  return {
    character: 'sage',
    milestone,
    line: 'PURE FLOW~',
    portraitSrc: './x.png',
    entrance: 'slide',
    accentColor: '#fff',
    secondaryColor: '#fff',
    durationMs: 1200,
    reducedMotion: false,
    silent: true,
  } as unknown as ComboCheerEvent;
}

const opts = (now: number) => ({
  primary: '#b07cff',
  accent: '#ff3d8a',
  stripImg: null,
  fallbackImg: null,
  dancerOpacity: 100,
  focusMode: false,
  calmBackground: false,
  reducedMotion: false,
  compactUpscroll: false,
  now,
});

describe('Fourbeat v15.1.6 — live gameplay combo cut-in trigger regression', () => {
  it('ComboCheerTracker fires exactly at live milestones 50/100/150/200 and re-arms after a break', () => {
    const t = new ComboCheerTracker();
    const o = { focusMode: false, calmBackground: false };
    const fired: number[] = [];
    for (let c = 1; c <= 205; c++) {
      const e = t.onCombo(c, 'sage', o);
      if (e) fired.push(e.milestone);
    }
    expect(fired).toEqual([50, 100, 150, 200]);
    t.onBreak();
    expect(t.onCombo(50, 'sage', o)?.milestone).toBe(50);
  });

  it('slide-in starts at alpha 0 on the trigger frame but is NOT done', () => {
    const first = computeCutinMotion(0, 1200, -1, false, 292);
    expect(first.alpha).toBe(0);
    expect(first.done).toBe(false);
    const rm = computeCutinMotion(0, 1200, -1, true, 292);
    expect(rm.done).toBe(false);
  });

  it('gameplay trigger (render clock ~= trigger clock) stays active across the slide-in and draws', () => {
    const { canvas, calls } = stubCanvas();
    const r = new CutinCanvasRenderer(canvas);
    // Live gameplay path: trigger stamps performance.now(), next rAF renders with a timestamp
    // at or slightly before that stamp -> elapsed 0 -> alpha 0 on the first rendered frame.
    r.trigger(cheer(50), opts(10_000));
    r.render(9_998, 164);
    expect(r.isActive).toBe(true);
    r.render(10_016, 164);
    expect(r.isActive).toBe(true);
    r.render(10_300, 164);
    expect(r.isActive).toBe(true);
    expect(r.getTelemetry().milestone).toBe(50);
    expect(calls.filter((c) => c === 'fillText').length).toBeGreaterThan(0);
    // Ends cleanly after its duration
    r.render(11_250, 164);
    expect(r.isActive).toBe(false);
  });

  it('milestones 100/150/200 also survive reduced-motion first frames and zip out cleanly', () => {
    for (const m of [100, 150, 200]) {
      const { canvas } = stubCanvas();
      const r = new CutinCanvasRenderer(canvas);
      r.trigger(cheer(m), { ...opts(5_000), reducedMotion: true });
      r.render(5_000, 128);
      expect(r.isActive).toBe(true);
      r.render(5_400, 128);
      expect(r.isActive).toBe(true);
      r.zipOut(5_500);
      r.render(5_500 + 130, 128);
      expect(r.isActive).toBe(false);
    }
  });

  it('render() ends the cut-in only on motion.done (never on alpha ~ 0)', () => {
    const src = readFileSync('src/stage/cutin-canvas.ts').toString('utf8');
    expect(src).toContain('if (motion.done) {');
    expect(src).not.toContain('motion.done || motion.alpha <= 0.002');
    const main = readFileSync('src/main.ts').toString('utf8');
    expect(main).toContain('if (cheer) showSilentComboCheer(cheer);');
    expect(main).toContain('comboCutinCanvas.trigger(cheer, {');
  });
});

describe('Fourbeat v15.1.6 — Duo COMBINED_LOOP 1.2-3.2 poses/sec clamp & deploy', () => {
  it('clamps Duo COMBINED_LOOP to 1.2-3.2 poses/sec across BPMs', () => {
    expect(DUO_MIN_POSES_PER_SEC).toBe(1.2);
    expect(DUO_MAX_POSES_PER_SEC).toBe(3.2);
    for (const bpm of [60, 65, 80, 90, 120, 128, 150, 168, 200, 240]) {
      const p = duoLoopPosesPerSec(bpm, computeDuoCadence(bpm, false));
      expect(p).toBeGreaterThanOrEqual(1.2 - 1e-9);
      expect(p).toBeLessThanOrEqual(3.2 + 1e-9);
    }
    // Slow song: old cadence (4 poses/beat... 8 poses / 2 beats) at 60 BPM = 4.0/s? -> capped at 3.2
    // Very slow: 8 poses per 2 beats at 15 BPM = 1.0/s -> lifted to 1.2
    expect(duoLoopPosesPerSec(15, computeDuoCadence(15, false))).toBeCloseTo(1.2, 6);
  });

  it('bumps sw.js to fourbeat-shell-v104 and keeps custom PWA icons byte-for-byte', () => {
    expect(readFileSync('public/sw.js').toString('utf8')).toContain("const CACHE = 'fourbeat-shell-v104';");
    expect(readFileSync('public/icon-180.png').length).toBe(33460);
    expect(readFileSync('public/icon-192.png').length).toBe(36807);
    expect(readFileSync('public/icon-512.png').length).toBe(165405);
  });
});
