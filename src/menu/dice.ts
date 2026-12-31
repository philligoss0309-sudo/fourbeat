/** Full-tie dice roll. Pure and seeded from shared match data, so every client shows the same result. */
import { hashString, mulberry32 } from '../rules/prng';
import './dice.css';

export interface DiceRoll {
  winner: string;
  /** Final face of each contender; the winner's is strictly the highest. */
  faces: Record<string, number>;
  /** Throws needed until one die was highest. */
  rounds: number;
}

export function rollDice(seed: string, ids: readonly string[]): DiceRoll {
  const order = [...ids].sort();
  const random = mulberry32(hashString(seed + '|' + order.join(',')));
  for (let rounds = 1; ; rounds += 1) {
    const faces = order.map(() => 1 + Math.floor(random() * 6));
    // Bounded: after 40 tied throws, hand the only six to one seeded contender.
    if (rounds >= 40) {
      faces.fill(1);
      faces[Math.floor(random() * faces.length)] = 6;
    }
    const top = Math.max(...faces);
    if (faces.filter((f) => f === top).length === 1) {
      return { winner: order[faces.indexOf(top)]!, faces: Object.fromEntries(order.map((id, i) => [id, faces[i]!])), rounds };
    }
  }
}

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

export function dieHtml(face: number, color: string): string {
  const cells = Array.from({ length: 9 }, (_, i) => (PIPS[face]!.includes(i) ? '<i></i>' : '<u></u>')).join('');
  return `<span class="die" style="--c:${color}" role="img" aria-label="Die showing ${face}">${cells}</span>`;
}
