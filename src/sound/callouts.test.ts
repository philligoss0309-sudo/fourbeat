import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  GO_CLIP_SPEECH_END_SEC,
  introHoldTotalMs,
  introStepMs,
  planIntroCallouts,
  CALLOUT_LEAD_SEC,
  calloutAction,
  calloutDelaySec,
  planResumeCallouts,
  planStartCallouts,
  resumeCountdownLabel,
  resumeCountdownTotalMs,
} from './callouts';

// Built-in synth tracks: bpm, first note time (same for chill/normal/hard).
const TRACKS: [string, number, number][] = [
  ['neon-01', 155.99, 1.891],
  ['neon-02', 163.99, 1.8],
  ['neon-03', 152, 2.515],
  ['ginger-01', 106, 2.798],
  ['ginger-02', 128, 2.022],
  ['ginger-03', 108, 2.747],
  ['cherry-01', 122, 2.425],
  ['cherry-02', 116, 2.552],
  ['cherry-03', 124, 7.154],
  ['sage-01', 166, 1.776],
  ['sage-02', 132, 2.013],
  ['sage-03', 164, 1.8],
];

describe('start-of-run call-out plan', () => {
  it('always plans all four calls 3, 2, 1, GO', () => {
    for (const [, bpm, first] of TRACKS) {
      expect(planStartCallouts(first, bpm).map((c) => c.step)).toEqual(['3', '2', '1', 'GO']);
    }
  });

  it('lands GO on the first note and 3, 2, 1 one beat apart before it', () => {
    for (const [, bpm, first] of TRACKS) {
      const beat = 60 / bpm;
      const plan = planStartCallouts(first, bpm);
      expect(plan[3].onsetAt).toBeCloseTo(first, 6);
      expect(plan[2].onsetAt).toBeCloseTo(first - beat, 6);
      expect(plan[1].onsetAt).toBeCloseTo(first - 2 * beat, 6);
      expect(plan[0].onsetAt).toBeCloseTo(first - 3 * beat, 6);
    }
  });

  it('starts each file early by its lead-in so the spoken onset is on the beat', () => {
    const plan = planStartCallouts(2.5, 120);
    for (const c of plan) expect(c.onsetAt - c.playAt).toBeCloseTo(CALLOUT_LEAD_SEC[c.step], 6);
  });

  it('starts the first call after 0:00 on every built-in track, so none is dropped', () => {
    for (const [id, bpm, first] of TRACKS) {
      const plan = planStartCallouts(first, bpm);
      expect(plan[0].playAt, id).toBeGreaterThan(0.1);
    }
  });

  it('fires every call exactly once when frames are simulated at 60 fps, even with hitchy frames', () => {
    for (const [, bpm, first] of TRACKS) {
      for (const pattern of [[1 / 60], [1 / 60, 1 / 12, 1 / 60, 1 / 20]]) {
        const plan = planStartCallouts(first, bpm);
        const fired = plan.map(() => 0);
        let t = 0;
        let k = 0;
        while (t < first + 1) {
          plan.forEach((c, i) => {
            if (fired[i]) return;
            const a = calloutAction(c.playAt, t);
            if (a === 'fire') fired[i] = 1;
            else if (a === 'skip') fired[i] = -1;
          });
          t += pattern[k % pattern.length];
          k += 1;
        }
        expect(fired).toEqual([1, 1, 1, 1]);
      }
    }
  });

  it('waits before the lookahead window, fires inside it, and skips only when far too late', () => {
    expect(calloutAction(2, 1.0)).toBe('wait');
    expect(calloutAction(2, 1.8)).toBe('fire');
    expect(calloutAction(2, 2.1)).toBe('fire');
    expect(calloutAction(2, 2.5)).toBe('skip');
    expect(calloutAction(2, 1.6, 0.5)).toBe('wait');
    expect(calloutDelaySec(2, 1.6, 0.5)).toBeCloseTo(0.8, 6);
  });
});

describe('resume countdown plan', () => {
  it('spaces 3, 2, 1, GO 800 ms apart so no ~0.76 s call cuts the previous one', () => {
    const plan = planResumeCallouts();
    expect(plan.map((c) => c.step)).toEqual(['3', '2', '1', 'GO']);
    for (let i = 1; i < plan.length; i += 1) {
      expect(plan[i].onsetMs - plan[i - 1].onsetMs).toBeGreaterThanOrEqual(760);
    }
  });

  it('keeps the song frozen until the spoken GO has finished and shows 3, 2, 1, GO in step', () => {
    // GO file starts at 2400 - 30 ms; GO speech ends 734 ms into the file; +60 ms margin.
    expect(resumeCountdownTotalMs()).toBeCloseTo(2370 + 734 + 60, 6);
    expect(resumeCountdownTotalMs()).toBeGreaterThan(2400 + 704);
    expect(resumeCountdownLabel(0)).toBe('3');
    expect(resumeCountdownLabel(799)).toBe('3');
    expect(resumeCountdownLabel(800)).toBe('2');
    expect(resumeCountdownLabel(1600)).toBe('1');
    expect(resumeCountdownLabel(2399)).toBe('1');
    expect(resumeCountdownLabel(2400)).toBe('GO');
  });
});

describe('main.ts wiring', () => {
  const main = readFileSync('src/main.ts').toString('utf8');
  it('does not play an off-beat GO on the Play button', () => {
    expect(main).not.toContain("barks.play(countdownVocal('GO'))");
  });
  it('does not drive call-out audio from the on-screen countdown text', () => {
    expect(main).not.toContain('lastCountdownSpoken');
    expect(main).toContain('updateStartCallouts(chartTime)');
  });
  it('uses the scheduled call-out player that never cuts the previous call', () => {
    const barks = readFileSync('src/sound/barks.ts').toString('utf8');
    const start = barks.indexOf('scheduleCallout(name: BarkName');
    const end = barks.indexOf('cancelCallouts(): void');
    expect(start).toBeGreaterThan(0);
    expect(barks.slice(start, end)).not.toContain('this.stop()');
  });
});

describe('lead-in countdown note hold (staged)', () => {
  it('plays 3, 2, 1, GO one song beat apart before the song starts', () => {
    for (const bpm of [106, 124, 152, 166]) {
      const plan = planIntroCallouts(bpm);
      expect(plan.map((c) => c.step)).toEqual(['3', '2', '1', 'GO']);
      const beatMs = (60 / bpm) * 1000;
      for (let i = 1; i < plan.length; i += 1) {
        expect(plan[i].onsetMs - plan[i - 1].onsetMs).toBeCloseTo(beatMs, 6);
      }
    }
  });

  it('starts the song only after the spoken GO has finished', () => {
    for (const bpm of [106, 124, 152, 166]) {
      const go = planIntroCallouts(bpm)[3];
      const goSpeechEnd = go.playMs + GO_CLIP_SPEECH_END_SEC * 1000;
      expect(introHoldTotalMs(bpm)).toBeGreaterThan(goSpeechEnd);
      // GO onset is 3 steps in; the song starts after the onset plus the spoken GO.
      expect(introHoldTotalMs(bpm)).toBeGreaterThan(3 * introStepMs(bpm) + 650);
    }
  });

  it('stretches the lead-in spacing when Practice Rate slows the song', () => {
    expect(introStepMs(120, 0.5)).toBeCloseTo(1000, 6);
    expect(introStepMs(120, 1)).toBeCloseTo(500, 6);
  });

  it('holds the song and hides notes during the lead-in, and resumes SoundCloud after its resume countdown', () => {
    const main = readFileSync('src/main.ts').toString('utf8');
    expect(main).toContain('hideNotes: introHoldActive');
    expect(main).toContain('if (introHoldActive) return offsetMs / 1000;');
    expect(main).toContain("else if (mode === 'soundcloud') sc.play();");
    const render = readFileSync('src/stage/render.ts').toString('utf8');
    expect(render).toContain('const drawnNotes = frame.hideNotes ? [] : frame.notes;');
  });
});
