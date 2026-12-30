import type { JudgementName } from './types';

/** What the player last used to play a lane. Hints and shakes follow it. */
export type InputDevice = 'keys' | 'pad' | 'touch';

/** Phone pulses in ms, kept short so a fast run feels like ticks and not one long buzz. */
export const HIT_PULSE: Readonly<Record<Exclude<JudgementName, 'miss'>, number>> = { perfect: 14, great: 10, good: 7 };
export const BREAK_PULSE: readonly number[] = [20, 30, 26];

interface RumblePad {
  connected: boolean;
  vibrationActuator?: { playEffect?: (type: string, params: object) => Promise<unknown> | undefined } | null;
}

/** The pulse for one judgement, or null for none. Only a real broken streak shakes on a miss. */
export function pulseFor(judgement: JudgementName, broken: number): number | readonly number[] | null {
  if (judgement === 'miss') return broken > 0 ? BREAK_PULSE : null;
  return HIT_PULSE[judgement];
}

/** iPhone has no vibration in any browser, and neither do Safari and Firefox on a computer. */
export function canVibrate(nav: Partial<Pick<Navigator, 'vibrate'>> = navigator): boolean {
  return typeof nav.vibrate === 'function';
}

export function shake(device: InputDevice, judgement: JudgementName, broken: number, gamepads: readonly (unknown | null)[]): void {
  const pulse = pulseFor(judgement, broken);
  if (pulse === null) return;
  if (device === 'touch') {
    try {
      if (canVibrate()) navigator.vibrate(typeof pulse === 'number' ? pulse : [...pulse]);
    } catch {
      /* blocked by the browser */
    }
    return;
  }
  if (device !== 'pad') return;
  const hit = judgement !== 'miss';
  const effect = { duration: hit ? 40 : 150, strongMagnitude: hit ? 0.15 : 0.7, weakMagnitude: judgement === 'perfect' ? 0.55 : hit ? 0.35 : 0.5 };
  for (const pad of gamepads as readonly (RumblePad | null)[]) {
    try {
      if (pad?.connected) void pad.vibrationActuator?.playEffect?.('dual-rumble', effect)?.catch(() => {});
    } catch {
      /* no motor */
    }
  }
}

/** Lane button names in the game's own order: left, bottom, top, right. */
export function padButtonNames(id: string): readonly [string, string, string, string] {
  if (/054c|playstation|dualshock|dualsense|sony/i.test(id)) return ['□', '✕', '△', '○'];
  if (/057e|nintendo|joy-?con|switch/i.test(id)) return ['Y', 'B', 'X', 'A'];
  return ['X', 'A', 'Y', 'B'];
}
