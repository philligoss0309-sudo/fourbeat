/** Emotes in an online room: four ready-made lines with the player's own dancer, so nobody can type anything at a stranger. */
import './emotes.css';
import { cutinStripCandidates, LOSS_VERSION, versionedAsset, type CharacterId } from '../dancers/characters';
import { DEEP } from '../effects/art';
import { EMOTE_GAP_MS } from './room';

/** `cell` is a picture of the four in her cut-in strip; without one she uses a frame of her loss animation. */
export const EMOTES = [
  { id: 'hype', line: 'Let’s go!', cell: 1 },
  { id: 'tease', line: 'Too slow', cell: 2 },
  { id: 'shock', line: 'No way!', cell: null },
  { id: 'gg', line: 'Good game', cell: 3 },
] as const;
export type Emote = (typeof EMOTES)[number];
export const emoteOf = (id: string): Emote | undefined => EMOTES.find((e) => e.id === id);

const SHOCK_FRAME: Record<CharacterId, number> = { neon: 2, ginger: 2, cherry: 2, sage: 1, cadence: 5, drifa: 4 };
const SHOW_MS = 1900;
const url = (src: string): string => new URL(src, document.baseURI).href;

export type EmotePlace = 'off' | 'page' | 'match' | 'battle';

export interface EmoteHost {
  send(id: string): void;
  sound(side: 0 | 1): void;
  /** Focus mode: nothing extra on screen during a song. */
  focus(): boolean;
  /** Keys that play lanes stay with the lanes. */
  laneKeys(): readonly string[];
}

export class Emotes {
  private place: EmotePlace = 'off';
  private phone = false;
  private sentAt = -Infinity;
  private closeTimer = 0;
  private readonly bar = document.createElement('div');
  private readonly layer = document.createElement('div');

  constructor(private readonly host: EmoteHost) {
    this.bar.className = 'ov-emotes';
    this.bar.hidden = true;
    this.bar.setAttribute('role', 'group');
    this.bar.setAttribute('aria-label', 'Emotes');
    this.bar.innerHTML =
      '<button type="button" class="ov-emote-open" data-toggle aria-expanded="false" aria-label="Emotes"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H11l-4 4v-4H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 9v1.5M15 9v1.5M9 13c1.8 1.4 4.2 1.4 6 0" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg></button>' +
      EMOTES.map((e, i) => `<button type="button" data-emote="${e.id}"><kbd>${i + 1}</kbd>${e.line}</button>`).join('');
    this.layer.className = 'ov-bubbles';
    this.layer.setAttribute('role', 'status');
    document.body.append(this.bar, this.layer);
    // On the press, so a thumb is back on the lanes sooner. Keyboards and controllers still click.
    let pressed = false;
    this.bar.addEventListener('pointerdown', (event) => {
      pressed = true;
      event.preventDefault();
      this.press(event.target as Element);
    });
    this.bar.addEventListener('click', (event) => {
      if (!pressed) this.press(event.target as Element);
      pressed = false;
    });
    window.addEventListener('keydown', (event) => this.key(event), true);
  }

  update(place: EmotePlace, phone: boolean): void {
    if (place !== this.place) {
      this.layer.replaceChildren();
      this.open(false);
    }
    this.place = place;
    this.phone = phone;
    this.bar.hidden = place === 'off';
    this.bar.dataset.place = place;
    this.bar.dataset.phone = String(phone);
    // The button sits next to Leave in a battle, and at the end of the rivals' row of a phone's duel.
    const beside = place === 'battle' ? '.bt-hud [data-act="ask-leave"]' : place === 'match' && phone ? '.ph-hud' : '';
    const r = beside && document.querySelector(beside)?.getBoundingClientRect();
    if (!r || !r.width) return;
    this.bar.style.setProperty('--x', `${Math.round(r.right + (place === 'battle' ? 6 : 0))}px`);
    this.bar.style.setProperty('--y', `${Math.round(r.top)}px`);
  }

  private open(on: boolean): void {
    window.clearTimeout(this.closeTimer);
    this.bar.dataset.open = String(on);
    this.bar.querySelector('[data-toggle]')!.setAttribute('aria-expanded', String(on));
    if (on) this.closeTimer = window.setTimeout(() => this.open(false), 4000);
  }

  private press(target: Element): void {
    if (target.closest('[data-toggle]')) return this.open(this.bar.dataset.open !== 'true');
    const id = target.closest<HTMLElement>('[data-emote]')?.dataset.emote;
    if (id) this.say(id);
  }

  private key(event: KeyboardEvent): void {
    if (this.place === 'off' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const emote = EMOTES[Number(event.key) - 1];
    if (!emote || (event.target as Element).closest?.('input, textarea') || this.host.laneKeys().includes(event.key)) return;
    event.preventDefault();
    this.say(emote.id);
  }

  private say(id: string): void {
    const now = performance.now();
    this.open(false);
    // A little longer than the relay's own limit, so what shows here also arrives.
    if (now - this.sentAt < EMOTE_GAP_MS + 200) return;
    this.sentAt = now;
    this.host.send(id);
  }

  /** `name` finds the player on the page; `mine` is the player at this screen. */
  show(id: string, who: CharacterId, name: string, mine: boolean): void {
    const emote = emoteOf(id);
    if (!emote || this.place === 'off' || document.hidden) return;
    const playing = this.place === 'match' || this.place === 'battle';
    if (playing && this.host.focus()) return;
    const spot = this.spot(name, mine);
    if (!spot) return;
    this.layer.querySelector(`[data-name="${name}"]`)?.remove();
    const el = document.createElement('div');
    el.className = 'ov-bubble';
    el.dataset.name = name;
    el.dataset.phone = String(this.phone);
    el.style.setProperty('--c', DEEP[who]);
    const picture = document.createElement('span');
    const img = new Image();
    img.alt = '';
    if (emote.cell === null) {
      img.src = url(versionedAsset(`./dancers/loss/${who}-loss-${SHOCK_FRAME[who]}.png`, LOSS_VERSION[who]));
      picture.dataset.kind = 'figure';
    } else {
      const [first, second] = cutinStripCandidates(who);
      img.src = url(first!);
      img.onerror = () => {
        img.onerror = null;
        img.src = url(second!);
      };
      img.style.left = `${-emote.cell * 100}%`;
      picture.dataset.kind = 'strip';
    }
    picture.append(img);
    const line = document.createElement('b');
    line.textContent = emote.line;
    el.append(picture, line);
    this.layer.append(el);
    // Not its drawn size, which is still growing.
    const { offsetWidth: width, offsetHeight: height } = el;
    el.style.left = `${Math.round(Math.max(6, Math.min(window.innerWidth - width - 6, spot.x - width / 2)))}px`;
    el.style.top = `${Math.round(Math.max(6, Math.min(window.innerHeight - height - 6, spot.y - height / 2)))}px`;
    this.host.sound(mine ? 0 : 1);
    window.setTimeout(() => el.remove(), SHOW_MS);
  }

  /** The middle of the bubble: on the player's own card or panel, never on the lanes. */
  private spot(name: string, mine: boolean): { x: number; y: number } | null {
    const rect = (selector: string): DOMRect | null => {
      const r = document.querySelector(selector)?.getBoundingClientRect();
      return r?.width ? r : null;
    };
    const middle = (r: DOMRect | null): { x: number; y: number } | null => r && { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (this.place === 'page') return middle(rect(`#online-root :is([data-slot="${name}"], [data-card="${name}"], [data-row="${name}"])`));
    if (this.place === 'battle') {
      const r = rect(`.bt-id[data-side="${mine ? 0 : 1}"]`);
      return r && { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    if (this.phone) {
      const r = rect(mine ? '.ph-hud' : `.ph-rival[data-opp="${name}"]`);
      if (!r) return null;
      // On its side the rivals fill a narrow column, so this player's own line goes under them.
      if (mine && window.innerWidth > window.innerHeight) return { x: r.left + 80, y: r.bottom + 32 };
      return { x: mine ? r.right - 80 : r.left + 80, y: r.top + r.height / 2 };
    }
    if (!mine) return middle(rect(`.ov-opp[data-opp="${name}"]`));
    const r = rect('#stage');
    return r && { x: r.left - 110, y: r.top + 60 };
  }
}
