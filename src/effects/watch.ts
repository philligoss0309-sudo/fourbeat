/** What counts as news in a match. No drawing and no clock of its own, so it can be tested. */

/** A new leader has to hold on this long before anyone calls it. */
const HOLD_MS = 350;
/** Two calls are never closer than this, however often the lead swaps. */
const QUIET_MS = 4000;
/** This far behind, as a share of the leader's score, makes the next lead a comeback. */
const COMEBACK = 0.1;
const COMEBACK_FROM = 3000;

export interface LeadNews {
  leader: number;
  comeback: boolean;
}

export class LeadWatch {
  private called = -1;
  private next = -1;
  private since = 0;
  private calledAt = -Infinity;
  private worst: number[] = [];

  /** Scores in a fixed order, or null for a player who has left. The first leader of a match is no news. */
  feed(scores: readonly (number | null)[], now: number): LeadNews | null {
    const best = Math.max(0, ...scores.map((s) => s ?? 0));
    const top = scores.flatMap((s, i) => (s === best ? [i] : []));
    scores.forEach((s, i) => {
      if (s !== null && best >= COMEBACK_FROM) this.worst[i] = Math.max(this.worst[i] ?? 0, (best - s) / best);
    });
    const leader = best > 0 && top.length === 1 ? top[0]! : -1;
    if (leader < 0 || leader === this.called) {
      this.next = -1;
      return null;
    }
    if (this.called < 0) {
      this.called = leader;
      return null;
    }
    if (leader !== this.next) {
      this.next = leader;
      this.since = now;
    }
    if (now - this.since < HOLD_MS || now - this.calledAt < QUIET_MS) return null;
    const comeback = (this.worst[leader] ?? 0) >= COMEBACK;
    this.called = leader;
    this.calledAt = now;
    this.next = -1;
    this.worst = [];
    return { leader, comeback };
  }
}

/** When the last note is over, its hold included. */
export const songEnd = (notes: readonly { time: number; hold?: number }[]): number => notes.reduce((end, n) => Math.max(end, n.time + (n.hold ?? 0)), 0);

const STREAKS = [200, 150, 100, 50];

/** The streak this combo has just reached, once each, or 0. A break starts it over. */
export class StreakWatch {
  private reached = 0;

  feed(combo: number): number {
    const at = STREAKS.find((n) => combo >= n) ?? 0;
    const fresh = at > this.reached ? at : 0;
    this.reached = at;
    return fresh;
  }
}

export const COUNT_FROM = 5;

/** Seconds per number: one beat, or two when the song is fast. */
export const countStep = (bpm: number): number => (60 / bpm) * (bpm > 90 ? 2 : 1);

/** The number to show before `end`, how far through it we are, and how much of the fuse is left. */
export function countdownAt(time: number, end: number, bpm: number): { n: number; u: number; left: number } | null {
  const step = countStep(bpm);
  const left = (end - time) / step;
  if (left <= 0 || left > COUNT_FROM) return null;
  const n = Math.ceil(left);
  return { n, u: n - left, left: left / COUNT_FROM };
}

/** Fewest milliseconds from one Slam cut-in to the next. */
export const SLAM_REST_MS = 12_000;
