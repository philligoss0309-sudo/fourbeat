/**
 * How a hit, a miss and a broken streak feel. Heavy is what new players get. 'classic' is the game before
 * the feels: it draws, plays and moves nothing extra.
 * No feel changes the timing windows, points or groove.
 */
import type { JudgementName } from '../rules/types';

export type FeelId = 'classic' | 'snappy' | 'heavy';

export const FEELS: Record<FeelId, { name: string; about: string }> = {
  classic: { name: 'Classic', about: 'Clean and quiet: the original hits, with no kick and no extra sound.' },
  snappy: { name: 'Snappy', about: 'Notes pop open on a light, bright snap. Dead-center hits ring. Misses drop away softly.' },
  heavy: { name: 'Heavy', about: 'The whole cabinet kicks on every hit and beams shoot up the lanes. A miss muffles the song.' },
};

export function normalizeFeel(id: unknown): FeelId {
  return id === 'snappy' || id === 'classic' ? id : 'heavy';
}

/** How far the board moves on hits, misses and swipes, in every feel. */
export type ShakeLevel = 'full' | 'light' | 'off';
export const SHAKE_SCALE: Record<ShakeLevel, number> = { full: 1, light: 0.4, off: 0 };
export function normalizeShake(id: unknown): ShakeLevel {
  return id === 'light' || id === 'off' ? id : 'full';
}

/** A Perfect this close to the note counts as dead center. It looks and sounds special, and scores the same. */
export const CENTER_SECONDS = 0.014;

/** What Roomier Timing adds to each side of every window. */
export const ROOMY_SECONDS = 0.012;

export function isCenter(judgement: JudgementName, timingDelta: number): boolean {
  return judgement === 'perfect' && Math.abs(timingDelta) <= CENTER_SECONDS;
}

/** How long the opened note stays over the target. */
export const POP_MS: Record<FeelId, number> = { classic: 0, snappy: 170, heavy: 130 };
export const BEAM_MS = 200;

export interface Pop {
  at: number;
  judgement: JudgementName;
  center: boolean;
}

/** Size and strength of an opened note, or null once it is over. `still` keeps the light and drops the movement. */
export function popShape(feel: FeelId, pop: Pop, now: number, still: boolean): { scale: number; alpha: number; fill: number } | null {
  const life = POP_MS[feel];
  const age = now - pop.at;
  if (!life || !(age >= 0) || age >= life || pop.judgement === 'miss') return null;
  const t = age / life;
  const strength = pop.judgement === 'perfect' ? 1 : pop.judgement === 'great' ? 0.75 : 0.5;
  const grow = (feel === 'snappy' ? 0.42 : 0.2) * strength + (pop.center ? 0.12 : 0);
  return {
    scale: still ? 1 : 1 + grow * (1 - (1 - t) ** 3),
    alpha: strength * (1 - t) ** 1.5,
    fill: strength * Math.max(0, 1 - t * 2.6),
  };
}

/** How far the target sinks under a hit, in px, springing back a little past its place. */
export function targetDip(feel: FeelId, pop: Pop, now: number): number {
  const age = now - pop.at;
  if (feel !== 'snappy' || pop.judgement === 'miss' || !(age >= 0) || age >= 180) return 0;
  return 5 * Math.exp(-age / 45) * Math.cos(age / 32);
}

const KICK_MS = 150;
const BREAK_MS = 300;
export const KICK_CAP_PX = 5;
export const BREAK_CAP_PX = 7;

/** Heavy only: the cabinet's kick after a hit (down) and its rattle after a broken streak (sideways). */
export class CabinetKick {
  private hitAt = -1;
  private hitPx = 0;
  private breakAt = -1;

  onJudge(feel: FeelId, ev: { name: string; broken: number }, chord: boolean, now: number): void {
    if (feel !== 'heavy') return;
    if (ev.name === 'miss') {
      if (ev.broken > 0) this.breakAt = now;
      return;
    }
    const px = (ev.name === 'perfect' ? 3 : ev.name === 'great' ? 2 : 1) * (chord ? 1.6 : 1);
    this.hitPx = Math.min(KICK_CAP_PX, px);
    this.hitAt = now;
  }

  reset(): void {
    this.hitAt = -1;
    this.breakAt = -1;
  }

  offset(now: number): { x: number; y: number } {
    let x = 0;
    let y = 0;
    const hit = now - this.hitAt;
    if (this.hitAt >= 0 && hit >= 0 && hit < KICK_MS) y = this.hitPx * Math.exp(-hit / 40) * Math.cos(hit / 30);
    const broke = now - this.breakAt;
    if (this.breakAt >= 0 && broke >= 0 && broke < BREAK_MS) x = BREAK_CAP_PX * (1 - broke / BREAK_MS) ** 2 * Math.cos(broke / 14);
    return { x, y };
  }
}
