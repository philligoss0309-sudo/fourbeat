import type { LookId } from './index';
import { streakStep } from './song';

/** What a look says about the streak, in a few letters beside the score. Empty for looks without one. */
export function streakLine(look: LookId, combo: number): string {
  if (look === 'disc') return combo > 0 ? `Burn ${Math.min(100, Math.round((combo / 110) * 100))}%` : '';
  if (look === 'player') return `${[128, 192, 256, 320][streakStep(combo)]}k`;
  if (look === 'flip') return `Signal ${'▂▄▆█'.slice(0, streakStep(combo) + 1)}`;
  if (look === 'chrome') return `No. ${Math.max(1, 10 - Math.floor(combo / 11))}`;
  return '';
}

type Friend = 'neon' | 'cherry' | 'ginger' | 'drifa' | 'sage';
const LINES: Record<1 | 2 | 3, readonly [Friend, string, string]> = {
  1: ['cherry', 'Cherry', 'omg who is playing rn'],
  2: ['ginger', 'Ginger', 'TURN IT UP!!! \\o/'],
  3: ['drifa', 'Drífa', 'worthy.'],
};
/** PC player's buddy chat: who writes when the streak reaches a new step. Nobody writes to herself. */
export function buddyLine(combo: number, playing: string): { name: string; text: string } | null {
  const step = combo === 25 ? 1 : combo === 50 ? 2 : combo === 100 ? 3 : null;
  if (!step) return null;
  const [who, name, text] = LINES[step];
  return who === playing ? { name: playing === 'neon' ? 'Sage' : 'Neon', text } : { name, text };
}
