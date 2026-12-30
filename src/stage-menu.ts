import './stage-menu.css';
import { CHARACTER_LIST, characterMeta, type CharacterId } from './characters';
import { showLayer } from './layer';
import { MenuFx, type BurstKind } from './menu-fx';
import { cutFrame, drawBezel, drawFrame, drawHalo, drawWire, forgetPlates, traceFrame, type FrameKind, type FrameSpec, type Pulse } from './menu-frames';
import { laneColors, type VisualSettings } from './settings';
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
const SHOCK_MS = 1600;
/** Slower than this on average and the menu's lights take the next step in PACES. */
const SLOW_FRAME_MS = 20;
const PACE_FRAMES = 60;
/** Draw the lights every so many frames, at this share of full resolution. The dancer and stage never slow down. */
const PACES = [{ every: 1, sharp: 1 }, { every: 2, sharp: 1 }, { every: 2, sharp: 0.75 }] as const;
const DIFFICULTIES: readonly Difficulty[] = ['chill', 'normal', 'hard'];
const DIFF_NAME: Record<Difficulty, string> = { chill: 'Chill', normal: 'Normal', hard: 'Hard' };

export type Sheet = 'more' | 'dancer' | 'source' | 'versus';
const SHEET_TITLE: Record<Sheet, string> = { more: 'Menu', dancer: 'Dancer', source: 'Song', versus: 'Versus' };

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (t: number): number => 1 - (1 - clamp01(t)) ** 3;

/** The three songs that belong to one dancer. */
/** Rows of the player's own songs shown at once. The last row of the last page adds more. */
export const OWN_ROWS = 3;
export const ownPages = (songs: number): number => Math.floor(songs / OWN_ROWS) + 1;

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
  /** Ids of the songs the player added. */
  ownSongs: () => TrackId[];
  pickOwn: (track: TrackId) => void;
  openOwn: () => void;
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
  spec: FrameSpec;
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
  /** Everything that does not move while the menu rests, painted once under the moving lights. */
  private stillCanvas = byId<HTMLCanvasElement>('sm-still');
  private stillKey = '';
  private stillItems = new Set<Item>();
  private layouts = 0;
  private root = byId('sm');
  private list = byId('sm-list');
  private items: Item[] = [];
  /** Whose songs are listed: a dancer's, or a page of the player's own. */
  private owner: CharacterId | number = 'neon';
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
  private peaks = new Float32Array(BARS);
  private levels = new Float32Array(BARS / 2);
  private pulse: Pulse = { beat: 0, kick: 0, levels: this.levels, still: false, dpr: 1, style: 'character' };
  private shocks: Array<{ x: number; y: number; at: number; force: number }> = [];
  private bar = -1;
  private pace = 0;
  private tick = 0;
  private slowMs = 0;
  private slowFrames = 0;
  /** Average frame before the last step down. -1 once a step has proved useless. */
  private triedAt = 0;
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
    const own = this.deps.ownSongs();
    if (typeof this.owner === 'number') this.owner = Math.min(this.owner, ownPages(own.length) - 1);
    if (s.trackId !== this.shownTrack) {
      this.shownTrack = s.trackId;
      const mine = own.indexOf(s.trackId);
      this.owner = mine >= 0 ? Math.floor(mine / OWN_ROWS) : trackMeta(s.trackId).jacket;
    }
    this.root.dataset.who = s.character;
    this.root.dataset.mode = s.mode;
    for (const btn of this.root.querySelectorAll<HTMLElement>('[data-who].n')) btn.setAttribute('aria-pressed', String(btn.dataset.who === s.character));
    for (const btn of this.root.querySelectorAll<HTMLElement>('[data-mode-tab]')) btn.setAttribute('aria-pressed', String(btn.dataset.modeTab === s.mode));
    for (const btn of this.root.querySelectorAll<HTMLElement>('[data-diff-pick]')) btn.setAttribute('aria-pressed', String(btn.dataset.diffPick === s.difficulty));

    byId('sm-set-name').textContent = typeof this.owner === 'number' ? 'Your songs' : `${characterMeta(this.owner).name}’s songs`;
    this.list.innerHTML = '';
    const listed = typeof this.owner === 'number' ? own.slice(this.owner * OWN_ROWS, (this.owner + 1) * OWN_ROWS) : songsOf(this.owner);
    listed.forEach((id, i) => {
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
    if (typeof this.owner === 'number' && listed.length < OWN_ROWS) {
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'n sm-song';
      add.dataset.song = 'add';
      add.dataset.c = '1';
      add.innerHTML = `<em>+</em><span><strong>${own.length ? 'Add or change songs' : 'Add your music'}</strong><small>Files from this device</small></span>`;
      this.list.append(add);
    }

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
    else if (d.song === 'add') this.act('own');
    else if (d.song) this.pickSong(d.song as TrackId);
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
      case 'look':
        press('visuals-btn');
        document.querySelector('.visuals-body')?.scrollTo(0, 0);
        document.querySelector('.visuals-card')?.scrollTo(0, 0);
        return;
      case 'own': this.closeSheet(); this.deps.openOwn(); return;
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

  private pickSong(id: TrackId): void {
    if (this.deps.ownSongs().includes(id)) this.deps.pickOwn(id);
    else press(`track-${id}`);
  }

  private pickMode(next: Mode): void {
    press(next === 'youtube' ? 'mode-yt' : next === 'soundcloud' ? 'mode-sc' : 'mode-synth');
    if (next === 'synth') {
      this.closeSheet();
      this.pickSong(this.deps.state().trackId);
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
    if (s.mode === 'synth' && (this.owner !== id || trackMeta(this.deps.state().trackId).jacket !== id)) press(`track-${songsOf(id)[0]}`);
  }

  /** Browse another dancer's songs without changing who is on stage. */
  private showSet(by: number): void {
    const pages = Array.from({ length: ownPages(this.deps.ownSongs().length) }, (_, i) => i);
    this.owner = cycle<CharacterId | number>([...CHARACTER_LIST, ...pages], this.owner, by);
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
      const own = this.deps.ownSongs();
      this.pickSong(cycle(own.includes(s.trackId) ? own : TRACK_LIST, s.trackId, lane === 1 ? 1 : -1));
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

  /** The hit burst, plus a ripple through the grid. */
  private burst(x: number, y: number, color: string, kind: BurstKind): void {
    this.fx.burst(x, y, color, kind);
    this.shock(x, y, 1.3);
  }

  private shock(x: number, y: number, force: number): void {
    if (this.phase === 'play' || this.still) return;
    this.shocks = [...this.shocks.slice(-3), { x, y, force, at: performance.now() }];
  }

  private hit(el: Element): void {
    const r = el.getBoundingClientRect();
    if (r.width < 2) return;
    this.popAt.set(el, performance.now());
    this.burst(r.left + r.width / 2, r.top + r.height / 2, this.colorOf(el), 'perfect');
  }

  private onAnyClick = (event: MouseEvent): void => {
    const btn = (event.target as Element | null)?.closest?.('button, [role="button"]');
    if (!btn || btn.classList.contains('pad') || (btn as HTMLButtonElement).disabled) return;
    if (!event.isTrusted) return; // a menu button driving a hidden control
    const r = btn.getBoundingClientRect();
    const byKey = event.detail === 0;
    const big = r.width > 220 && !byKey;
    this.popAt.set(btn, performance.now());
    this.burst(big ? event.clientX : r.left + r.width / 2, big ? event.clientY : r.top + r.height / 2, this.colorOf(btn), btn.id === 'sm-play' ? 'big' : 'perfect');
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
    if (d.c) return laneColors(s.visuals)[Number(d.c)] ?? '#2ee9ff';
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
    this.layouts += 1;
    const rect = (el: Element): readonly [number, number, number, number] => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height];
    };
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1) * PACES[this.pace].sharp);
    this.dpr = dpr;
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    const pw = Math.floor(this.W * this.dpr);
    const ph = Math.floor(this.H * this.dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      forgetPlates();
      this.canvas.width = this.stillCanvas.width = pw;
      this.canvas.height = this.stillCanvas.height = ph;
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
    const { character, visuals } = this.deps.state();
    const lanes = laneColors(visuals);
    this.items = [...this.root.querySelectorAll<HTMLButtonElement>('.n')]
      .filter((el) => el.offsetWidth > 0)
      .map((el, i) => {
        const r = rect(el);
        const mid = r[0] + r[2] / 2;
        const who = (el.dataset.who as CharacterId | undefined) ?? character;
        const kind: FrameKind = el.dataset.who ? 'cast' : el.dataset.song ? 'song' : el.id === 'sm-play' ? 'play' : el.id === 'sm-tour' ? 'tour' : 'small';
        const color = this.colorOf(el);
        return {
          el, r, i, color, who,
          spec: { who, kind, color, color2: MENU_COLORS[who][1], lanes },
          song: Boolean(el.dataset.song),
          play: el.id === 'sm-play',
          side: mid < bx ? -1 : mid > bx + bw ? 1 : 0,
          landed: false,
        };
      });
    this.wide = this.items.some((item) => item.side !== 0);
    for (const id of CHARACTER_LIST) this.bust(id);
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
      showLayer(this.canvas, false);
      showLayer(this.stillCanvas, false);
      return;
    }
    showLayer(this.canvas, true);
    if (this.dirty) this.layout();
    const s = this.deps.state();
    const still = this.still;
    const beat = Math.max(0, this.deps.beat());
    this.stepBars(dt, beat, still);
    this.keepPace(dt);
    this.tick += 1;
    const rests = this.phase === 'menu' && !this.dirty;
    const kick = still ? 0 : Math.exp(-(beat % 1) * 5);
    this.pulse = { beat, kick, levels: this.levels, still: still || s.visuals.focusMode, dpr: this.dpr, style: s.visuals.noteStyle };
    this.shocks = this.shocks.filter((q) => now - q.at < SHOCK_MS);
    if (this.phase === 'menu' && Math.floor(beat / 4) !== this.bar) {
      this.bar = Math.floor(beat / 4);
      const [bx, by, bw, bh] = this.board;
      this.shock(bx + bw / 2, by + bh / 2, 0.8);
    }
    if (rests && this.tick % PACES[this.pace].every) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, this.W, this.H);
    const fade = this.phase === 'drop' ? 1 - easeOut(elapsed / SIDES_FADE_MS) : 1;
    this.paintStill(now, s, still);
    this.drawSides(s.character, now, fade);
    if (this.wide) this.drawWires(s.character, fade);
    this.drawFloor(s.character, fade);
    if (!this.wide) this.drawWires(s.character, fade);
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
      this.peaks[i] = Math.max(this.bars[i], this.peaks[i] - dt * 0.45);
    }
    for (let i = 0; i < this.levels.length; i++) this.levels[i] = Math.min(1, Math.max(this.bars[i * 2], this.bars[i * 2 + 1]));
  }

  /** On a device that cannot keep up, refresh the button lights less often, then a little less sharply. */
  private keepPace(dt: number): void {
    if (this.phase !== 'menu') {
      this.slowMs = this.slowFrames = 0;
      return;
    }
    this.slowMs += dt * 1000;
    if (++this.slowFrames < PACE_FRAMES) return;
    const average = this.slowMs / this.slowFrames;
    this.slowMs = this.slowFrames = 0;
    if (this.triedAt > 0 && average > this.triedAt * 0.95) {
      // It did not help: something else sets the pace, such as a phone's 30 fps power saving.
      this.setPace(this.pace - 1);
      this.triedAt = -1;
      return;
    }
    if (this.triedAt < 0) return;
    this.triedAt = 0;
    if (average > SLOW_FRAME_MS && this.pace < PACES.length - 1) {
      this.triedAt = average;
      this.setPace(this.pace + 1);
    }
  }

  private setPace(pace: number): void {
    if (PACES[pace].sharp !== PACES[this.pace].sharp) this.invalidate();
    this.pace = pace;
  }

  /** The dancer stands in front of this, so the stage renderer calls it just before she is drawn. */
  drawBehindDancer(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, mix: number): void {
    const [c1, c2] = MENU_COLORS[this.deps.state().character];
    ctx.save();
    ctx.globalAlpha = mix;
    drawHalo(ctx, x, y - size * 0.5, size * 0.36, c1, c2, this.pulse);
    ctx.restore();
  }

  /** A live wire from the picked dancer to the picked song. Beside the stage it runs through the border. */
  private drawWires(who: CharacterId, fade: number): void {
    if (this.phase !== 'menu' || fade < 0.01 || this.sheet !== null || this.H < 500) return;
    const pressed = (it: Item): boolean => it.el.getAttribute('aria-pressed') === 'true';
    const cast = this.items.find((it) => it.spec.kind === 'cast' && it.who === who);
    const song = this.items.find((it) => it.song && pressed(it));
    if (!cast || !song) return;
    const [bx, by, bw, bh] = this.board;
    const [c1, c2] = MENU_COLORS[who];
    const [cx, cy, cw, ch] = cast.r;
    const [sx, sy, sw, sh] = song.r;
    if (!this.wide) {
      const x = cx < bx + bw / 2 ? cx + cw + 11 : cx - 11;
      drawWire(this.ctx, [[cx < x ? cx + cw : cx, cy + ch / 2], [x, cy + ch / 2], [x, sy + 6]], c1, this.pulse);
      return;
    }
    const mid = by + bh / 2;
    const right = (cx + bx + bw) / 2;
    const left = (sx + sw + bx) / 2;
    drawWire(this.ctx, [[cx, cy + ch / 2], [right, cy + ch / 2], [right, mid], [bx + bw, mid]], c1, this.pulse);
    drawWire(this.ctx, [[sx + sw, sy + sh / 2], [left, sy + sh / 2], [left, mid], [bx, mid]], c2, this.pulse);
  }

  private drawBars(x: number, w: number, bottom: number, height: number, c1: string, c2: string, alpha: number, flip: boolean): void {
    const g = this.ctx;
    const n = Math.max(6, Math.min(BARS, Math.floor(w / 22)));
    const step = w / n;
    const odd = new Path2D();
    const even = new Path2D();
    const caps = new Path2D();
    for (let i = 0; i < n; i++) {
      const band = Math.floor(((flip ? n - 1 - i : i) / n) * BARS);
      const h = 8 + this.bars[band] * height;
      const lit = i % 2 ? odd : even;
      for (let y = 0; y < h; y += 11) lit.rect(x + i * step + 3, bottom - y - 8, step - 6, 8);
      caps.rect(x + i * step + 3, bottom - this.peaks[band] * height - 16, step - 6, 2.5);
    }
    // Segments never overlap, so each color is one fill instead of hundreds.
    g.globalAlpha = alpha;
    g.fillStyle = c1;
    g.fill(odd);
    g.fillStyle = c2;
    g.fill(even);
    g.fillStyle = '#ffffff';
    g.globalAlpha = Math.min(1, alpha * 1.4);
    g.fill(caps);
  }

  /** The wavy grid and level bars beside the stage. */
  private drawSides(who: CharacterId, now: number, fade: number): void {
    const [bx, , bw] = this.board;
    if (bx < 34 || fade < 0.01) return;
    const g = this.ctx;
    const { W, H } = this;
    const bass = (this.bars[0] + this.bars[1] + this.bars[2]) / 3;
    const mids = (this.bars[9] + this.bars[11] + this.bars[13]) / 3;
    const b = this.pulse.still ? 0 : this.pulse.beat;
    const put = (x: number, y: number): void => {
      const [dx, dy] = this.push(x, y, now);
      g.lineTo(x + dx, y + dy);
    };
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
      const cell = 64;
      const columnX = (i: number, y: number): number => (right ? x0 + i * cell : x0 + w - i * cell) + Math.sin(y * 0.013 + b * 0.5 + i) * (5 + 13 * bass);
      const rowY = (i: number, x: number): number => i * cell + Math.sin((x - x0) * 0.02 + b * 0.4 + i) * (5 + 9 * mids);
      // A wide soft line under a thin bright one.
      for (const [width, alpha] of [[6, 0.1 + bass * 0.1], [1.6, 0.36 + bass * 0.3]] as const) {
        g.lineWidth = width;
        g.globalAlpha = fade * alpha;
        for (let i = 0; i * cell < w + cell; i++) {
          g.strokeStyle = i % 2 ? c1 : c2;
          g.beginPath();
          for (let y = 0; y <= H + 14; y += 14) put(columnX(i, y), y);
          g.stroke();
        }
        for (let i = 1; i * cell < H; i++) {
          g.strokeStyle = i % 2 ? c2 : c1;
          g.beginPath();
          for (let x = 0; x <= w + 14; x += 14) put(x0 + x, rowY(i, x0 + x));
          g.stroke();
        }
      }
      g.fillStyle = '#ffffff';
      const dots = Array.from(this.levels, () => new Path2D());
      for (let i = 0; i * cell < w + cell; i++) {
        for (let j = 1; j * cell < H; j++) {
          const at = (i * 3 + j) % this.levels.length;
          const v = this.levels[at];
          const x = columnX(i, j * cell);
          const y = rowY(j, x);
          const [dx, dy] = this.push(x, y, now);
          const r = 1.4 + v * 1.8;
          dots[at].moveTo(x + dx + r, y + dy);
          dots[at].arc(x + dx, y + dy, r, 0, Math.PI * 2);
        }
      }
      dots.forEach((dot, i) => {
        g.globalAlpha = fade * (0.25 + this.levels[i] * 0.75);
        g.fill(dot);
      });
      this.drawBars(x0, w, H, H * 0.36, c1, c2, 0.55 * fade, !right);
      g.restore();
    }
  }

  /** How far the ripples move a point of the grid. */
  private push(x: number, y: number, now: number): readonly [number, number] {
    let dx = 0;
    let dy = 0;
    for (const q of this.shocks) {
      const age = (now - q.at) / 1000;
      const px = x - q.x;
      const py = y - q.y;
      const d = Math.hypot(px, py) || 1;
      const off = d - age * 620;
      if (Math.abs(off) > 90) continue;
      const m = q.force * 26 * (1 - (age * 1000) / SHOCK_MS) * Math.cos((off / 90) * (Math.PI / 2));
      dx += (px / d) * m;
      dy += (py / d) * m;
    }
    return [dx, dy];
  }

  private drawFloor(who: CharacterId, fade: number): void {
    const g = this.ctx;
    const [x, y, w, h] = this.board;
    const painted = this.stillKey !== '';
    g.save();
    g.beginPath();
    if (painted) g.rect(x + 9, y + 9, w - 18, h - 18); // inside the border, which is on the layer below
    else g.roundRect(x, y, w, h, 22);
    g.clip();
    g.globalAlpha = fade;
    if (!painted) this.floorShade(g);
    // No room beside the stage on a phone, so the level bars stand on its floor.
    if (x < 34) {
      g.globalCompositeOperation = 'lighter';
      this.drawBars(x, w, y + h, h * 0.2, MENU_COLORS[who][0], MENU_COLORS[who][1], 0.34 * fade, false);
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
    g.globalAlpha = fade;
    if (!this.sheet) drawBezel(g, x, y, w, h, who, MENU_COLORS[who][0], MENU_COLORS[who][1], this.pulse, painted ? 'live' : 'all');
    g.globalAlpha = 1;
  }

  private floorShade(g: CanvasRenderingContext2D): void {
    const [x, y, w, h] = this.board;
    const top = y + h * 0.8;
    const floor = g.createLinearGradient(0, top, 0, y + h);
    floor.addColorStop(0, '#2c125000');
    floor.addColorStop(1, '#2c1250e8');
    g.fillStyle = floor;
    g.fillRect(x, top, w, h * 0.2);
  }

  private touched(it: Item): boolean {
    return it.el.matches(':hover, :focus-visible');
  }

  /**
   * Once the buttons have settled, the frames nobody is touching, their portraits and the stage border
   * go on a canvas of their own, repainted only when one of them changes. Phones could not redraw
   * all of that metal every frame.
   */
  private paintStill(now: number, s: StageMenuState, still: boolean): void {
    const settled = this.phase === 'menu' && now - this.introAt > this.items.length * 24 + 400;
    showLayer(this.stillCanvas, settled);
    this.stillItems.clear();
    if (!settled) {
      this.stillKey = '';
      return;
    }
    const covered = this.sheet !== null;
    let key = `${this.layouts}|${covered}|${s.character}|${s.visuals.noteStyle}|`;
    for (const it of this.items) {
      const popped = this.popAt.get(it.el);
      const rests = !it.play && it.el.getAttribute('aria-pressed') !== 'true' && (still || popped === undefined || now - popped > 260) && !this.touched(it);
      if (rests) this.stillItems.add(it);
      key += rests ? (it.spec.kind === 'cast' && this.bust(it.who).complete ? 'b' : '1') : '0';
    }
    if (key === this.stillKey) return;
    this.stillKey = key;
    const g = this.stillCanvas.getContext('2d')!;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, this.W, this.H);
    const [x, y, w, h] = this.board;
    g.save();
    g.beginPath();
    g.roundRect(x, y, w, h, 22);
    g.clip();
    this.floorShade(g);
    g.restore();
    if (!covered) drawBezel(g, x, y, w, h, s.character, MENU_COLORS[s.character][0], MENU_COLORS[s.character][1], this.pulse, 'still');
    for (const it of this.stillItems) {
      if (covered && it.side === 0) continue;
      const [ix, iy, iw, ih] = it.r;
      drawFrame(g, it.spec, ix, iy, iw, ih, { on: false, lit: 0, bust: it.spec.kind === 'cast' ? this.bust(it.who) : null }, this.pulse, 'still');
      if (it.song) this.songChip(g, it, ix, iy, ih, s, 1);
      if (it.el.style.opacity !== '1') it.el.style.opacity = '1';
    }
  }

  /** The dark plate behind a song's tempo. */
  private songChip(g: CanvasRenderingContext2D, it: Item, x: number, y: number, h: number, s: StageMenuState, alpha: number): void {
    const nh = Math.min(h - 16, 46);
    const nw = this.wide ? 66 : 58;
    traceFrame(g, s.visuals.noteStyle, s.character, x + 13, y + (h - nh) / 2, nw, nh);
    g.fillStyle = '#0a0716';
    g.globalAlpha = alpha * 0.75;
    g.fill();
    g.globalAlpha = alpha;
    g.strokeStyle = it.color;
    g.lineWidth = 2;
    g.stroke();
  }

  private drawItems(now: number, drop: number, kick: number, still: boolean, s: StageMenuState): void {
    const g = this.ctx;
    const [bx, by, , bh] = this.board;
    const hitY = by + Math.min(bh, this.deps.hitLine() || bh * 0.9);
    const covered = this.sheet !== null;
    for (const it of this.stillItems) if (!covered || it.side) cutFrame(g, s.visuals.noteStyle, it.spec, ...it.r);
    g.save();
    for (const it of this.items) {
      if (covered && it.side === 0) continue;
      let [x, y, w, h] = it.r;
      if (this.stillItems.has(it)) {
        g.globalAlpha = 1;
        drawFrame(g, it.spec, x, y, w, h, { on: false, lit: 0, bust: null }, this.pulse, 'live');
        continue;
      }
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
          this.burst(x + w / 2, hitY, it.color, 'great');
        }
      }
      if (alpha <= 0.01) continue;
      const popped = this.popAt.get(it.el);
      const pop = popped === undefined || still ? 0 : Math.max(0, 1 - (now - popped) / 260);
      const swell = (on && !drop ? kick * 1.5 : 0) + pop * 5;
      x -= swell; y -= swell; w += swell * 2; h += swell * 2;
      const hover = !drop && this.touched(it);
      g.globalAlpha = alpha;
      drawFrame(g, it.spec, x, y, w, h, { on, lit: Math.max(hover ? 0.7 : 0, pop), bust: it.spec.kind === 'cast' ? this.bust(it.who) : null, rest: [it.r[2], it.r[3]] }, this.pulse);
      if (it.song) this.songChip(g, it, x, y, h, s, alpha);
      const shown = String(Math.round(intro * 100) / 100);
      if (it.el.style.opacity !== shown) it.el.style.opacity = shown;
    }
    g.restore();
  }
}
