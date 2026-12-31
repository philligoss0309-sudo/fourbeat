import './unlocks.css';
import { characterAltTierFrameSrcs } from '../dancers/characters';
import { MENU_COLORS } from './menu-colors';
import type { CosmeticItem } from '../versions/v12';

/** A small picture of a cosmetic: the outfit itself, a slice of the board, a framed stage or a name plate. */
export function unlockArt(item: CosmeticItem, resolve: (src: string) => string): string {
  const open = `<span class="cos-art" aria-hidden="true" data-kind="${item.kind}" data-token="${item.cssToken}"`;
  if (item.kind === 'outfit' && item.character) {
    // A hidden page never loads these: lazy pictures wait until they can be seen.
    return `${open} style="--c:${MENU_COLORS[item.character][0]}"><img loading="lazy" decoding="async" alt="" src="${resolve(characterAltTierFrameSrcs(item.character, 'high')[0]!)}"></span>`;
  }
  if (item.kind === 'title') return `${open}><b>★</b></span>`;
  return `${open}><i></i><i></i><i></i><i></i></span>`;
}

const EACH_MS = 1900;
/** The grade lands first. */
const WAIT_MS = 1800;

/**
 * What a run just unlocked, one after another over the results: a silhouette that lights up.
 * It never takes a tap or the focus, so Retry and Next Track work under it.
 */
export class UnlockReveal {
  private readonly el = document.createElement('div');
  private timer = 0;

  constructor(host: HTMLElement, private readonly resolve: (src: string) => string) {
    this.el.className = 'unlock-reveal';
    this.el.setAttribute('role', 'status');
    this.el.hidden = true;
    host.append(this.el);
  }

  show(unlocked: readonly CosmeticItem[]): void {
    this.stop();
    // Outfits are the big prize, so they come first.
    const items = [...unlocked].sort((a, b) => Number(b.kind === 'outfit') - Number(a.kind === 'outfit'));
    const next = (i: number): void => {
      const item = items[i];
      if (!item) return this.stop();
      this.el.hidden = false;
      const count = items.length > 1 ? ` ${i + 1} of ${items.length}` : '';
      this.el.innerHTML = `<div class="unlock-card" data-state="new">${unlockArt(item, this.resolve)}<div><small>Unlocked${count}</small><strong>${item.name}</strong></div></div>`;
      this.timer = window.setTimeout(() => next(i + 1), EACH_MS);
    };
    this.timer = window.setTimeout(() => next(0), WAIT_MS);
  }

  stop(): void {
    window.clearTimeout(this.timer);
    this.el.hidden = true;
    this.el.innerHTML = '';
  }
}
