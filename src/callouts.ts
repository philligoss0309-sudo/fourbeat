/**
 * Vocal call-out timing (staged fix, review only).
 *
 * Pure scheduling helpers for the "3, 2, 1, GO!" countdown call-outs.
 * The spoken clips are unchanged; only WHEN and HOW they are triggered changes.
 *
 * Start of a run: GO's spoken onset lands on the first note's beat, and
 * "3", "2", "1" land one beat apart before it on the song's beat grid.
 * Resume from pause: the song is frozen, so the four calls run on a fixed
 * wall-clock step long enough that no call cuts the previous one off.
 */

export type CountdownStep = '3' | '2' | '1' | 'GO';

export const COUNTDOWN_STEPS: readonly CountdownStep[] = ['3', '2', '1', 'GO'];

/**
 * Seconds from the start of each clip file to the spoken onset
 * (measured from public/audio/vocals/countdown-*.mp3, onset at -40 dB).
 * Starting the file this much early puts the spoken word on the beat.
 */
export const CALLOUT_LEAD_SEC: Record<CountdownStep, number> = {
  '3': 0.036,
  '2': 0.037,
  '1': 0.024,
  GO: 0.03,
};

/** Longest clip body: file start to end of speech is <= ~0.76 s for every countdown clip. */
export const CALLOUT_SPEECH_END_SEC = 0.76;

/**
 * Seconds from the start of the GO clip file until the spoken "GO!" has finished
 * (measured from public/audio/vocals/countdown-go.mp3, speech ends at -40 dB ~0.734 s).
 */
export const GO_CLIP_SPEECH_END_SEC = 0.734;
/** Small tail after the GO speech ends before notes are allowed to move. */
export const GO_FINISH_MARGIN_SEC = 0.06;

/**
 * Milliseconds from the GO file start until the spoken GO has finished (+ margin).
 * Notes must not start coming down the lane before this moment.
 */
export function goFinishAfterFileStartMs(): number {
  return (GO_CLIP_SPEECH_END_SEC + GO_FINISH_MARGIN_SEC) * 1000;
}

/** Resume countdown spacing: >= clip length so each word finishes before the next starts. */
export const RESUME_STEP_MS = 800;

/** Beats before the first note for each step. */
const BEATS_BEFORE: Record<CountdownStep, number> = { '3': 3, '2': 2, '1': 1, GO: 0 };

export interface StartCallout {
  step: CountdownStep;
  /** Chart time where the spoken onset should land (on the beat). */
  onsetAt: number;
  /** Chart time where the audio file should start (onset minus the clip's lead-in). */
  playAt: number;
}

export function beatSeconds(bpm: number): number {
  return 60 / Math.max(1, bpm);
}

/**
 * Plan the start-of-run call-outs for a chart.
 * GO onset = first note time; earlier steps are whole beats before it.
 */
export function planStartCallouts(firstNoteTime: number, bpm: number): StartCallout[] {
  const beat = beatSeconds(bpm);
  return COUNTDOWN_STEPS.map((step) => {
    const onsetAt = firstNoteTime - BEATS_BEFORE[step] * beat;
    return { step, onsetAt, playAt: onsetAt - CALLOUT_LEAD_SEC[step] };
  });
}

export interface ResumeCallout {
  step: CountdownStep;
  /** Milliseconds after resume is pressed when the spoken onset should land. */
  onsetMs: number;
  /** Milliseconds after resume is pressed when the file should start. */
  playMs: number;
}

export function planResumeCallouts(stepMs = RESUME_STEP_MS): ResumeCallout[] {
  return COUNTDOWN_STEPS.map((step, i) => {
    const onsetMs = i * stepMs;
    return { step, onsetMs, playMs: Math.max(0, onsetMs - CALLOUT_LEAD_SEC[step] * 1000) };
  });
}

/**
 * Total resume countdown length: the song stays frozen (and notes stay still) until the
 * spoken "GO!" has finished, i.e. GO file start + GO speech length + margin.
 */
export function resumeCountdownTotalMs(stepMs = RESUME_STEP_MS): number {
  const go = planResumeCallouts(stepMs)[3];
  return go.playMs + goFinishAfterFileStartMs();
}

/**
 * Start-of-run lead-in countdown (wall clock, song held at 0:00).
 * Same one-word-per-beat spacing as the in-song countdown, but played before the song
 * starts so the full "3, 2, 1, GO" is heard before any note comes down the lane.
 * One word per song beat (stretched by 1/rate when Practice Rate slows the song).
 */
export function introStepMs(bpm: number, playbackRate = 1): number {
  const rate = playbackRate > 0 ? playbackRate : 1;
  return (beatSeconds(bpm) * 1000) / rate;
}

export function planIntroCallouts(bpm: number, playbackRate = 1): ResumeCallout[] {
  return planResumeCallouts(introStepMs(bpm, playbackRate));
}

/** Lead-in length: from Play until the spoken GO has finished; the song starts at 0:00 then. */
export function introHoldTotalMs(bpm: number, playbackRate = 1): number {
  return resumeCountdownTotalMs(introStepMs(bpm, playbackRate));
}

/** Visual resume label for elapsed ms since resume was pressed ('' once GO has been shown a moment). */
export function resumeCountdownLabel(elapsedMs: number, stepMs = RESUME_STEP_MS): string {
  if (elapsedMs < stepMs) return '3';
  if (elapsedMs < 2 * stepMs) return '2';
  if (elapsedMs < 3 * stepMs) return '1';
  return 'GO';
}

export type CalloutAction = 'wait' | 'fire' | 'skip';

/** How far ahead of its play time a call may be handed to the audio clock for sample-accurate start. */
export const CALLOUT_LOOKAHEAD_SEC = 0.25;
/** A call noticed up to this late still plays (immediately) instead of being dropped. */
export const CALLOUT_LATE_GRACE_SEC = 0.15;

/**
 * Decide what to do with one planned call given the current chart time.
 * chartDeltaSec is in chart seconds; wall-clock delay = chartDeltaSec / playbackRate.
 */
export function calloutAction(playAt: number, chartTime: number, playbackRate = 1): CalloutAction {
  const rate = playbackRate > 0 ? playbackRate : 1;
  const wallDelta = (playAt - chartTime) / rate;
  if (wallDelta > CALLOUT_LOOKAHEAD_SEC) return 'wait';
  if (wallDelta >= -CALLOUT_LATE_GRACE_SEC) return 'fire';
  return 'skip';
}

/** Wall-clock seconds until a call should start (<= 0 means start now). */
export function calloutDelaySec(playAt: number, chartTime: number, playbackRate = 1): number {
  const rate = playbackRate > 0 ? playbackRate : 1;
  return (playAt - chartTime) / rate;
}
