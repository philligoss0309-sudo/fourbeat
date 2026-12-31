/**
 * A page of short song loops that play with the moves as they are now, or placed by the sound. It only exists in a build
 * made with VITE_MOVE_DEMO=1, for Patrick to compare the two by playing.
 */
import './move-demo.css';
import { DIFFICULTIES, DIFFICULTY_NAME, type Difficulty, type TrackId } from '../rules/types';

export type MoveStyle = 'now' | 'new';
interface Loop { id: TrackId; who: string; color: string; style: string; lean: string; bars: readonly [from: number, to: number] }
export const LOOPS: readonly Loop[] = [
  { id: 'neon-01', who: 'Neon', color: '#ff3d8a', style: 'Arcade electro', lean: 'Swipes on the snares, and a Slam on both big drops.', bars: [9, 33] },
  { id: 'ginger-02', who: 'Ginger', color: '#ffa24a', style: 'Southern bass bounce', lean: 'Lots of Slams on the bass hits.', bars: [6, 28] },
  { id: 'cherry-01', who: 'Cherry', color: '#ff5a6e', style: 'Deep house', lean: 'Glides that follow the tune, and a Slam on each drop.', bars: [14, 36] },
  { id: 'sage-01', who: 'Sage', color: '#7dffa8', style: 'Liquid drum and bass', lean: 'Glides through the fast runs.', bars: [12, 36] },
  { id: 'cadence-01', who: 'Cadence', color: '#ffe56a', style: 'Pop-punk', lean: 'Swipes on the snare, Slams when the band comes back in.', bars: [20, 50] },
  { id: 'drifa-02', who: 'Drífa', color: '#9fd8ff', style: 'Slow death metal', lean: 'Heavy Slams on the big hits.', bars: [4, 19] },
];

export interface MoveDemoHost {
  play(loop: Loop, difficulty: Difficulty, style: MoveStyle): Promise<void>;
  title(id: TrackId): string;
  timing(done: () => void): void;
}

const NAME: Record<MoveStyle, string> = { now: 'Current', new: 'New' };

export class MoveDemo {
  readonly root = document.createElement('div');
  private level: Difficulty = 'normal';
  private last: { id: TrackId; style: MoveStyle; accuracy: number | null } | null = null;
  private busy = false;

  constructor(private readonly host: MoveDemoHost, parent: HTMLElement) {
    this.root.id = 'move-demo';
    this.root.addEventListener('click', (event) => void this.click(event));
    parent.append(this.root);
    this.show();
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /** Back from a loop. `accuracy` is null when it was left early. */
  back(id: TrackId, style: MoveStyle, accuracy: number | null): void {
    this.last = { id, style, accuracy };
    this.show();
    this.root.querySelector(`[data-loop="${id}"]`)?.scrollIntoView({ block: 'center' });
  }

  show(note = ''): void {
    this.root.hidden = false;
    this.root.innerHTML = `<div class="md-in">
      <h1>Moves that follow the music</h1>
      <p>Six short loops, one per style. Play each one both ways and see which feels better. New puts moves only on real moments in the song, leaves plain notes around them, and lights up the target one beat before.</p>
      <div class="md-levels" role="radiogroup" aria-label="Level">${DIFFICULTIES.map((d) => `<button type="button" role="radio" data-level="${d}" aria-checked="${d === this.level}">${DIFFICULTY_NAME[d]}</button>`).join('')}</div>
      <p class="md-note" role="status">${note}</p>
      ${LOOPS.map((loop) => {
        const last = this.last?.id === loop.id ? this.last : null;
        const said = last ? `<p class="md-last">You just played ${NAME[last.style]}${last.accuracy === null ? '' : `: ${last.accuracy.toFixed(1)}%`}</p>` : '';
        return `<section data-loop="${loop.id}" style="--c:${loop.color}"${last ? ' data-last' : ''}>
          <h2>${loop.who} <span>${loop.style}</span></h2><p>${this.host.title(loop.id)}. ${loop.lean}</p>${said}
          <div><button type="button" data-play="now">Play Current</button><button type="button" data-play="new">Play New</button></div></section>`;
      }).join('')}
      <button type="button" class="md-timing" data-timing>Hits feel early or late? Set your timing</button>
    </div>`;
  }

  private async click(event: Event): Promise<void> {
    const button = (event.target as HTMLElement).closest('button');
    if (!button || this.busy) return;
    if (button.dataset.level) {
      this.level = button.dataset.level as Difficulty;
      for (const el of this.root.querySelectorAll('[data-level]')) el.setAttribute('aria-checked', String((el as HTMLElement).dataset.level === this.level));
      return;
    }
    if (button.dataset.timing !== undefined) {
      this.root.hidden = true;
      this.host.timing(() => this.show());
      return;
    }
    const loop = LOOPS.find((item) => item.id === button.closest<HTMLElement>('[data-loop]')?.dataset.loop);
    if (!loop || !button.dataset.play) return;
    this.busy = true;
    button.textContent = 'Loading…';
    try {
      await this.host.play(loop, this.level, button.dataset.play as MoveStyle);
      this.root.hidden = true;
    } catch {
      this.show('That song did not load. Check your connection and try again.');
    } finally {
      this.busy = false;
    }
  }
}
