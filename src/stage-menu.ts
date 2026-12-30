import './stage-menu.css';
import { CHARACTER_LIST, characterMeta, type CharacterId } from './characters';
import { MenuFx } from './menu-fx';
import { traceNotePath } from './render';
import { paletteColors, type VisualSettings } from './settings';
import { TRACK_LIST, trackMeta } from './tracks';
import type { Difficulty, Mode, TrackId } from './types';
import type { PersonalBest } from './v11';

/**
 * The menu is the playing stage. The real Renderer draws the dancer, crowd and venue with its board
 * lifted out of view; this module lays the menu buttons over it as notes and, on Play, drops them to
 * the hit line while the board slides in. It owns no game state: every button drives the same
 * controls the classic menu used, which stay in the page (panels as sheets, the rest hidden).
 */

/** Menu light colors per dancer: her note color, then the wash behind her. */
export const MENU_COLORS: Record<CharacterId, readonly [string, string]> = {
  neon: ['#2ee9ff', '#e040fb'],
  ginger: ['#ff9a2e', '#2a8bff'],
  cherry: ['#ff3d6e', '#ffb3cf'],
  sage: ['#38f2a8', '#ff7ab8'],
  cadence: ['#ff2d7e', '#8a5cff'],
  drifa: ['#9fe0ff', '#ffd98a'],
};

export const DROP_MS = 1150;
const RISE_MS = 620;
const SIDES_FADE_MS = 1900;
const BARS = 24;
const DIFFICULTIES: readonly Difficulty[] = ['chill', 'normal', 'hard'];
const DIFF_NAME: Record<Difficulty, string> = { chill: 'Chill', normal: 'Normal', hard: 'Hard' };

export type Sheet = 'more' | 'dancer' | 'source' | 'versus';
const SHEET_TITLE: Record<Sheet, string> = { more: 'Menu', dancer: 'Dancer', source: 'Song', versus: 'Versus' };

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3;

/** The three songs that belong to one dancer. */
export function songsOf(owner: CharacterId): TrackId[] {
  return TRACK_LIST.filter((id) => trackMeta(id).jacket === owner);
}

/** Step through a list and wrap at both ends. */
export function cycle<T>(list: readonly T[], current: T, by: number): T {
  const at = Math.max(0, list.indexOf(current));
  return list[(((at + by) % list.length) + list.length) % list.length];
}

/** How far the board has dropped in: 0 on the menu, 1 in play. The buttons get a short head start. */
export function boardAt(phase: 'menu' | 'rise' | 'drop' | 'play', elapsedMs: number): number {
  if (phase === 'menu') return 0;
  if (phase === 'play') return 1;
  if (phase === 'rise') return 1 - easeOut(elapsedMs / RISE_MS);
  return easeOut((elapsedMs / DROP_MS - 0.28) / 0.72);
}

export interface StageMenuState {
  mode: Mode;
  trackId: TrackId;
  character: CharacterId;
  difficulty: Difficulty;
  visuals: VisualSettings;
  previewing: boolean;
  menuMusic: boolean;
}

export interface StageMenuDeps {
  app: HTMLElement;
  stage: HTMLElement;
  state: () => StageMenuState;
  best: (track: TrackId) => PersonalBest | undefined;
  /** Beat position and tempo of the preview, or of a silent clock when nothing plays. */
  beat: () => number;
  levels: (count: number) => Float32Array | null;
  hitLine: () => number;
  setMenuMusic: (on: boolean) => void;
  /** Something full-screen (tour, versus) covers the menu. */
  covered: () => boolean;
  resolveAsset: (src: string) => string;
}

interface Item {
  el: HTMLButtonElement;
  r: readonly [number, number, number, number];
  i: number;
  color: string;
  who: CharacterId;
  song: boolean;
  play: boolean;
  /** -1 or 1 for buttons beside the stage, 0 for buttons on it. */
  side: -1 | 0 | 1;
  landed: boolean;
}

const byId = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
};
const press = (id: string): void => document.getElementById(id)?.click();

export class StageMenu {
  readonly fx: MenuFx;
  readonly sheetRoot = byId('menu-scroll');
  private phase: 'menu' | 'rise' | 'drop' | 'play' = 'menu';
  private phaseAt = performance.now();
  private introAt = performance.now();
  private canvas = byId<HTMLCanvasElement>('sm-cv');
  private ctx = this.canvas.getContext('2d')!;
  private root = byId('sm');
  private list = byId('sm-list');
  private items: Item[] = [];
  private owner: CharacterId = 'neon';
  private shownTrack: TrackId | null = null;
  private busts = new Map<CharacterId, HTMLImageElement>();
  private W = 0;
  private H = 0;
  private dpr = 1;
  private board: readonly [number, number, number, number] = [0, 0, 1, 1];
  private wide = false;
  private dirty = true;
  private queued = false;
  private bars = new Float32Array(BARS);
  private listTop = 0;
  private foot = 0;
  private size = 0;
  private popAt = new WeakMap<Element, number>();
  private blank = false;
  sheet: Sheet | null = null;

  constructor(private deps: StageMenuDeps) {
    this.fx = new MenuFx(() => {
      const { visuals, character } = deps.state();
      return { character, calm: this.still || visuals.focusMode };
    });
    byId('sm-cast').innerHTML = CHARACTER_LIST.map(
      (id) => `<button class="n" type="button" data-who="${id}">${characterMeta(id).name}</button>`,
    ).join('');
    this.root.addEventListener('click', this.onClick);
    byId('sm-top').addEventListener('click', this.onClick);
    byId('sm-more').addEventListener('click', this.onClick);
    byId('sm-sheet-close').addEventListener('click', () => this.closeSheet());
    window.addEventListener('resize', () => this.invalidate());
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => this.invalidate()).observe(deps.stage);
    void document.fonts?.ready.then(() => this.invalidate());
    // Every button in every menu answers with the game's own hit burst.
    document.addEventListener('click', this.onAnyClick, { capture: true });
    this.sync();
  }

  private get still(): boolean {
    return Boolean(this.deps.state().visuals.calmBackground) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  }

  // ---- state in, clicks out ----------------------------------------------------------------

  /** Repaint labels and pressed states. Many small changes in one task become one pass. */
  sync(): void {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => {
      this.queued = false;
      this.paint();
    });
  }

  private paint(): void {
    const s = this.deps.state();
    if (s.trackId !== this.shownTrack) {
      this.shownTrack = s.trackId;
      this.owner = trackMeta(s.trackId).jacket;
    }
    this.root.dataset.who = s.character;
    this.root.dataset.mode = s.mode;
    for (const btn of this.root.querySelectorAll<HTMLElement>('[data-who].n')) btn.setAttribute('aria-pressed', String(btn.dataset.who === s.character));
    for (const btn of this.root.querySelectorAll<HTMLElement>('[data-mode-tab]')) btn.setAttribute('aria-pressed', String(btn.dataset.modeTab === s.mode));
    for (const btn of this.root.querySelectorAll<HTMLElement>('[data-diff-pick]')) btn.setAttribute('aria-pressed', String(btn.dataset.diffPick === s.difficulty));

    const ownerName = characterMeta(this.owner).name;
    byId('sm-set-name').textContent = `${ownerName}’s songs`;
    this.list.innerHTML = '';
    songsOf(this.owner).forEach((id, i) => {
      const meta = trackMeta(id);
      const best = this.deps.best(id);
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'n sm-song';
      row.dataset.song = id;
      row.dataset.c = String([0, 2, 3][i] ?? 1);
      row.setAttribute('aria-pressed', String(id === s.trackId));
      row.innerHTML = `<em>${Math.round(meta.bpm)}<i>BPM</i></em><span><strong></strong><small></small></span>${best ? `<b class="sm-best" data-grade="${best.grade}"><i>${best.grade}</i>${best.score.toLocaleString('en-US')}</b>` : ''}`;
      row.querySelector('strong')!.textContent = meta.title;
      row.querySelector('small')!.textContent = meta.subtitle.split('·')[0].trim();
      if (best) row.setAttribute('aria-label', `${meta.title}, best ${best.grade}, ${best.score}`);
      this.list.append(row);
    });

    const cycler = byId('sm-diffcycle');
    cycler.innerHTML = `<span>${DIFF_NAME[s.difficulty]}</span><i data-level="${DIFFICULTIES.indexOf(s.difficulty) + 1}" aria-hidden="true"><u></u><u></u><u></u></i>`;
    cycler.setAttribute('aria-label', `Difficulty: ${DIFF_NAME[s.difficulty]}. Tap to change`);
    byId('sm-play').setAttribute('aria-label', s.mode === 'synth' ? `Play ${trackMeta(s.trackId).title}` : 'Play');

    const versus = this.available('local-btn') || this.available('online-btn');
    byId('sm-versus').textContent = versus ? 'Versus' : 'How to Play';
    byId('sm-versus').dataset.act = versus ? 'versus' : 'howto';
    const fresh = this.available('tutorial-new');
    byId('sm-new').hidden = !fresh;
    byId('sm-dot').hidden = !fresh && !this.available('cosmetics-new-dot');
    for (const tile of byId('sm-more').querySelectorAll<HTMLElement>('[data-needs]')) tile.hidden = !this.available(tile.dataset.needs!);
    byId('sm-streak').textContent = byId('streak-pill').textContent;
    byId('sm-title').textContent = byId('equipped-title-pill').textContent;
    const music = byId('sm-music');
    music.setAttribute('aria-pressed', String(s.menuMusic));
    music.textContent = s.menuMusic ? 'Music on' : 'Music off';
    const now = byId(s.mode === 'soundcloud' ? 'sc-now-playing' : 'now-playing').textContent;
    byId('sm-ext-title').textContent = now || (s.mode === 'soundcloud' ? 'SoundCloud' : 'YouTube');
    this.invalidate();
  }

  private available(id: string): boolean {
    const el = document.getElementById(id);
    return Boolean(el && !el.hidden);
  }

  private onClick = (event: Event): void => {
    const btn = (event.target as Element).closest<HTMLButtonElement>('button');
    if (!btn) return;
    const d = btn.dataset;
    if (d.who) this.pickDancer(d.who as CharacterId);
    else if (d.song) press(`track-${d.song}`);
    else if (d.modeTab) this.pickMode(d.modeTab as Mode);
    else if (d.diffPick) press(`diff-${d.diffPick}`);
    else this.act(d.act ?? '');
  };

  private act(name: string): void {
    const state = this.deps.state();
    switch (name) {
      case 'play': press('play-btn'); return;
      case 'tour': this.closeSheet(); press('tour-btn'); return;
      case 'howto': this.closeSheet(); press('tutorial-btn'); return;
      case 'unlocks': press('cosmetics-btn'); return;
      case 'options': press('visuals-btn'); return;
      case 'share': press('share-btn'); return;
      case 'install': press('install-btn'); return;
      case 'online': this.closeSheet(); press('online-btn'); return;
      case 'local': this.closeSheet(); press('local-btn'); return;
      case 'music': this.deps.setMenuMusic(!state.menuMusic); this.sync(); return;
      case 'prev-set': this.showSet(-1); return;
      case 'next-set': this.showSet(1); return;
      case 'cycle-diff': press(`diff-${cycle(DIFFICULTIES, state.difficulty, 1)}`); return;
      case 'more': case 'dancer': case 'source': case 'versus':
        if (this.sheet === name) this.closeSheet();
        else this.openSheet(name);
    }
  }

  private pickMode(next: Mode): void {
    press(next === 'youtube' ? 'mode-yt' : next === 'soundcloud' ? 'mode-sc' : 'mode-synth');
    if (next === 'synth') {
      this.closeSheet();
      press(`track-${this.deps.state().trackId}`);
    } else this.openSheet('source');
  }

  /** Picking a dancer brings up her songs. Picking her again opens her profile. */
  private pickDancer(id: CharacterId): void {
    const s = this.deps.state();
    if (id === s.character && (this.owner === id || s.mode !== 'synth')) {
      this.openSheet('dancer');
      return;
    }
    press(`char-${id}`);
    if (s.mode === 'synth' && trackMeta(this.deps.state().trackId).jacket !== id) press(`track-${songsOf(id)[0]}`);
  }

  /** Browse another dancer's songs without changing who is on stage. */
  private showSet(by: number): void {
    this.owner = cycle(CHARACTER_LIST, this.owner, by);
    this.sync();
  }

  /** The four pads and their keys: dancer, next song, previous song, dancer. */
  step(lane: number): void {
    if (this.phase === 'drop' || this.phase === 'play') return;
    if (this.sheet && this.sheet !== 'dancer') return;
    const s = this.deps.state();
    if (lane === 0 || lane === 3) {
      press(`char-${cycle(CHARACTER_LIST, s.character, lane === 0 ? -1 : 1)}`);
      const lead = this.deps.state().character;
      if (s.mode === 'synth') press(`track-${songsOf(lead)[0]}`);
      this.hitAfterPaint(`[data-who="${lead}"]`);
    } else if (!this.sheet && s.mode === 'synth') {
      press(`track-${cycle(TRACK_LIST, s.trackId, lane === 1 ? 1 : -1)}`);
      this.hitAfterPaint('.sm-song[aria-pressed="true"]');
    } else if (!this.sheet) {
      press(`${s.mode === 'youtube' ? 'yt' : 'sc'}-${lane === 1 ? 'next' : 'prev'}`);
    }
  }

  private hitAfterPaint(selector: string): void {
    requestAnimationFrame(() => {
      const el = this.root.querySelector(selector);
      if (el && this.phase === 'menu') this.hit(el);
    });
  }

  private hit(el: Element): void {
    const r = el.getBoundingClientRect();
    if (r.width < 2) return;
    this.popAt.set(el, performance.now());
    this.fx.burst(r.left + r.width / 2, r.top + r.height / 2, this.colorOf(el), 'perfect');
  }

  private onAnyClick = (event: MouseEvent): void => {
    const btn = (event.target as Element | null)?.closest?.('button, [role="button"]');
    if (!btn || btn.classList.contains('pad') || (btn as HTMLButtonElement).disabled) return;
    if (!event.isTrusted) return; // a menu button driving a hidden control
    const r = btn.getBoundingClientRect();
    const byKey = event.detail === 0;
    const big = r.width > 220 && !byKey;
    this.popAt.set(btn, performance.now());
    this.fx.burst(big ? event.clientX : r.left + r.width / 2, big ? event.clientY : r.top + r.height / 2, this.colorOf(btn), btn.id === 'sm-play' ? 'big' : 'perfect');
    const selector = btn instanceof HTMLElement && btn.dataset.song ? `[data-song="${btn.dataset.song}"]` : '';
    if (selector) {
      // The rows are rebuilt by the pick, so hand focus and the pop to the new one.
      setTimeout(() => {
        const row = this.root.querySelector<HTMLElement>(selector);
        if (!row) return;
        this.popAt.set(row, performance.now());
        if (byKey) row.focus({ preventScroll: true });
      });
    }
  };

  private colorOf(el: Element): string {
    const d = (el as HTMLElement).dataset;
    const s = this.deps.state();
    if (el.id === 'sm-play') return '#ffd23f';
    if (d.who) return MENU_COLORS[d.who as CharacterId][0];
    if (d.c) return paletteColors(s.visuals.lanePalette)[Number(d.c)] ?? '#2ee9ff';
    return MENU_COLORS[s.character][0];
  }

  // ---- sheets ------------------------------------------------------------------------------

  openSheet(name: Sheet): void {
    this.sheet = name;
    this.deps.app.dataset.sheet = name;
    byId('sm-sheet-title').textContent = SHEET_TITLE[name];
    this.sheetRoot.scrollTop = 0;
    byId('sm-sheet-close').focus({ preventScroll: true });
    this.sync();
  }

  closeSheet(): boolean {
    if (!this.sheet) return false;
    this.sheet = null;
    delete this.deps.app.dataset.sheet;
    this.sync();
    return true;
  }

  // ---- scene changes -----------------------------------------------------------------------

  /** Called before the page switches to play, while the buttons still have a place. */
  leave(now = performance.now()): void {
    if (this.phase === 'drop' || this.phase === 'play') return;
    this.layout();
    this.closeSheet();
    this.phase = 'drop';
    this.phaseAt = now;
    if (this.deps.covered()) this.items = [];
    for (const item of this.items) item.landed = false;
  }

  enter(now = performance.now()): void {
    if (this.phase === 'menu' || this.phase === 'rise') return;
    this.phase = 'rise';
    this.phaseAt = this.introAt = now;
    this.foot = 0;
    this.blank = false;
    this.sync();
  }

  /** 0 while the menu shows, 1 once the lanes are in. */
  boardDrop(now: number): number {
    const elapsed = now - this.phaseAt;
    if (this.still) return this.phase === 'menu' || this.phase === 'rise' ? 0 : 1;
    return boardAt(this.phase, elapsed);
  }

  /** Where the dancer stands: larger on the menu, easing to her place in play. */
  dancerSpot(now: number): { foot: number; size: number; mix: number } | null {
    if (this.phase === 'play') return null;
    const elapsed = now - this.phaseAt;
    const t = this.still ? 1 : easeOut(elapsed / 800);
    const mix = this.phase === 'drop' ? 1 - t : this.phase === 'rise' ? t : 1;
    if (mix < 0.002) return null;
    const [, y, w, h] = this.board;
    let foot = h * 0.74;
    let size = Math.min(h * 0.74, w * 1.1);
    if (h < 320) {
      // A phone on its side: she stands in the gap between the dancers and the songs.
      foot = h * 0.9;
      size = h * 0.86;
    } else if (!this.wide && this.listTop > y) {
      foot = this.listTop - y + 8;
      size = Math.min((foot - 46) * 1.1, w * 0.86);
    }
    if (!this.foot || this.still) {
      this.foot = foot;
      this.size = size;
    }
    this.foot += (foot - this.foot) * 0.14;
    this.size += (size - this.size) * 0.14;
    return { foot: this.foot, size: this.size, mix };
  }

  // ---- drawing -----------------------------------------------------------------------------

  private invalidate(): void {
    this.dirty = true;
  }

  private layout(): void {
    this.dirty = false;
    const rect = (el: Element): readonly [number, number, number, number] => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height];
    };
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    const pw = Math.floor(this.W * this.dpr);
    const ph = Math.floor(this.H * this.dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.board = rect(this.deps.stage);
    if (this.deps.app.dataset.screen !== 'menu') return;
    const [bx, by, bw, bh] = this.board;
    const shell = this.sheetRoot.parentElement!;
    const top = shell.getBoundingClientRect().top;
    shell.style.setProperty('--sm-top', `${by - top}px`);
    shell.style.setProperty('--sm-h', `${bh}px`);
    this.root.style.height = `${bh}px`;
    const list = this.deps.state().mode === 'synth' ? byId('sm-set') : byId('sm-ext');
    const hint = byId('sm-new');
    this.listTop = (hint.offsetWidth ? hint : list.offsetWidth ? list : this.list).getBoundingClientRect().top;
    this.items = [...this.root.querySelectorAll<HTMLButtonElement>('.n')]
      .filter((el) => el.offsetWidth > 0)
      .map((el, i) => {
        const r = rect(el);
        const mid = r[0] + r[2] / 2;
        return {
          el, r, i,
          color: this.colorOf(el),
          who: (el.dataset.who as CharacterId | undefined) ?? this.deps.state().character,
          song: Boolean(el.dataset.song),
          play: el.id === 'sm-play',
          side: mid < bx ? -1 : mid > bx + bw ? 1 : 0,
          landed: false,
        };
      });
    this.wide = this.items.some((item) => item.side !== 0);
    if (this.wide) for (const id of CHARACTER_LIST) this.bust(id);
  }

  private bust(id: CharacterId): HTMLImageElement {
    let img = this.busts.get(id);
    if (!img) {
      img = new Image();
      img.decoding = 'async';
      img.src = this.deps.resolveAsset(`ui/menu/bust-${id}.webp`);
      this.busts.set(id, img);
    }
    return img;
  }

  frame(now: number, dt: number): void {
    const elapsed = now - this.phaseAt;
    if (this.phase === 'rise' && elapsed > RISE_MS) this.phase = 'menu';
    if (this.phase === 'drop' && elapsed > SIDES_FADE_MS) this.phase = 'play';
    const { ctx } = this;
    if (this.phase === 'play') {
      if (!this.blank) ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.blank = true;
      return;
    }
    if (this.dirty) this.layout();
    const s = this.deps.state();
    const still = this.still;
    const beat = Math.max(0, this.deps.beat());
    const kick = still ? 0 : Math.exp(-(beat % 1) * 5);
    this.stepBars(dt, beat, still);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, this.W, this.H);
    const fade = this.phase === 'drop' ? 1 - easeOut(elapsed / SIDES_FADE_MS) : 1;
    this.drawSides(s.character, beat, still, fade);
    this.drawFloor(s.character, fade);
    const drop = this.phase === 'drop' ? clamp01(elapsed / DROP_MS) : 0;
    if (drop < 1 && !(still && this.phase === 'drop')) this.drawItems(now, drop, kick, still, s);
    ctx.globalAlpha = 1;
  }

  /** Real levels from the song that is playing; a slow idle wave when nothing is. */
  private stepBars(dt: number, beat: number, still: boolean): void {
    const live = still ? null : this.deps.levels(BARS);
    for (let i = 0; i < BARS; i++) {
      const target = live ? live[i] : 0.1 + 0.09 * Math.abs(Math.sin(i * 1.7 + (still ? 0 : beat * 0.45)));
      const rate = target > this.bars[i] ? 26 : 7;
      this.bars[i] += (target - this.bars[i]) * Math.min(1, dt * rate);
    }
  }

  private drawBars(x: number, w: number, bottom: number, height: number, c1: string, c2: string, alpha: number, flip: boolean): void {
    const g = this.ctx;
    const n = Math.max(6, Math.min(BARS, Math.floor(w / 22)));
    const step = w / n;
    for (let i = 0; i < n; i++) {
      const band = Math.floor(((flip ? n - 1 - i : i) / n) * BARS);
      const h = 4 + this.bars[band] * height;
      const color = i % 2 ? c1 : c2;
      g.fillStyle = color;
      g.globalAlpha = alpha;
      g.fillRect(x + i * step + 3, bottom - h, step - 6, h);
      g.globalAlpha = Math.min(1, alpha * 1.7);
      g.fillRect(x + i * step + 3, bottom - h - 5, step - 6, 2.5);
    }
  }

  /** The wavy grid and level bars beside the stage. */
  private drawSides(who: CharacterId, beat: number, still: boolean, fade: number): void {
    const [bx, , bw] = this.board;
    if (bx < 34 || fade < 0.01) return;
    const g = this.ctx;
    const { W, H } = this;
    const bass = (this.bars[0] + this.bars[1] + this.bars[2]) / 3;
    const mids = (this.bars[9] + this.bars[11] + this.bars[13]) / 3;
    const b = still ? 0 : beat;
    for (const right of [false, true]) {
      const x0 = right ? bx + bw + 8 : 0;
      const w = right ? W - x0 : bx - 8;
      const [c1, c2] = right ? [MENU_COLORS[who][1], MENU_COLORS[who][0]] : MENU_COLORS[who];
      g.save();
      g.beginPath();
      g.rect(x0, 0, w, H);
      g.clip();
      const inner = right ? x0 : x0 + w;
      const glow = g.createRadialGradient(inner, H * 0.5, 0, inner, H * 0.5, Math.max(w, H * 0.6));
      glow.addColorStop(0, `${c1}55`);
      glow.addColorStop(1, `${c1}00`);
      g.globalAlpha = fade * (0.8 + bass * 0.5);
      g.fillStyle = glow;
      g.fillRect(x0, 0, w, H);
      g.globalCompositeOperation = 'lighter';
      g.lineWidth = 1.6;
      const cell = 64;
      g.globalAlpha = fade * (0.3 + bass * 0.32);
      for (let i = 0; i * cell < w + cell; i++) {
        g.strokeStyle = i % 2 ? c1 : c2;
        g.beginPath();
        const base = right ? x0 + i * cell : x0 + w - i * cell;
        for (let y = 0; y <= H + 14; y += 14) g.lineTo(base + Math.sin(y * 0.013 + b * 0.5 + i) * (5 + 13 * bass), y);
        g.stroke();
      }
      for (let i = 1; i * cell < H; i++) {
        g.strokeStyle = i % 2 ? c2 : c1;
        g.beginPath();
        for (let x = 0; x <= w + 14; x += 14) g.lineTo(x0 + x, i * cell + Math.sin(x * 0.02 + b * 0.4 + i) * (5 + 9 * mids));
        g.stroke();
      }
      this.drawBars(x0, w, H, H * 0.36, c1, c2, 0.55 * fade, !right);
      g.restore();
    }
  }

  private drawFloor(who: CharacterId, fade: number): void {
    const g = this.ctx;
    const [x, y, w, h] = this.board;
    g.save();
    g.beginPath();
    g.roundRect(x, y, w, h, 22);
    g.clip();
    const top = y + h * 0.8;
    const floor = g.createLinearGradient(0, top, 0, y + h);
    floor.addColorStop(0, '#2c125000');
    floor.addColorStop(1, '#2c1250e8');
    g.globalAlpha = fade;
    g.fillStyle = floor;
    g.fillRect(x, top, w, h * 0.2);
    // No room beside the stage on a phone, so the level bars stand on its floor.
    if (x < 34) {
      g.globalCompositeOperation = 'lighter';
      this.drawBars(x, w, y + h, h * 0.2, MENU_COLORS[who][0], MENU_COLORS[who][1], 0.34 * fade, false);
      g.globalCompositeOperation = 'source-over';
    }
    g.globalAlpha = 0.6 * fade;
    g.lineWidth = 3;
    g.strokeStyle = '#ffe56a';
    g.beginPath();
    g.roundRect(x, y, w, h, 22);
    g.stroke();
    g.restore();
  }

  private drawItems(now: number, drop: number, kick: number, still: boolean, s: StageMenuState): void {
    const g = this.ctx;
    const [bx, by, , bh] = this.board;
    const hitY = by + Math.min(bh, this.deps.hitLine() || bh * 0.9);
    const colors = paletteColors(s.visuals.lanePalette);
    const covered = this.sheet !== null;
    g.save();
    for (const it of this.items) {
      if (covered && it.side === 0) continue;
      let [x, y, w, h] = it.r;
      const on = it.play || it.el.getAttribute('aria-pressed') === 'true';
      const intro = still ? 1 : clamp01((now - this.introAt - it.i * 24) / 360);
      let alpha = intro;
      if (it.side) x += it.side * (1 - easeOut(intro)) * 90;
      else y -= (1 - easeOut(intro)) * 90;
      if (drop && it.side) {
        const u = clamp01(drop * 2.4 - it.i * 0.05);
        x += it.side * u * u * (bx + 40);
        alpha = 1 - u * u;
      } else if (drop) {
        const u = clamp01(drop * 2.3 - ((hitY - y) / bh) * 0.5);
        y += u * u * (hitY - y - h / 2);
        alpha = 1 - Math.max(0, (u - 0.86) * 7);
        if (u > 0.86 && !it.landed) {
          it.landed = true;
          this.fx.burst(x + w / 2, hitY, it.color, 'great');
        }
      }
      if (alpha <= 0.01) continue;
      const popped = this.popAt.get(it.el);
      const pop = popped === undefined || still ? 0 : Math.max(0, 1 - (now - popped) / 260);
      const swell = (on && !drop ? kick * 1.5 : 0) + pop * 5;
      x -= swell; y -= swell; w += swell * 2; h += swell * 2;
      let fill: CanvasGradient | null = null;
      if (it.play) {
        fill = g.createLinearGradient(x, 0, x + w, 0);
        colors.forEach((c, i) => fill!.addColorStop(i / 3, c));
      }
      const hover = !drop && it.el.matches(':hover, :focus-visible');
      g.globalAlpha = alpha;
      this.noteBox(it.who, it.play ? '#ffd23f' : it.color, x, y, w, h, on ? 1 : Math.max(hover ? 0.28 : 0, pop), kick, fill, alpha);
      if (this.wide && it.el.dataset.who) this.face(it.who, x, y, w, h, on, alpha);
      if (it.song) {
        const nh = Math.min(h - 16, 46);
        const nw = this.wide ? 66 : 58;
        this.outline(s.character, x + 13, y + (h - nh) / 2, nw, nh);
        g.fillStyle = '#0a0716';
        g.globalAlpha = alpha * 0.75;
        g.fill();
        g.globalAlpha = alpha;
        g.strokeStyle = it.color;
        g.lineWidth = 2;
        g.stroke();
      }
      const shown = String(Math.round(intro * 100) / 100);
      if (it.el.style.opacity !== shown) it.el.style.opacity = shown;
    }
    g.restore();
  }

  /** One button, lit like the notes: an empty target at rest, a falling note when it is picked. */
  private noteBox(who: CharacterId, color: string, x: number, y: number, w: number, h: number, on: number, beat: number, fill: CanvasGradient | null, alpha: number): void {
    const g = this.ctx;
    const paint = fill ?? color;
    g.lineJoin = 'round';
    if (on > 0.3) {
      for (const [d, a] of [[9, 0.1], [5, 0.2]] as const) {
        this.outline(who, x - d, y - d, w + d * 2, h + d * 2);
        g.globalAlpha = alpha * (a + beat * 0.1);
        g.fillStyle = color;
        g.fill();
      }
    }
    this.outline(who, x, y, w, h);
    g.globalAlpha = alpha * 0.82;
    g.fillStyle = '#0a0716';
    g.fill();
    g.globalAlpha = alpha * (0.16 + on * 0.4);
    g.fillStyle = paint;
    g.fill();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = alpha * (0.25 + on * 0.25 + (on > 0.3 ? beat * 0.1 : 0));
    g.strokeStyle = paint;
    g.lineWidth = 7;
    g.stroke();
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = alpha;
    g.lineWidth = 2.6;
    g.stroke();
    if (on > 0.3) {
      this.outline(who, x + 4, y + 4, w - 8, h - 8);
      g.strokeStyle = '#ffffff';
      g.globalAlpha = alpha * 0.9;
      g.lineWidth = 1.5;
      g.stroke();
    }
  }

  private face(who: CharacterId, x: number, y: number, w: number, h: number, on: boolean, alpha: number): void {
    const img = this.bust(who);
    if (!img.complete || img.naturalWidth < 2) return;
    const g = this.ctx;
    g.save();
    this.outline(who, x + 6, y + 6, w - 12, h - 12);
    g.clip();
    const s = Math.max(w * 0.8, h * 1.06);
    g.globalAlpha = alpha * (on ? 1 : 0.8);
    g.drawImage(img, x + (w - s) / 2, y + h * 0.02, s, s);
    const shade = g.createLinearGradient(0, y + h * 0.5, 0, y + h);
    shade.addColorStop(0, '#0a071600');
    shade.addColorStop(0.75, '#0a0716e0');
    g.globalAlpha = alpha;
    g.fillStyle = shade;
    g.fillRect(x, y, w, h);
    g.restore();
  }

  /**
   * Small buttons use the game's own note path. Wide ones keep the same ends and crown at any width,
   * because stretching a heart or cat ears across a song row would flatten them.
   */
  private outline(who: CharacterId, x: number, y: number, w: number, h: number): void {
    const g = this.ctx;
    const style = this.deps.state().visuals.noteStyle;
    if (style === 'classic' || who === 'neon' || who === 'ginger' || w < h * (who === 'cherry' ? 2.7 : 2.1)) {
      traceNotePath(g, style, who, x, y, w, h);
      return;
    }
    const lines = (...points: Array<readonly [number, number]>): void => points.forEach(([px, py]) => g.lineTo(x + px, y + py));
    g.beginPath();
    if (who === 'cherry') {
      const m = x + w / 2;
      const d = 26;
      g.moveTo(m, y + h * 0.2);
      g.bezierCurveTo(m + d * 0.4, y + h * 0.02, m + d, y, m + d * 1.6, y);
      g.lineTo(x + w - h * 0.5, y);
      g.bezierCurveTo(x + w + 2, y, x + w + 2, y + h * 0.56, x + w - h * 0.34, y + h * 0.78);
      g.quadraticCurveTo(x + w - h * 0.7, y + h * 0.93, x + w - h * 1.2, y + h * 0.94);
      g.lineTo(m + 20, y + h * 0.94);
      g.lineTo(m, y + h * 1.06);
      g.lineTo(m - 20, y + h * 0.94);
      g.lineTo(x + h * 1.2, y + h * 0.94);
      g.quadraticCurveTo(x + h * 0.7, y + h * 0.93, x + h * 0.34, y + h * 0.78);
      g.bezierCurveTo(x - 2, y + h * 0.56, x - 2, y, x + h * 0.5, y);
      g.lineTo(m - d * 1.6, y);
      g.bezierCurveTo(m - d, y, m - d * 0.4, y + h * 0.02, m, y + h * 0.2);
    } else if (who === 'sage') {
      const r = 15;
      const t = 5;
      g.moveTo(x + r, y + t);
      lines([20, t], [27, -7], [44, t], [w - 44, t], [w - 27, -7], [w - 20, t], [w - r, t]);
      g.arcTo(x + w, y + t, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y + t, r);
      g.arcTo(x, y + t, x + r, y + t, r);
    } else if (who === 'cadence') {
      const n = Math.max(3, Math.round(w / 34));
      const s = w / n;
      const c = 11;
      g.moveTo(x, y + 7);
      for (let i = 0; i < n; i++) g.quadraticCurveTo(x + s * (i + 0.5), y - 6, x + s * (i + 1), y + 7);
      lines([w, h - c], [w - c, h], [c, h], [0, h - c]);
    } else {
      const n = Math.max(3, Math.round(w / 40));
      const s = w / n;
      const c = 9;
      g.moveTo(x, y + 8);
      for (let i = 0; i < n; i++) lines([s * (i + 0.5), -5], [s * (i + 1), 8]);
      lines([w, h - c], [w - c, h], [c, h], [0, h - c]);
    }
    g.closePath();
  }
}

