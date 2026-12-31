/** The dancers and their names on screen before a versus match, local or online. */
import './face-off.css';
import { characterMeta, type CharacterId } from '../dancers/characters';
import { splashTimes } from '../effects/times';
import { dialogueBustSrc } from '../dancers/story-dialogue';

export interface FaceOffSide {
  character: CharacterId;
  color: string;
  /** Markup under her name, such as the player's guest name. */
  tag?: string;
}

/** Long enough for every name to be said, and for the splash to land on both dancers. */
export const faceOffMs = (picks: readonly CharacterId[]): number => Math.round(splashTimes(picks).part * 1000);

const MARGIN = 1000;
const WIDTH = 1280;

/** Two to four sides, left to right. The outer ones run on to the edge of the window. */
export function faceOffHtml(sides: readonly FaceOffSide[], attrs = ''): string {
  const n = sides.length;
  const column = WIDTH / n;
  const html = sides.map(({ character, color, tag }, i) => {
    const left = i === 0 ? 0 : MARGIN + i * column;
    const right = i === n - 1 ? WIDTH + 2 * MARGIN : MARGIN + (i + 1) * column;
    const middle = MARGIN + (i + 0.5) * column - left;
    return `<div class="face-off-side${i >= n / 2 ? ' right' : ''}" style="--c:${color};--l:${left}px;--w:${right - left}px;--x:${middle}px"><img src="${dialogueBustSrc(character)}" alt=""><b>${characterMeta(character).name.toUpperCase()}</b>${tag ? `<small>${tag}</small>` : ''}</div>`;
  });
  return `<div class="face-off${n > 2 ? ' crowded' : ''}" ${attrs}>${html.join('')}<strong>VS</strong></div>`;
}
