import type { CharacterId } from '../dancers/characters';
import type { SplashTimes } from './paint';

/** How long each recorded name runs, in seconds. Ginger's is a whole sentence. */
const NAME_S: Record<CharacterId, number> = { neon: 1.1, ginger: 2.9, cherry: 1.23, sage: 1.07, cadence: 0.94, drifa: 0.97 };
/** The dancers come apart this quickly to show the stage. */
export const PART_S = 0.35;

/** `spoken`: the names being said, in order. When both picked the same dancer online, hers is said once. */
export function splashTimes(spoken: readonly CharacterId[]): SplashTimes {
  const first = 0.12;
  const [a, b] = spoken;
  const second = first + (a ? NAME_S[a] : 1) * (b ? 1 : 0.5);
  const impact = b ? second + NAME_S[b] : first + (a ? NAME_S[a] : 1);
  return { first, second, impact, part: impact + 1.1, end: impact + 1.1 + PART_S };
}
