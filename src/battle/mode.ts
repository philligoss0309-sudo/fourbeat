/**
 * Battle mode: the match on phones and desktops, and the setup and results of a match against the computer.
 * Online, the lobby and results are the online screens' (`src/online/`), and this only plays the match.
 * The rules are in `rules.ts`, what an attack looks like on a board is in `act.ts`.
 */
import './battle.css';
import type { Scene } from '../stage/backdrop';
import type { BattleWire, PlayerStats } from '../online/protocol';
import { characterMeta, versionedAsset, victoryFrameSrcs, LOSS_VERSION, type CharacterId } from '../dancers/characters';
import { chordCountForLane } from '../dancers/dancer';
import { StickSwipes, KeyRoll, SWIPE_KEYS, SwipeTracker, type Move } from '../rules/swipes';
import { accuracyOf, judgedCount } from '../rules/grade';
import { padButtonNames, shake, type InputDevice } from '../rules/haptics';
import { slideLane } from '../rules/input';
import { reducedMotion } from '../stage/motion';
import { COLORS } from '../online/view';
import { sideRenderer, type SplitChart } from '../local/split';
import { laneColors, type VisualSettings } from '../rules/settings';
import { dialogueBustSrc } from '../dancers/story-dialogue';
import { live } from '../tour/neon/cast';
import { drawFoe } from '../tour/neon/takes';
import { trackMeta } from '../songs/tracks';
import { DIFFICULTIES, type Difficulty, type Flick, type JudgementName } from '../rules/types';
import { formatKeyLabel, laneForStageX, normalizeKeyToken } from '../versions/v11';
import { GAMEPAD_LANE_BUTTONS } from '../versions/v12';
import type { Renderer } from '../stage/render';
import { ACID, BattleAct, DOWN_KEY, RED } from './act';
import { readNews, type BattleNews } from './link';
import { ATTACKS, ATTACK_LIST, BAREFOOT, Battle, RIVAL, THROW, YOU, other, type AttackId, type BattleEvent, type Seat, type Throw } from './rules';

export interface BattleHost {
  character(): CharacterId;
  difficulty(): Difficulty;
  /** Loads the battle's song and chart with assists, ghost and duo off. */
  prepare(trackId: string, difficulty: Difficulty): Promise<SplitChart>;
  /** Starts the song this many seconds in. */
  play(from: number): void;
  time(): number;
  pause(): void;
  resume(): void;
  /** Online only: the song goes on without a screen that slept, and this catches up. */
  seek(time: number): void;
  wake(): Promise<void>;
  /** Seconds `time` runs ahead of the song itself, from the player's timing setting. */
  offset(): number;
  hit(name: JudgementName, lane: number, empty: boolean): void;
  flick(flick: Flick, chain: number): void;
  cue(name: 'pick' | 'launch' | 'tick' | 'block' | 'land', step?: number): void;
  visuals(): VisualSettings;
  songOver(): void;
  restore(): void;
  callout(id: CharacterId, result: 'win' | 'loss', delayMs: number): void;
  stopCallout(): void;
  names(ids: CharacterId[]): void;
  leaveRoom(): void;
}

/** A battle against a person, as the online screens set it up. */
export interface OnlineBattle {
  level: Difficulty;
  you: CharacterId;
  rival: CharacterId;
  rivalName: string;
  /** This player has the first turn. */
  first: boolean;
  /** When the match began or was due to begin, on the page's clock, so a slow start doesn't put this player behind. */
  since: number;
  send(events: BattleWire[]): void;
  /** This player's match is over. */
  over(): void;
  leave(): void;
}

type Phase = 'closed' | 'setup' | 'loading' | 'play' | 'paused' | 'results' | 'waiting';
type Pad = { connected: boolean; id?: string; index?: number; axes?: readonly number[]; buttons: readonly { pressed: boolean; value?: number }[] };

/** Move keys, in their physical places. B sits under the hands, below the lanes. */
const MOVE_KEYS: Readonly<Record<string, Move>> = { ...SWIPE_KEYS, KeyB: 'down' };
const MOVE_LABEL: Readonly<Record<Move, string>> = { left: 'A', up: 'Space', down: DOWN_KEY, right: ';' };
const LEVEL_NAME: Record<Difficulty, string> = { chill: 'Chill', normal: 'Normal', hard: 'Hard', expert: 'Expert' };
const LOSS_TIMING = [800, 800, 900, 1100, 900, 1800];
const STAGE_FADE = 11;
/** Online, a song this far from where it should be, in seconds, is put right. */
const DRIFT = 0.4;
/** The relay takes at most this many events in one message. */
const EVENTS_PER_MESSAGE = 32;

const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));
const nameOf = (id: CharacterId): string => characterMeta(id).name;
const num = (n: number): string => Math.round(n).toLocaleString('en-US');
/** The rival is the dancer whose song it is, unless that is you. */
export const rivalFor = (you: CharacterId): CharacterId => (you === 'sage' ? 'neon' : 'sage');

const arrowSvg = (move: Move): string => {
  const turn = { up: 0, right: 90, down: 180, left: 270 }[move];
  return `<svg viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${turn}deg)"><path d="M12 20V5M5.5 11.5 12 5l6.5 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
};

interface Board {
  seat: Seat;
  who: CharacterId;
  el: HTMLElement;
  tilt: HTMLElement;
  canvas: HTMLCanvasElement;
  judge: HTMLElement;
  pads: HTMLElement[];
  renderer: Renderer;
  act: BattleAct;
  pressed: boolean[];
  shownAt: number;
  missAt: number;
  judgeUntil: number;
  chain: number;
  alpha: number;
}
interface Finger { x: number; y: number; lane: number | null; tracker: SwipeTracker }
type Fx =
  | { kind: 'dot'; at: number; len: number; color: string; x: number; y: number; vx: number; vy: number }
  | { kind: 'arc'; at: number; len: number; color: string; from: readonly [number, number]; to: readonly [number, number]; foe?: string };

export class BattleMode {
  phase: Phase = 'closed';
  readonly root = document.createElement('div');
  private level: Difficulty = 'normal';
  private who: [CharacterId, CharacterId] = ['neon', 'sage'];
  private chart: SplitChart | null = null;
  private battle: Battle | null = null;
  private boards: Board[] = [];
  private session = 0;
  private raf = 0;
  private lastNow = 0;
  private timers: number[] = [];
  private fx: Fx[] = [];
  private jolt = 0;
  private camera = 0;
  private sayUntil = 0;
  private beat = 0;
  /** One board at a time, and the view slides between them. */
  private single = false;
  private size = { w: 0, h: 0, board: 0, gap: 24 };
  private device: InputDevice = 'keys';
  private readonly fingers = new Map<number, Finger>();
  private readonly keys = [false, false, false, false];
  private readonly padLanes = [false, false, false, false];
  private roll = new KeyRoll();
  private sticks = new StickSwipes();
  private padStart = true;
  private online: OnlineBattle | null = null;
  private outbox: BattleNews[] = [];
  /** Online: when the song passed which point, by the clock on the wall. */
  private anchor = { wall: 0, time: 0 };
  private driftSince = 0;
  private rivalGoneAt = 0;

  constructor(private readonly host: BattleHost) {
    this.root.id = 'battle-root';
    this.root.hidden = true;
    document.body.append(this.root);
    this.root.addEventListener('click', this.onClick);
    this.root.addEventListener('pointerdown', this.onPointerDown);
    this.root.addEventListener('contextmenu', (e) => { if (this.phase === 'play') e.preventDefault(); });
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onKey, true);
    window.addEventListener('keyup', this.onKey, true);
    window.addEventListener('blur', () => this.release());
    window.addEventListener('resize', () => this.layout());
    document.addEventListener('visibilitychange', () => {
      if (this.online) {
        if (!document.hidden && this.phase === 'play') void this.host.wake().then(() => this.keepTime(performance.now(), true));
      } else if (document.hidden && this.phase === 'play') this.setPaused(true);
    });
  }

  get active(): boolean {
    return this.phase !== 'closed';
  }
  /** Setup, loading, pause, results and the question about leaving take the menu's controller focus. */
  /** From the loading page to the results: the game's own stage is out of sight and can rest. */
  get playing(): boolean {
    return this.phase !== 'closed' && this.phase !== 'setup';
  }
  get inMatch(): boolean {
    return this.phase === 'play' && !(this.online && this.root.querySelector('.bt-paused'));
  }
  get betweenSongs(): boolean {
    return this.phase === 'setup' || this.phase === 'loading' || this.phase === 'results';
  }
  get scene(): Scene | null {
    if (!this.betweenSongs) return null;
    const lost = this.phase === 'results' && this.battle?.winner === RIVAL;
    const [a, b] = this.who;
    return { root: this.root, who: lost ? b : a, other: lost ? a : b, venue: b, board: null, wide: true };
  }

  /** Read-only view for scripted checks. */
  get snapshot() {
    return { phase: this.phase, beat: this.beat, camera: this.camera, single: this.single, battle: this.battle };
  }

  open(): void {
    const you = this.host.character();
    this.who = [you, rivalFor(you)];
    this.level = this.host.difficulty();
    this.showSetup();
  }

  // ---------- screens ----------

  private showSetup(note = ''): void {
    this.phase = 'setup';
    this.root.hidden = false;
    const [you, rival] = this.who;
    const face = (id: CharacterId, label: string): string => `<figure style="--c:${COLORS[id]}"><img alt="" src="${dialogueBustSrc(id)}"><figcaption><b>${nameOf(id)}</b><small>${label}</small></figcaption></figure>`;
    this.root.innerHTML = `<div class="bt-page"><header><h2>Battle</h2><p>${trackMeta(BAREFOOT.trackId).title}, against the computer</p></header>
      <div class="bt-faces">${face(you, 'You')}<strong>VS</strong>${face(rival, 'Computer')}</div>
      <ol><li><b>Trade</b><span>Play two bars, then swipe the board over. ${nameOf(rival)} answers.</span></li>
      <li><b>Throw</b><span>When the drums stop, swipe to pick an attack. Swipe the same way as one comes in to block it.</span></li>
      <li><b>Drop</b><span>You both play, with whatever got through.</span></li></ol>
      <ul class="bt-attacks">${ATTACK_LIST.map((id) => `<li>${arrowSvg(ATTACKS[id].move)}<span><b>${ATTACKS[id].name}</b><small>${ATTACKS[id].what}</small></span></li>`).join('')}</ul>
      <div class="bt-levels" role="group" aria-label="Difficulty">${DIFFICULTIES.map((d) => `<button type="button" data-act="level:${d}" data-frame="small" aria-pressed="${d === this.level}">${LEVEL_NAME[d]}</button>`).join('')}</div>
      <p class="bt-note" role="alert">${note}</p>
      <div class="bt-row"><button type="button" class="bt-main" data-act="start" data-frame="play">Start</button><button type="button" data-act="menu" data-frame="small">Back to menu</button></div>
      <p class="bt-help bt-mouse">Lanes ${this.laneLabels().join(' ')}. Swipes: ${(['left', 'up', 'down', 'right'] as const).map((m) => `${MOVE_LABEL[m]} ${m}`).join(', ')}.</p></div>`;
  }

  private onClick = (e: Event): void => {
    const act = (e.target as Element).closest<HTMLElement>('[data-act]')?.dataset.act;
    if (!act) return;
    if (act.startsWith('level:')) {
      this.level = act.slice(6) as Difficulty;
      for (const el of this.root.querySelectorAll<HTMLElement>('[data-act^="level:"]')) el.setAttribute('aria-pressed', String(el.dataset.act === act));
    } else if (act === 'start') void this.start();
    else if (act === 'menu') this.close();
    else if (act === 'pause') this.setPaused(true);
    else if (act === 'resume') this.setPaused(false);
    else if (act === 'ask-leave') this.askToLeave(true);
    else if (act === 'stay') this.askToLeave(false);
    else if (act === 'leave') this.online?.leave();
  };

  /** Escape, or a controller's B. */
  back(): void {
    if (this.online) return this.askToLeave(!this.root.querySelector('.bt-paused'));
    if (this.phase === 'play') this.setPaused(true);
    else if (this.phase === 'paused') this.setPaused(false);
    else this.close();
  }

  close(): void {
    if (this.phase === 'closed') return;
    this.session += 1;
    this.stop();
    this.host.stopCallout();
    const prepared = this.chart !== null && !this.online;
    this.online = null;
    this.outbox = [];
    this.chart = null;
    this.battle = null;
    this.phase = 'closed';
    this.root.hidden = true;
    this.root.innerHTML = '';
    if (prepared) this.host.restore();
  }

  private stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers = [];
    for (const board of this.boards) board.renderer.dispose();
    this.boards = [];
    this.fx = [];
    this.release();
    this.fingers.clear();
  }

  private async start(): Promise<void> {
    const session = ++this.session;
    this.host.stopCallout();
    this.stop();
    this.phase = 'loading';
    this.root.innerHTML = '<div class="bt-page bt-loading"><h2>Loading</h2><button type="button" data-act="menu" data-frame="small">Back to menu</button></div>';
    let chart: SplitChart;
    try {
      chart = await this.host.prepare(BAREFOOT.trackId, this.level);
    } catch (error) {
      if (session !== this.session) return;
      this.host.restore();
      this.showSetup(error instanceof Error ? error.message : 'Song unavailable');
      return;
    }
    if (session !== this.session) {
      if (!this.active) this.host.restore(); // closed while loading
      return;
    }
    this.chart = chart;
    this.begin(chart);
  }

  // ---------- online ----------

  /** The song and chart, loaded while the online screens show who is playing. */
  async prepareOnline(level: Difficulty): Promise<void> {
    this.close();
    const session = ++this.session;
    const chart = await this.host.prepare(BAREFOOT.trackId, level);
    if (session === this.session) this.chart = chart;
  }

  startOnline(match: OnlineBattle): void {
    const { chart } = this;
    if (!chart) return;
    this.stop();
    this.online = match;
    this.outbox = [];
    this.rivalGoneAt = this.driftSince = 0;
    this.level = match.level;
    this.who = [match.you, match.rival];
    this.root.hidden = false;
    this.begin(chart);
  }

  /** What the other player's game sent. */
  hear(events: readonly BattleWire[]): void {
    if (!this.online || !this.battle) return;
    for (const event of events) {
      const news = readNews(event);
      if (news) this.battle.hear(news);
    }
  }

  /** The other player's score, as their own game has it. */
  hearScore(score: number): void {
    if (this.online) this.battle?.hearScore(score);
  }

  /** One of the two connections is back, so say again what the other game may have missed. */
  retell(): void {
    if (!this.online) return;
    this.battle?.retell();
    this.flush();
  }

  rivalAway(away: boolean): void {
    if (!this.online) return;
    const label = this.root.querySelector<HTMLElement>(`.bt-id[data-side="${RIVAL}"] small`);
    if (label) label.textContent = away ? 'Reconnecting' : this.online.rivalName;
  }

  /** The other player left for good, so there is nobody to take turns with. */
  rivalLeft(): void {
    if (!this.online || this.phase !== 'play' || this.rivalGoneAt) return;
    this.rivalGoneAt = performance.now();
    this.say(`${this.online.rivalName} left`, 'The battle is yours', ACID, 2400);
  }

  /** Nothing is drawn while the page is hidden, but the match goes on. */
  stepHidden(): void {
    if (!this.online || this.phase !== 'play' || !document.hidden) return;
    this.battle?.step(this.expected());
    this.flush();
    if (this.battle?.over) this.endOnline();
  }

  stats(): PlayerStats {
    const score = this.battle?.players[YOU].run.score;
    if (!score) return { score: 0, accuracy: 0, combo: 0, maxCombo: 0, groove: 60 };
    return { score: score.score, accuracy: judgedCount(score) ? accuracyOf(score) : 0, combo: score.combo, maxCombo: score.maxCombo, groove: score.groove };
  }

  private flush(): void {
    while (this.outbox.length) this.online?.send(this.outbox.splice(0, EVENTS_PER_MESSAGE) as BattleWire[]);
  }

  private expected(): number {
    return this.anchor.time + (Date.now() - this.anchor.wall) / 1000;
  }

  /** Both players have to hear the same bar, so a song that stalled jumps to where it should be. */
  private keepTime(now: number, atOnce = false): void {
    if (!this.online || this.phase !== 'play' || document.hidden) return;
    const expected = this.expected();
    if (Math.abs(expected - this.host.time()) < DRIFT) this.driftSince = 0;
    else if (!atOnce && !this.driftSince) this.driftSince = now;
    else if (atOnce || now - this.driftSince > 700) {
      this.driftSince = 0;
      this.host.seek(expected - this.host.offset());
    }
  }

  private endOnline(): void {
    if (this.phase !== 'play') return;
    this.askToLeave(false);
    this.phase = 'waiting';
    this.release();
    cancelAnimationFrame(this.raf);
    this.host.songOver();
    this.online?.over();
  }

  /** An online match can't pause, so it plays on behind the question. */
  private askToLeave(open: boolean): void {
    this.root.querySelector('.bt-paused')?.remove();
    if (!open || (this.phase !== 'play' && this.phase !== 'waiting')) return;
    this.release();
    const panel = document.createElement('div');
    panel.className = 'bt-paused';
    panel.innerHTML = '<div><h2>Leave?</h2><p>The battle goes on, and leaving gives it away.</p><button type="button" class="bt-main" data-act="stay">Keep playing</button><button type="button" data-act="leave">Leave</button></div>';
    this.root.append(panel);
  }

  private laneLabels(): string[] {
    return this.host.visuals().keybinds.map((key) => formatKeyLabel(key));
  }

  private begin(chart: SplitChart): void {
    const visuals = this.host.visuals();
    const { online } = this;
    const battle = new Battle({
      form: BAREFOOT, notes: chart.notes, bpm: chart.bpm, barOffset: chart.firstBeatOffset, difficulty: this.level,
      ...(online ? { first: online.first ? YOU : RIVAL, remote: { tell: (news: BattleNews) => void this.outbox.push(news) } } : {}),
    });
    this.battle = battle;
    battle.onEvent = (event) => this.react(event);
    const labels = this.laneLabels();
    const head = (seat: Seat): string => `<div class="bt-id" data-side="${seat}" style="--c:${COLORS[this.who[seat]]}"><img alt="" src="${dialogueBustSrc(this.who[seat])}"><span><em data-ref="chip" hidden></em><small>${seat === YOU ? 'You' : online ? online.rivalName : 'Computer'}</small><b data-ref="score">0</b></span></div>`;
    const board = (seat: Seat): string =>
      `<section class="bt-board" data-seat="${seat}" style="--c:${COLORS[this.who[seat]]}"><div class="bt-tilt"><canvas></canvas></div><div class="bt-judge"></div><div class="bt-pads">${laneColors(visuals).map((c, i) => `<i style="--l:${c}"><b>${seat === YOU ? labels[i] : ''}</b><s>${'←↓↑→'[i]}</s></i>`).join('')}</div></section>`;
    this.root.innerHTML = `<div class="bt-match"><header class="bt-hud">${head(YOU)}${online ? '<button type="button" data-act="ask-leave">Leave</button>' : '<button type="button" data-act="pause" aria-label="Pause">❚❚</button>'}${head(RIVAL)}
      <div class="bt-tug" aria-hidden="true"><i></i></div><div class="bt-map" aria-hidden="true">${battle.parts.map((p) => `<span data-who="${p.who ?? ''}" style="flex:${p.name === 'turn' ? 1 : 3};--c:${p.who === null ? ACID : COLORS[this.who[p.who]]}">${p.name === 'quiet' ? 'Throw' : p.name === 'drop' ? 'Drop' : ''}</span>`).join('')}</div></header>
      <div class="bt-view">${board(YOU)}${board(RIVAL)}<div class="bt-pick" role="group" aria-label="Pick an attack">${ATTACK_LIST.map((id) => `<button type="button" data-attack="${id}">${arrowSvg(ATTACKS[id].move)}<b>${ATTACKS[id].name}</b><small class="bt-mouse">${MOVE_LABEL[ATTACKS[id].move]}</small></button>`).join('')}</div>
      <canvas class="bt-peek" hidden></canvas></div>
      <canvas class="bt-fx"></canvas><div class="bt-say" role="status"></div></div>`;
    this.boards = ([YOU, RIVAL] as const).map((seat) => {
      const el = this.root.querySelector<HTMLElement>(`.bt-board[data-seat="${seat}"]`)!;
      const canvas = el.querySelector('canvas')!;
      const act = new BattleAct(battle, seat, visuals.look);
      // The rival keeps the same speed and look, so what an attack does to her board reads at a glance.
      const renderer = sideRenderer(canvas, visuals, this.who[seat]);
      renderer.stageAct = act;
      return { seat, who: this.who[seat], el, tilt: el.querySelector<HTMLElement>('.bt-tilt')!, canvas, judge: el.querySelector<HTMLElement>('.bt-judge')!, pads: [...el.querySelectorAll<HTMLElement>('.bt-pads i')], renderer, act, pressed: [false, false, false, false], shownAt: -1, missAt: -1e9, judgeUntil: 0, chain: 0, alpha: 1 };
    });
    this.phase = 'play';
    this.camera = this.jolt = this.sayUntil = 0;
    this.padStart = true;
    this.beat = BAREFOOT.lead;
    this.layout();
    this.host.leaveRoom();
    const from = battle.timeOf(BAREFOOT.lead) + (online ? Math.max(0, performance.now() - online.since) / 1000 : 0);
    this.host.play(from);
    this.anchor = { wall: Date.now(), time: from + this.host.offset() };
    // Online the names were spoken with the opening splash.
    if (online) this.say(online.first ? 'You go first' : `${online.rivalName} goes first`, online.first ? 'Play two bars, then swipe the board over' : 'Watch, then answer', COLORS[this.who[online.first ? YOU : RIVAL]], 2600);
    else {
      this.host.names([...this.who]);
      this.say(nameOf(this.who[YOU]), `against ${nameOf(this.who[RIVAL])}`, COLORS[this.who[YOU]], 2600);
    }
    this.lastNow = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  private setPaused(paused: boolean): void {
    if (paused && this.phase === 'play') {
      this.phase = 'paused';
      this.host.pause();
      this.release();
      this.fingers.clear();
      const panel = document.createElement('div');
      panel.className = 'bt-paused';
      panel.innerHTML = '<div><h2>Paused</h2><button type="button" class="bt-main" data-act="resume">Resume</button><button type="button" data-act="start">Start over</button><button type="button" data-act="menu">Menu</button></div>';
      this.root.append(panel);
    } else if (!paused && this.phase === 'paused') {
      this.root.querySelector('.bt-paused')?.remove();
      this.phase = 'play';
      this.padStart = true;
      this.host.resume();
    }
  }

  private showResults(): void {
    const battle = this.battle!;
    this.stop();
    this.phase = 'results';
    this.host.songOver();
    const { winner } = battle;
    const [you, rival] = this.who;
    const card = (seat: Seat): string => {
      const id = this.who[seat];
      const player = battle.players[seat];
      const won = winner === null || winner === seat;
      const art = won ? victoryFrameSrcs(id)[0]! : versionedAsset(`./dancers/loss/${id}-loss-1.png`, LOSS_VERSION[id]);
      const row = (label: string, value: string): string => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
      return `<section class="bt-card" data-won="${won}" style="--c:${COLORS[id]}"><img alt="" src="${art}" data-${won ? 'victory' : 'loss'}="${id}"><h3>${nameOf(id)}</h3><b>${num(player.score)}</b>
        <dl>${row('Notes hit', judgedCount(player.run.score) ? `${accuracyOf(player.run.score).toFixed(0)}%` : '0%')}${row('Attacks landed', String(player.landed))}${row('Attacks blocked', String(player.blocks))}</dl></section>`;
    };
    this.root.innerHTML = `<div class="bt-page bt-results"><header><h2>${winner === null ? 'Dead even' : winner === YOU ? 'You win' : `${nameOf(rival)} wins`}</h2></header>
      <div class="bt-cards">${card(YOU)}${card(RIVAL)}</div>
      <div class="bt-row"><button type="button" class="bt-main" data-act="start" data-frame="play">Rematch</button><button type="button" data-act="menu" data-frame="small">Back to menu</button></div></div>`;
    if (winner !== null) this.host.callout(you, winner === YOU ? 'win' : 'loss', 0);
    if (reducedMotion()) return;
    const loop = (img: HTMLImageElement, frames: string[], times: number[], i = 0): void => {
      if (this.phase !== 'results' || !img.isConnected) return;
      img.src = frames[i % frames.length]!;
      this.timers.push(window.setTimeout(() => loop(img, frames, times, i + 1), times[i % times.length]));
    };
    for (const img of this.root.querySelectorAll<HTMLImageElement>('.bt-card img')) {
      const { victory, loss } = img.dataset;
      if (victory) loop(img, victoryFrameSrcs(victory as CharacterId), [125]);
      else if (loss) loop(img, LOSS_TIMING.map((_, i) => versionedAsset(`./dancers/loss/${loss}-loss-${i + 1}.png`, LOSS_VERSION[loss as CharacterId])), LOSS_TIMING);
    }
  }

  // ---------- layout ----------

  private layout(): void {
    if (!this.boards.length) return;
    const w = this.root.clientWidth;
    const h = this.root.clientHeight;
    if (!w || !h) return;
    const low = h < 520;
    this.single = w < 860 || low;
    this.root.dataset.single = String(this.single);
    this.root.dataset.low = String(low);
    const view = this.root.querySelector<HTMLElement>('.bt-view')!;
    const board = this.single ? (low ? Math.min(w * 0.6, 520) : Math.min(w - 12, 560)) : Math.min(520, (w - 72) / 2);
    const gap = this.single ? 14 : 24;
    view.style.width = `${this.single ? board : board * 2 + gap}px`;
    const { padSize, padRaise } = this.host.visuals();
    this.root.style.setProperty('--bt-pads', `${this.single ? Math.round((low ? 54 : 84) * (padSize / 100)) : 40}px`);
    this.root.style.setProperty('--bt-raise', `${this.single ? padRaise : 0}px`);
    this.size = { w, h, board, gap };
    for (const b of this.boards) {
      b.el.style.width = `${board}px`;
      b.renderer.resize();
    }
    const fx = this.root.querySelector<HTMLCanvasElement>('.bt-fx')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    fx.width = w * dpr;
    fx.height = h * dpr;
    fx.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** A point on a board, in window pixels, with the view where it is heading. */
  private point(seat: Seat, along: number): readonly [number, number] {
    const view = this.root.querySelector<HTMLElement>('.bt-view')!.getBoundingClientRect();
    const { board, gap } = this.size;
    const x = (seat - (this.single ? this.camera : 0)) * (board + gap) + board / 2;
    return [view.left + x, view.top + view.height * along];
  }

  /** Whose moment it is: a seat, or null when it is both. */
  private spotlight(beat: number): Seat | null {
    const battle = this.battle!;
    if (beat < BAREFOOT.trade - 1.8) return null;
    for (const part of battle.parts) if (part.who !== null && beat < part.to - 1.8) return part.who;
    for (const t of battle.throws) if (beat < t.land && beat >= t.at - 1.8) return beat < t.at + THROW.launch ? t.by : t.to;
    return null;
  }

  /** On a phone the view slides to the board that matters. Yours is always back before you need it. */
  private cameraAt(beat: number): Seat {
    for (const t of this.battle!.throws) {
      if (t.by === YOU && beat >= t.at + THROW.launch + 0.6 && beat < t.land + (t.land >= BAREFOOT.drop ? -1.6 : 0.9)) return RIVAL;
    }
    return beat < BAREFOOT.quiet && this.spotlight(beat) === RIVAL ? RIVAL : YOU;
  }

  // ---------- the match ----------

  private frame = (now: number): void => {
    const { battle, chart } = this;
    if (!battle || !chart || (this.phase !== 'play' && this.phase !== 'paused')) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;
    if (this.phase === 'paused') return;
    const time = this.host.time();
    const beat = (this.beat = battle.beatOf(time));
    battle.step(time);
    if (this.online) {
      this.flush();
      this.keepTime(now);
      if (battle.over || (this.rivalGoneAt && now - this.rivalGoneAt > 2400)) return this.endOnline();
    } else if (battle.over) return this.showResults();
    const visuals = this.host.visuals();
    const still = visuals.calmBackground || visuals.focusMode || reducedMotion();
    const ease = 1 - Math.exp(-dt * STAGE_FADE);
    const target = this.single ? this.cameraAt(beat) : YOU;
    this.camera += (target - this.camera) * ease;
    if (Math.abs(this.camera - target) < 0.003) this.camera = target;
    this.jolt *= Math.exp(-dt * 7);
    const sx = Math.sin(now * 0.09) * this.jolt * 12;
    const sy = Math.cos(now * 0.11) * this.jolt * 9;
    const spot = this.spotlight(beat);
    const peek = this.single && beat > BAREFOOT.drop - 0.5 && beat < BAREFOOT.finish && Boolean(battle.players[RIVAL].effectAt(Math.max(beat, BAREFOOT.drop)));
    this.syncPressed();
    for (const board of this.boards) {
      const player = battle.players[board.seat];
      this.feedback(board, now);
      const lit = this.single || spot === null || spot === board.seat;
      board.alpha += ((lit ? 1 : 0.45) - board.alpha) * ease;
      board.el.style.transform = `translate(${(board.seat - this.camera * Number(this.single)) * (this.size.board + this.size.gap) + sx}px, ${sy}px)`;
      board.el.style.opacity = board.alpha.toFixed(3);
      board.el.classList.toggle('lit', lit);
      if (now > board.judgeUntil && board.judge.textContent) board.judge.textContent = '';
      board.pads.forEach((pad, lane) => pad.classList.toggle('on', board.pressed[lane]));
      const shown = !this.single || Math.abs(board.seat - this.camera) < 0.98 || (peek && board.seat === RIVAL);
      if (!shown) continue;
      const effect = player.effectAt(beat);
      board.tilt.style.transform = effect?.attack === 'quake' ? quake(beat - effect.from, effect.to - beat, beat, still) : '';
      board.act.beat = beat;
      board.act.time = time;
      board.act.keys = board.seat === YOU && this.device === 'keys';
      board.renderer.render({
        chartTime: time, bpm: chart.bpm, firstBeatOffset: chart.firstBeatOffset, notes: player.run.notes, pressed: board.pressed,
        difficulty: this.level, now, dt, groove: this.mood(board.seat, beat), comboBroken: now - board.missAt < 900, combo: player.run.score.combo,
        ghost: null, syncState: null, swipeKeys: board.act.keys, moveCue: true,
      });
    }
    this.drawFx(now, dt);
    this.drawPeek(peek);
    this.paintHud(beat);
    const say = this.root.querySelector<HTMLElement>('.bt-say')!;
    if (now > this.sayUntil) say.classList.remove('on');
  };

  /** A landed attack knocks the dancer down for a moment, and a block lifts them. The score never sees this. */
  private mood(seat: Seat, beat: number): number {
    const battle = this.battle!;
    const t = battle.throws.find((x) => x.result && beat >= x.land - 0.5 && beat < x.land + 4);
    if (t) {
      const won = (t.result === 'landed' ? t.by : t.to) === seat;
      return won ? 100 : 6;
    }
    const { run } = battle.players[seat];
    return battle.players[seat].effectAt(beat) ? Math.min(30, run.score.groove) : run.score.groove;
  }

  private react(event: BattleEvent): void {
    const rival = nameOf(this.who[RIVAL]);
    const tone = (seat: Seat): string => COLORS[this.who[seat]];
    if (event.type === 'turn') this.say(event.who === YOU ? 'Your turn' : `${rival}'s turn`, '', tone(event.who));
    else if (event.type === 'hand') this.arc(event.by, other(event.by), tone(other(event.by)), 520);
    else if (event.type === 'trade') this.say(event.leader === YOU ? 'You took the trade' : `${rival} took the trade`, event.leader === YOU ? 'You throw first' : `${rival} throws first`, tone(event.leader), 1700);
    else if (event.type === 'aim') this.say(event.by === YOU ? 'Your throw' : `${rival} is aiming`, event.by === YOU ? 'Swipe to pick one' : 'Play on, and get ready', event.by === YOU ? ACID : RED);
    else if (event.type === 'pick') {
      if (event.by === YOU) this.host.cue('pick');
    } else if (event.type === 'launch') {
      const { by, to, attack } = event.throw;
      this.host.cue('launch', by);
      this.arc(by, to, RED, (2.6 * 60000) / this.chart!.bpm, ATTACKS[attack!].foe);
    } else if (event.type === 'open') {
      if (event.throw.to === YOU) this.say('Block it', `Swipe ${ATTACKS[event.throw.attack!].move} as it hits the line`, RED, 1500);
    } else if (event.type === 'tick') this.host.cue('tick', event.step);
    else if (event.type === 'land') this.landed(event.throw, rival);
    else if (event.type === 'block') this.blocked(event.throw, event.throw.to === YOU ? 'You' : rival);
    else if (event.type === 'drop') {
      const mine = this.battle!.players[YOU].effects[0];
      this.say('Drop!', mine ? `${ATTACKS[mine.attack].name} on your side` : 'Your side is clear', '#ffe56a');
      this.jolt = Math.max(this.jolt, 0.8);
    }
    if (reducedMotion() || this.host.visuals().calmBackground) this.jolt = 0;
  }

  private landed(t: Throw, rival: string): void {
    this.host.cue('land');
    this.jolt = 1.2;
    this.burst(this.point(t.to, 0.75), [RED, ACID], 60);
    this.say(`${ATTACKS[t.attack!].name}!`, t.to === YOU ? 'It goes off on the drop' : `${rival} gets it on the drop`, RED);
    if (t.to === YOU) this.buzz('miss');
  }

  private blocked(t: Throw, who: string): void {
    this.host.cue('block');
    this.jolt = 0.8;
    this.burst(this.point(t.to, 0.75), ['#ffffff', COLORS[this.who[t.to]], ACID], 60);
    const { name, foe } = ATTACKS[t.attack!];
    this.say(t.result === 'returned' ? 'Sent back!' : 'Blocked!', `${who} stopped ${name}`, ACID);
    if (t.result === 'returned') this.arc(t.to, t.by, ACID, 650, foe);
    if (t.to === YOU) this.buzz('perfect');
  }

  private buzz(name: JudgementName): void {
    if (this.host.visuals().haptics) shake(this.device, name, name === 'miss' ? 20 : 0, this.device === 'pad' ? this.gamepads() : [], name === 'miss' ? undefined : 'slam');
  }

  private feedback(board: Board, now: number): void {
    const { run } = this.battle!.players[board.seat];
    const event = run.lastJudge;
    if (!event || event.at === board.shownAt) return;
    board.shownAt = event.at;
    const mine = board.seat === YOU;
    const { renderer } = board;
    if (event.name === 'miss') {
      board.missAt = event.at;
      board.chain = 0;
      renderer.reactBreak(event.at);
      if (mine) this.host.hit('miss', event.lane, event.empty);
    } else {
      if (event.flick) {
        board.chain += 1;
        renderer.flick(event.flick, event.lane, now);
        if (mine || !this.online) this.host.flick(event.flick, board.chain);
        if (event.flick === 'slam') {
          this.jolt = reducedMotion() || this.host.visuals().calmBackground ? 0 : 1;
          this.burst(this.point(board.seat, 0.8), laneColors(this.host.visuals()), 50);
        }
      }
      // The rival's notes are heard softer than yours. From another screen they arrive a little late, so they are only seen.
      if (mine || !this.online) this.host.hit(mine ? event.name : 'good', event.lane, false);
    }
    renderer.impact(event.lane, event.name, event.groove);
    renderer.strike(event.name, event.lane, event.name === 'miss' ? 1 : chordCountForLane(run.notes, event.lane), event.at);
    renderer.noteResult(event.name, event.broken, event.at);
    if (!event.empty) {
      board.judge.textContent = event.flick === 'slam' && event.name !== 'miss' ? 'SLAM!' : event.name.toUpperCase();
      board.judge.dataset.name = event.name;
      board.judgeUntil = now + 420;
    }
    if (mine && this.host.visuals().haptics) shake(this.device, event.name, event.broken, this.device === 'pad' ? this.gamepads() : [], event.flick);
  }

  private paintHud(beat: number): void {
    const battle = this.battle!;
    const text = (el: HTMLElement, value: string): void => { if (el.textContent !== value) el.textContent = value; };
    const spot = this.spotlight(beat);
    for (const { seat } of battle.players) {
      const side = this.root.querySelector<HTMLElement>(`.bt-id[data-side="${seat}"]`)!;
      text(side.querySelector<HTMLElement>('[data-ref="score"]')!, num(battle.players[seat].score));
      side.classList.toggle('lit', spot === null || spot === seat);
      const chip = side.querySelector<HTMLElement>('[data-ref="chip"]')!;
      const effect = battle.players[seat].effectAt(beat) ?? (beat < BAREFOOT.drop ? battle.players[seat].effects[0] : undefined);
      chip.hidden = !effect;
      if (effect) text(chip, `${ATTACKS[effect.attack].name}${beat >= effect.from ? ` ${Math.ceil(effect.to - beat)}` : ''}`);
    }
    const [a, b] = battle.players.map((p) => p.score) as [number, number];
    this.root.querySelector<HTMLElement>('.bt-tug i')!.style.width = `${50 + clamp((a - b) / 40, -42, 42)}%`;
    [...this.root.querySelector('.bt-map')!.children].forEach((cell, i) => cell.classList.toggle('on', beat >= battle.parts[i]!.from && beat < battle.parts[i]!.to));
    const aiming = battle.aiming(YOU, beat);
    const pick = this.root.querySelector<HTMLElement>('.bt-pick')!;
    pick.classList.toggle('on', Boolean(aiming));
    if (aiming) for (const el of pick.querySelectorAll<HTMLElement>('button')) el.classList.toggle('got', el.dataset.attack === aiming.attack);
  }

  private say(big: string, small: string, color: string, ms = 1250): void {
    const el = this.root.querySelector<HTMLElement>('.bt-say');
    if (!el) return;
    el.textContent = big;
    el.style.color = color;
    if (small) {
      const line = document.createElement('small');
      line.textContent = small;
      el.append(line);
    }
    // Side by side, words in the quiet part go over the board that isn't being thrown at.
    const t = this.battle?.throws.find((x) => this.beat < x.land + 0.5);
    const shift = this.single || !t || this.beat > BAREFOOT.drop ? 0 : t.by === YOU && this.beat >= t.at + THROW.launch ? -0.5 : 0.5;
    el.style.left = `${shift * (this.size.board + this.size.gap)}px`;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
    this.sayUntil = performance.now() + ms;
  }

  // ---------- light ----------

  private arc(from: Seat, to: Seat, color: string, len: number, foe?: string): void {
    const spot = (seat: Seat): readonly [number, number] => {
      // One board fills a phone, so the light runs between the two faces at the top.
      if (!this.single) return this.point(seat, foe ? 0.3 : 0.8);
      const r = this.root.querySelector(`.bt-id[data-side="${seat}"] img`)!.getBoundingClientRect();
      return [r.left + r.width / 2, r.bottom];
    };
    this.fx.push({ kind: 'arc', at: performance.now(), len, color, from: spot(from), to: spot(to), ...(foe ? { foe } : {}) });
  }

  private burst([x, y]: readonly [number, number], colors: readonly string[], count: number): void {
    const n = reducedMotion() || this.host.visuals().calmBackground ? 8 : count;
    for (let i = 0; i < n && this.fx.length < 240; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = 160 + Math.random() * 620;
      this.fx.push({ kind: 'dot', at: performance.now(), len: 300 + Math.random() * 450, color: colors[i % colors.length]!, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120 });
    }
  }

  private drawFx(now: number, dt: number): void {
    const canvas = this.root.querySelector<HTMLCanvasElement>('.bt-fx')!;
    const g = canvas.getContext('2d');
    if (!g) return;
    const { w, h } = this.size;
    if (!this.fx.length && !canvas.dataset.used) return;
    g.clearRect(0, 0, w, h);
    canvas.dataset.used = this.fx.length ? '1' : '';
    this.fx = this.fx.filter((f) => now - f.at < f.len);
    g.save();
    g.lineCap = 'round';
    for (const f of this.fx) {
      const u = clamp((now - f.at) / f.len);
      g.strokeStyle = f.color;
      g.globalCompositeOperation = 'lighter';
      if (f.kind === 'dot') {
        const drag = Math.exp(-dt * 3);
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.vx *= drag;
        f.vy = f.vy * drag + 700 * dt;
        g.globalAlpha = 1 - u;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(f.x, f.y);
        g.lineTo(f.x - f.vx * 0.03, f.y - f.vy * 0.03);
        g.stroke();
        continue;
      }
      const lift = this.single ? -Math.min(90, h * 0.12) : Math.min(190, h * 0.2);
      const at = (v: number): [number, number] => [f.from[0] + (f.to[0] - f.from[0]) * v, f.from[1] + (f.to[1] - f.from[1]) * v - Math.sin(v * Math.PI) * lift];
      const e = u * u * (3 - 2 * u);
      const thick = this.single ? 12 : 20;
      for (let i = 0; i < 16; i += 1) {
        const v = e - i * 0.018;
        if (v <= 0) break;
        g.globalAlpha = (1 - i / 16) * 0.8;
        g.strokeStyle = i % 3 ? f.color : '#ffffff';
        g.lineWidth = thick * (1 - i / 16) + 2;
        g.beginPath();
        g.moveTo(...at(v));
        g.lineTo(...at(Math.max(0, v - 0.02)));
        g.stroke();
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      if (f.foe) {
        live.beat = this.beat;
        drawFoe(g, f.foe, ...at(e), this.single ? 0.7 : 0.95);
      }
    }
    g.restore();
  }

  /** On a phone, a small live view of the rival's board while your attack is on it. */
  private drawPeek(on: boolean): void {
    const peek = this.root.querySelector<HTMLCanvasElement>('.bt-peek')!;
    if (peek.hidden === on) peek.hidden = !on;
    if (!on) return;
    const source = this.boards[RIVAL]!.canvas;
    const w = 168;
    const h = Math.round((w * source.height) / Math.max(1, source.width));
    if (peek.width !== w || peek.height !== h) {
      peek.width = w;
      peek.height = h;
    }
    peek.getContext('2d')?.drawImage(source, 0, 0, w, h);
  }

  // ---------- your input ----------

  private syncPressed(): void {
    const mine = this.boards[YOU]!.pressed;
    mine.fill(false);
    for (let lane = 0; lane < 4; lane += 1) mine[lane] = this.keys[lane]! || this.padLanes[lane]!;
    for (const f of this.fingers.values()) if (f.lane !== null) mine[f.lane] = true;
    const theirs = this.boards[RIVAL]!.pressed;
    const now = performance.now();
    theirs.fill(false);
    for (const note of this.battle!.players[RIVAL].run.notes) if (note.judged && note.judgement !== 'miss' && !note.flick && now - (note.judgedAt ?? -1e9) < 90) theirs[note.lane] = true;
  }

  private release(): void {
    this.keys.fill(false);
    this.padLanes.fill(false);
  }

  private press(lane: number, device: InputDevice): void {
    if (this.phase !== 'play') return;
    this.device = device;
    this.battle!.press(YOU, lane, this.host.time());
  }

  private swipe(move: Move, device: InputDevice): void {
    if (this.phase !== 'play') return;
    this.device = device;
    this.battle!.swipe(YOU, move, this.host.time());
  }

  private onKey = (e: KeyboardEvent): void => {
    if (this.phase === 'closed') return;
    e.stopPropagation(); // the single-player keys stay off while a battle is open
    const down = e.type === 'keydown';
    if (e.code === 'Escape' || (e.code === 'KeyP' && !this.online && (this.phase === 'play' || this.phase === 'paused'))) {
      e.preventDefault();
      if (down && !e.repeat) this.back();
      return;
    }
    if (this.phase !== 'play') {
      if (down && !e.repeat && e.code === 'Enter' && document.activeElement === document.body) {
        e.preventDefault();
        this.root.querySelector<HTMLButtonElement>('.bt-main')?.click();
      }
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const token = normalizeKeyToken(e.key);
    const bound = this.host.visuals().keybinds.findIndex((key) => normalizeKeyToken(key) === token);
    const lane = bound >= 0 ? bound : ['arrowleft', 'arrowdown', 'arrowup', 'arrowright'].indexOf(token);
    if (lane >= 0) {
      e.preventDefault();
      if (down === this.keys[lane]) return;
      this.keys[lane] = down;
      if (!down) return;
      this.press(lane, 'keys');
      const rolled = this.roll.press(lane, e.timeStamp);
      // Rolling two lanes passes the board, but picking and blocking take a real swipe, so tapping along can't do it.
      if (rolled) this.battle!.players[YOU].run.swipe(rolled, this.host.time());
      return;
    }
    const move = MOVE_KEYS[e.code];
    if (!move) return;
    e.preventDefault();
    if (down && !e.repeat) this.swipe(move, 'keys');
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.phase !== 'play') return;
    const target = e.target as Element;
    if (target.closest('[data-act]')) return;
    e.preventDefault();
    const attack = target.closest<HTMLElement>('[data-attack]')?.dataset.attack as AttackId | undefined;
    const board = this.boards[YOU]!.el.getBoundingClientRect();
    const mine = !attack && this.camera < 0.5 && e.clientY >= board.top ? laneForStageX(e.clientX, board.left, board.width) : null;
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, lane: mine, tracker: new SwipeTracker(e.timeStamp, e.clientX, e.clientY) });
    this.device = 'touch';
    if (attack) this.battle!.pick(YOU, attack, this.beat);
    else if (mine !== null) this.press(mine, 'touch');
  };

  private onPointerMove = (e: PointerEvent): void => {
    const finger = this.fingers.get(e.pointerId);
    if (!finger || this.phase !== 'play') return;
    for (const point of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) {
      const move = finger.tracker.read(point.timeStamp, point.clientX, point.clientY);
      if (move) this.swipe(move, 'touch');
    }
    if (finger.lane === null || !this.host.visuals().laneSlide) return;
    const board = this.boards[YOU]!.el.getBoundingClientRect();
    const next = slideLane(finger.lane, ((e.clientX - board.left) / board.width) * 4);
    const time = this.host.time();
    const { run } = this.battle!.players[YOU];
    // The finger of a swipe crosses lanes without playing them.
    if (next === finger.lane || run.nearFlick(time) || this.battle!.incoming(YOU, this.beat) || this.battle!.aiming(YOU, this.beat)) return;
    finger.lane = next;
    run.slideInto(next, time);
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.fingers.delete(e.pointerId);
  };

  private gamepads(): readonly (Gamepad | null)[] {
    try {
      return navigator.getGamepads?.() ?? [];
    } catch {
      return [];
    }
  }

  /** Called every frame while a match is on. The other screens use the menus' own controller focus. */
  pollGamepads(pads: readonly (Pad | null | undefined)[]): void {
    if (this.phase !== 'play') return;
    const pad = pads.find((p) => p?.connected);
    const start = Boolean(pad?.buttons[9]?.pressed);
    if (start && !this.padStart) {
      this.padStart = true;
      if (this.online) this.back();
      else this.setPaused(true);
      return;
    }
    this.padStart = start;
    for (let lane = 0; lane < 4; lane += 1) {
      const down = Boolean(pad && GAMEPAD_LANE_BUTTONS[lane]!.some((i) => pad.buttons[i]?.pressed || (pad.buttons[i]?.value ?? 0) > 0.5));
      if (down === this.padLanes[lane]) continue;
      this.padLanes[lane] = down;
      if (down) this.press(lane, 'pad');
      if (down && pad?.id) this.nameLanes(padButtonNames(pad.id));
    }
    for (const move of this.sticks.read(pads)) this.swipe(move, 'pad');
  }

  private nameLanes(names: readonly string[]): void {
    this.boards[YOU]?.pads.forEach((pad, i) => { pad.firstElementChild!.textContent = names[i] ?? ''; });
  }
}

/** Quake: the board leans from side to side with the beat. Lanes stay in order and the line stays on screen. */
function quake(since: number, left: number, beat: number, still: boolean): string {
  const up = clamp(Math.min(since * 2, left * 2));
  const lean = still ? 0.05 : Math.sin((beat * Math.PI) / 2) * 0.1;
  const x = still ? 0 : Math.sin(beat * Math.PI) * 14;
  const y = still ? 0 : -Math.abs(Math.sin(beat * Math.PI)) * 16;
  return `translate(${(x * up).toFixed(1)}px, ${(y * up).toFixed(1)}px) rotate(${(lean * up).toFixed(4)}rad) scale(${(1 - 0.13 * up).toFixed(3)}, ${(1 - 0.1 * up).toFixed(3)})`;
}
