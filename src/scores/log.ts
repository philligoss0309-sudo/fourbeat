/**
 * Works a finished run's score out again from its log (`Run.log`), with the same rules as `Run`.
 * The server trusts only this, never a score a game sends. `log.test.ts` holds the two together.
 */
import { BASE_SCORE, GROOVE_DELTA, scoreMultiplier } from '../rules/scoring';
import { DROP_GROOVE, HOLD_BASE, HOLD_GROOVE } from '../rules/holds';
import { emptyScore, type JudgementName, type ScoreState } from '../rules/types';

/** What one version of a chart holds: how many notes, what they pay in all, hold tails, holds, and the best possible score. */
export interface Shape {
  notes: number;
  worth: number;
  tails: number;
  holds: number;
  best: number;
}

const NAME: Record<string, JudgementName> = { p: 'perfect', g: 'great', o: 'good', m: 'miss' };

/** The score this log makes and the notes it judged, or null when it is not a log. */
export function replay(log: string): { score: ScoreState; shape: Shape } | null {
  const token = /([pgom])(\d{0,2})(t?)|[HDWS]/y;
  const s = emptyScore();
  const shape: Shape = { notes: 0, worth: 0, tails: 0, holds: 0, best: 0 };
  const payHold = (): void => {
    const points = HOLD_BASE * scoreMultiplier(s.combo, s.groove);
    s.groove = Math.min(100, s.groove + HOLD_GROOVE);
    s.score += Math.round(points);
  };
  while (token.lastIndex < log.length) {
    const found = token.exec(log);
    if (!found) return null;
    const name = NAME[found[1] ?? ''];
    if (name) {
      const worth = Number(found[2] || 1);
      shape.notes += 1;
      shape.worth += worth;
      if (found[3]) shape.tails += 1;
      s[name] += 1;
      if (name === 'miss') {
        if (s.combo >= 8) s.score = Math.max(0, s.score - Math.min(800, s.combo * 40));
        s.combo = 0;
        s.groove = Math.max(0, s.groove + GROOVE_DELTA.miss);
        continue;
      }
      s.combo += 1;
      s.maxCombo = Math.max(s.maxCombo, s.combo);
      s.groove = Math.min(100, s.groove + GROOVE_DELTA[name]);
      s.score += Math.round(BASE_SCORE[name] * worth * scoreMultiplier(s.combo, s.groove));
      if (found[3]) payHold();
    } else if (found[0] === 'H') {
      shape.holds += 1;
      s.held = (s.held ?? 0) + 1;
      payHold();
    } else if (found[0] === 'D') {
      shape.holds += 1;
      s.dropped = (s.dropped ?? 0) + 1;
      s.combo = 0;
      s.groove = Math.max(0, s.groove - DROP_GROOVE);
    } else {
      s.stray = (s.stray ?? 0) + 1;
      if (found[0] === 'S') continue;
      const broke = s.combo >= 8;
      if (broke) {
        s.score = Math.max(0, s.score - Math.min(400, s.combo * 20));
        s.combo = 0;
      }
      s.groove = Math.max(0, s.groove - (broke ? 14 : 6));
    }
  }
  return { score: s, shape };
}

/** The score of a whole run of one of these charts, or null when the log fits none of them. */
export function scoreOf(log: string, shapes: readonly Shape[]): ScoreState | null {
  const run = replay(log);
  if (!run) return null;
  const { score, shape } = run;
  const fits = shapes.some((s) => s.notes === shape.notes && s.worth === shape.worth && s.tails === shape.tails && shape.holds <= s.holds && score.score <= s.best);
  return fits ? score : null;
}
