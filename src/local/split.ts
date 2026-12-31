/**
 * Local split-screen versus, desktop only. STAGED.
 * Follows /workspace/fourbeat-v16-impl/local-versus/SPEC.md (rev2 gameplay, rev7 results) on a 1280x800 canvas.
 * Setup, countdown and pause panels are not mocked: they are temporary placeholders, listed in FEATURES.md.
 */
import { reducedMotion } from '../stage/motion';
import { GAMEPAD_LANE_BUTTONS } from '../versions/v12';
import { buttonDown, connectedPads, nextFocusIndex, type NavDir, type NavPadLike } from '../rules/gamepad-nav';
import { dieHtml, rollDice, type DiceRoll } from '../menu/dice';
import { VERSUS_DICE_REVEAL_MS } from '../sound/versus-callouts';
import './split.css';
import { characterMeta, victoryFrameSrcs, versionedAsset, CHARACTER_LIST, LOSS_VERSION, type CharacterId } from '../dancers/characters';
import { songEnd } from '../effects/watch';
import type { Splash, VersusEffects } from '../effects/versus';
import { faceOffHtml, faceOffMs } from '../menu/face-off';
import { chordCountForLane } from '../dancers/dancer';
import { Run } from '../rules/game';
import { KeyRoll, StickSwipes, windUpTo, type SwipeDir, type SwipeKeyLabels } from '../rules/swipes';
import { accuracyOf } from '../rules/grade';
import { compareStats, decidedBy, tenth, type Decider } from '../online/ranking';
import { Renderer } from '../stage/render';
import type { VisualSettings } from '../rules/settings';
import type { Difficulty, Flick, JudgementName, Note } from '../rules/types';
import type { Scene } from '../stage/backdrop';

export interface SplitChart {
  title: string;
  notes: Note[];
  bpm: number;
  duration: number;
  firstBeatOffset: number;
}

export interface SplitHost {
  character(): CharacterId;
  selection(): { trackId: string; difficulty: Difficulty; title: string };
  /** Loads song and chart with assists, ghost and duo off. */
  prepare(): Promise<SplitChart>;
  play(): void;
  time(): number;
  pause(): void;
  resume(): void;
  sound(name: JudgementName, lane: number, empty: boolean): void;
  flick(flick: Flick, chain: number): void;
  glide(step: number, lane: number): void;
  /** Dull the song before a Slam, 0 to 1. */
  windUp(amount: number): void;
  visuals(): VisualSettings;
  /** Both players are done: ease the music out. */
  songOver(): void;
  restore(): void;
  /** Speak the result line for a dancer, after delayMs. */
  callout(id: CharacterId, result: 'win' | 'loss', delayMs: number): void;
  stopCallout(): void;
  /** Say a step of the count, delaySec from now. */
  count(step: '3' | '2' | '1' | 'GO', delaySec: number): void;
  /** Drop steps not spoken yet. */
  stopCount(): void;
  /** Say these dancers' names, one after the other. */
  names(ids: CharacterId[]): void;
  /** Fade out the music of the setup and results screens. */
  leaveRoom(): void;
  toast(message: string): void;
  /** Splash, streaks, lead changes, last count and the result stamp. */
  fx?: VersusEffects;
}

/** As mocked: P1 A S D F, P2 J K L ; (physical key positions). */
export const SPLIT_KEYS: readonly (readonly string[])[] = [
  ['KeyA', 'KeyS', 'KeyD', 'KeyF'],
  ['KeyJ', 'KeyK', 'KeyL', 'Semicolon'],
];
export function splitKey(code: string): { player: 0 | 1; lane: number } | null {
  for (const player of [0, 1] as const) {
    const lane = SPLIT_KEYS[player]!.indexOf(code);
    if (lane >= 0) return { player, lane };
  }
  return null;
}

/** Swipes sit on the row above each player's lane keys: the outer two go sideways, the middle two go up. */
export const SPLIT_SWIPE_KEYS: readonly Readonly<Record<string, SwipeDir>>[] = [
  { KeyQ: 'left', KeyW: 'up', KeyE: 'up', KeyR: 'right' },
  { KeyU: 'left', KeyI: 'up', KeyO: 'up', KeyP: 'right' },
];
export const SPLIT_SWIPE_LABELS: readonly SwipeKeyLabels[] = [
  { left: 'Q', up: 'W', right: 'R', slam: 'W' },
  { left: 'U', up: 'I', right: 'P', slam: 'I' },
];
export function splitSwipe(code: string): { player: 0 | 1; dir: SwipeDir } | null {
  for (const player of [0, 1] as const) {
    const dir = SPLIT_SWIPE_KEYS[player]![code];
    if (dir) return { player, dir };
  }
  return null;
}

/** One player's stage. Each side has its own renderer, and a new one holds back its song art until it is armed. */
export function sideRenderer(canvas: HTMLCanvasElement, visuals: ReturnType<SplitHost['visuals']>, character: CharacterId): Renderer {
  const renderer = new Renderer(canvas);
  renderer.setSettings({ ...visuals, showGhost: false, duoMode: 'auto' });
  renderer.duoDisabled = true;
  renderer.setCharacter(character);
  renderer.armAssets();
  return renderer;
}

const LOSS_TIMING = [800, 800, 900, 1100, 900, 1800];
const COUNT_MS = 700;
const COLORS: Record<CharacterId, string> = { neon: '#2EE9FF', ginger: '#FFB347', cherry: '#FF6B9D', sage: '#38F2A8', cadence: '#FF2D7E', drifa: '#A8E6FF' };
const lossSrc = (c: CharacterId, frame: number): string => `./dancers/loss/${c}-loss-${frame}.png`;
const num = (n: number): string => Math.round(n).toLocaleString('en-US');
const name = (c: CharacterId): string => characterMeta(c).name.toUpperCase();

interface Side {
  character: CharacterId;
  run: Run;
  renderer: Renderer;
  pane: HTMLElement;
  pressed: boolean[];
  shownAt: number;
  holdAt: number;
  missAt: number;
  cheered: number;
  cheerUntil: number;
  judgeUntil: number;
  /** Swipes hit in a row, for their pitch. */
  chain: number;
  roll: KeyRoll;
  sticks: StickSwipes;
  /** Playing on a controller, so the notes don't name keys. */
  pad: boolean;
}

 interface Totals {
  score: number;
  accuracy: number;
  maxCombo: number;
}

/** Who won and how it is worded (rev7). A full tie goes to a dice roll seeded per match. */
export function resultsView(a: Totals, b: Totals, seed: string): { winner: 0 | 1; how: Decider | 'dice'; pill: string; badge: string; unit: string; dice: DiceRoll | null } {
  const how = decidedBy(a, b);
  if (how === null) {
    const dice = rollDice(seed, ['p1', 'p2']);
    return { winner: dice.winner === 'p1' ? 0 : 1, how: 'dice', pill: 'FULL TIE · DICE ROLL DECIDES', badge: '', unit: '', dice };
  }
  const winner: 0 | 1 = compareStats(a, b) < 0 ? 0 : 1;
  const out = { winner, how, dice: null };
  if (how === 'score') return { ...out, pill: 'WINNER DECIDED BY SCORE', badge: num(Math.abs(a.score - b.score)), unit: 'POINTS' };
  if (how === 'accuracy') {
    return { ...out, pill: 'SCORES TIED · WINNER BY ACCURACY', badge: `+${(Math.abs(tenth(a.accuracy) - tenth(b.accuracy)) / 10).toFixed(1)}%`, unit: 'ACCURACY' };
  }
  return { ...out, pill: 'SCORE AND ACCURACY TIED · WINNER BY MAX COMBO', badge: `+${Math.abs(a.maxCombo - b.maxCombo)}`, unit: 'MAX COMBO' };
}

function statsHtml(how: Decider | 'dice', t: Totals, face?: number): string {
  const acc = (tenth(t.accuracy) / 10).toFixed(1) + '%';
  if (how === 'score') return `<small class="sp-s-label">SCORE</small><b class="sp-s-value">${num(t.score)}</b><span class="sp-s-foot">Accuracy ${acc} · Max combo ${t.maxCombo}</span>`;
  if (how === 'accuracy') return `<span class="sp-a-tied">SCORE ${num(t.score)} · TIED</span><i class="sp-a-rule"></i><small class="sp-a-label">ACCURACY · DECIDES</small><b class="sp-a-value">${acc}</b>`;
  if (how === 'maxCombo') return `<span class="sp-c-score">SCORE ${num(t.score)} · TIED</span><span class="sp-c-acc">ACCURACY ${acc} · TIED</span><i class="sp-c-rule"></i><small class="sp-c-label">MAX COMBO · DECIDES</small><b class="sp-c-value">${t.maxCombo}</b>`;
  return `<span class="sp-d-line" style="top:6px">SCORE ${num(t.score)} · TIED</span><span class="sp-d-line" style="top:28px">ACCURACY ${acc} · TIED</span><span class="sp-d-line" style="top:50px">MAX COMBO ${t.maxCombo} · TIED</span><i class="sp-d-rule"></i><small class="sp-d-label">DICE · DECIDES</small><b class="sp-d-value">ROLLED ${face}</b>`;
}

type Phase = 'closed' | 'setup' | 'loading' | 'faceoff' | 'count' | 'play' | 'paused' | 'results';

export class LocalSplit {
  phase: Phase = 'closed';
  private root = document.createElement('div');
  private canvas = document.createElement('div');
  private picks: [CharacterId, CharacterId] = ['neon', 'ginger'];
  /** Winner first, once there is one. */
  private placed: [CharacterId, CharacterId] = ['neon', 'ginger'];
  private sides: Side[] = [];
  private chart: SplitChart | null = null;
  private raf = 0;
  private countStart = 0;
  private lastNow = 0;
  private timers: number[] = [];
  private session = 0;
  private splash: Splash | null = null;
  /** The last note, with its hold. */
  private lastNote = 0;

  constructor(private host: SplitHost) {
    this.root.id = 'split-root';
    this.root.hidden = true;
    this.canvas.className = 'split-canvas';
    this.root.append(this.canvas);
    document.body.append(this.root);
    this.root.addEventListener('click', (e) => {
      const el = (e.target as Element).closest<HTMLElement>('[data-act]');
      if (el) void this.act(el.dataset.act!);
    });
    window.addEventListener('keydown', (e) => this.key(e, true), true);
    window.addEventListener('keyup', (e) => this.key(e, false), true);
    window.addEventListener('blur', () => this.sides.forEach((s) => s.pressed.fill(false)));
    window.addEventListener('resize', () => this.fit());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.phase === 'play') this.setPaused(true);
    });
  }

  get active(): boolean {
    return this.phase !== 'closed';
  }

  /** From the loading panel to the results: the game's own stage is out of sight and can rest. */
  get playing(): boolean {
    return this.phase !== 'closed' && this.phase !== 'setup';
  }

  /** Setup, loading and results: the screens with music of their own. */
  get betweenSongs(): boolean {
    return this.phase === 'setup' || this.phase === 'loading' || this.phase === 'results';
  }

  /** The lights behind setup, loading and results. In a song each half is a stage of its own. */
  get scene(): Scene | null {
    if (!this.betweenSongs) return null;
    const [who, other] = this.phase === 'results' ? this.placed : this.picks;
    return { root: this.root, who, other, venue: who, board: null, wide: true };
  }

  /** Read-only view for desktop checks. */
  get snapshot() {
    return {
      phase: this.phase,
      players: this.sides.map((s) => ({ character: s.character, ...s.run.score })),
      chartTime: this.phase === 'play' ? this.host.time() : 0,
      notes: this.chart?.notes.map((n) => ({ time: n.time, lane: n.lane })) ?? [],
    };
  }

  open(): void {
    const mine = this.host.character();
    this.picks = [mine, mine === 'ginger' ? 'neon' : 'ginger'];
    // The press that opened this screen may still be held; wait for its release.
    this.padStartPrev = true;
    this.padNavPrev.confirm = true;
    this.padNavPrev.back = true;
    this.showSetup();
  }

  private fit(): void {
    this.canvas.style.transform = `translate(-50%, -50%) scale(${Math.min(window.innerWidth / 1280, window.innerHeight / 800)})`;
  }

  private showSetup(note = ''): void {
    this.phase = 'setup';
    this.root.hidden = false;
    this.fit();
    const sel = this.host.selection();
    const cast = (p: 0 | 1): string =>
      `<section class="sp-cast sp-cast${p + 1}" style="--c:${COLORS[this.picks[p]]}"><h3>PLAYER ${p + 1}</h3><div>${CHARACTER_LIST.map(
        (c) => `<button type="button" data-act="pick:${p}:${c}" data-frame="cast" data-who="${c}" data-bust aria-pressed="${this.picks[p] === c}">${name(c)}</button>`,
      ).join('')}</div><small>Keys&ensp;<b>${p === 0 ? 'A S D F' : 'J K L ;'}</b>${this.host.visuals().swipeNotes ? `&emsp;Swipe&ensp;<b>${p === 0 ? '← Q &nbsp; ↑ W &nbsp; → R' : '← U &nbsp; ↑ I &nbsp; → P'}</b>` : ''}</small></section>`;
    this.canvas.innerHTML = `<header class="sp-title"><h2>LOCAL VERSUS</h2><p>${sel.title} · ${sel.difficulty.toUpperCase()}</p></header>
      ${cast(0)}${cast(1)}<strong class="sp-setup-vs">VS</strong>
      <p class="sp-note">${note}</p>
      <button type="button" class="sp-main sp-start" data-frame="play" data-act="start">START</button><button type="button" class="sp-back" data-frame="small" data-act="menu">Back to menu</button>`;
  }

  private async act(act: string): Promise<void> {
    const [verb, p, c] = act.split(':');
    if (verb === 'pick') {
      this.picks[Number(p) as 0 | 1] = c as CharacterId;
      this.host.names([c as CharacterId]);
      this.showSetup();
    } else if (verb === 'start' || verb === 'rematch') await this.start();
    else if (verb === 'pause') this.setPaused(true);
    else if (verb === 'resume') this.setPaused(false);
    else if (verb === 'menu') this.close();
    else if (verb === 'skip') this.beginCount();
  }

  private clearSides(): void {
    for (const side of this.sides) side.renderer.dispose();
    this.sides = [];
  }

  close(): void {
    if (this.phase === 'closed') return;
    this.session += 1;
    this.stopLoop();
    this.host.stopCallout();
    this.host.stopCount();
    const prepared = this.chart !== null;
    this.clearSides();
    this.chart = null;
    this.phase = 'closed';
    this.host.fx?.clear();
    this.root.hidden = true;
    this.canvas.innerHTML = '';
    if (prepared) this.host.restore();
  }

  /** Shared by both players of one match; feeds the full-tie dice. */
  private matchSeed = '';

  private async start(): Promise<void> {
    const session = ++this.session;
    if (this.phase === 'results') this.host.stopCallout(); // rematch
    this.matchSeed = `local|${session}|${Date.now()}`;
    this.stopLoop();
    this.phase = 'loading';
    this.clearSides();
    this.canvas.innerHTML = '<div class="sp-panel"><h2>LOADING…</h2><button type="button" data-act="menu">Back to menu</button></div>';
    let chart: SplitChart;
    try {
      chart = await this.host.prepare();
    } catch (error) {
      if (session !== this.session) return;
      this.host.restore();
      this.showSetup(error instanceof Error ? error.message : 'Song unavailable');
      return;
    }
    if (session !== this.session) {
      this.host.restore(); // closed while loading
      return;
    }
    this.chart = chart;
    this.buildStage(chart);
  }

  private buildStage(chart: SplitChart): void {
    const difficulty = this.host.selection().difficulty;
    const legend = (p: 0 | 1): string =>
      `<div class="sp-keys">${(p === 0 ? ['A', 'S', 'D', 'F'] : ['J', 'K', 'L', ';']).map((k, i) => `<i data-lane="${i}">${['←', '↓', '↑', '→'][i]} <b>${k}</b></i>`).join('')}</div>
      <span class="sp-keypill">P${p + 1} KEYS ${p === 0 ? 'A S D F' : 'J K L ;'}</span>`;
    const pane = (p: 0 | 1): string => {
      const c = this.picks[p];
      return `<section class="sp-side sp-p${p + 1}" style="--c:${COLORS[c]}">
        <div class="sp-hud"><span><b data-ref="score">0</b><small>SCORE</small></span><span><b data-ref="combo">0</b><small>COMBO</small></span><span><b data-ref="acc">100.0%</b><small>ACCURACY</small></span><em>P${p + 1} · ${name(c)}</em></div>
        <div class="sp-groove"><i data-ref="groove"></i></div>
        <div class="sp-stage"><canvas></canvas><div class="sp-combo" data-ref="big"></div><div class="sp-judge" data-ref="judge"></div></div>
        ${legend(p)}
        <div class="sp-cheer" data-ref="cheer" hidden><span class="sp-fever">FEVER</span><span class="sp-cheer-copy"><b data-ref="cheer-n"></b><small>LOCKED IN!</small></span><span class="sp-cutin" style="background-image:url(./cutins/${c}-default-cutin.png)"></span></div>
      </section>`;
    };
    this.canvas.innerHTML = `${pane(0)}${pane(1)}
      <div class="sp-divider"></div>
      <button type="button" class="sp-pause" data-act="pause" aria-label="Pause">❚❚</button>
      <div class="sp-vs"></div><div class="sp-vs-text">VS</div>
      <div class="sp-lead" data-ref="lead"></div>
      <div class="sp-meter"><i data-ref="share"></i></div><div class="sp-tick"></div><div class="sp-marker" data-ref="marker"></div>
      <div class="sp-wins">SCORE WINS</div>
      <div class="sp-count" data-ref="count"></div>
      ${faceOffHtml(this.picks.map((c) => ({ character: c, color: COLORS[c] })), 'data-act="skip"')}`;
    this.sides = ([0, 1] as const).map((p) => {
      const el = this.canvas.querySelector<HTMLElement>(`.sp-p${p + 1}`)!;
      const renderer = sideRenderer(el.querySelector('canvas')!, this.host.visuals(), this.picks[p]);
      renderer.resize();
      const run = new Run();
      run.load(chart.notes.map((n) => ({ ...n, judged: false, skipped: false })), { bpm: chart.bpm, duration: chart.duration, difficulty, mode: 'synth' });
      return { character: this.picks[p], run, renderer, pane: el, pressed: [false, false, false, false], shownAt: -1, holdAt: -1, missAt: -1e9, cheered: 0, cheerUntil: 0, judgeUntil: 0, chain: 0, roll: new KeyRoll(), sticks: new StickSwipes(), pad: false };
    });
    this.phase = 'faceoff';
    this.countStart = this.lastNow = performance.now();
    this.host.leaveRoom();
    this.host.names([...this.picks]);
    this.lastNote = songEnd(chart.notes);
    const [you, rival] = this.picks;
    this.splash = this.host.fx?.splash(this.root, {
      you,
      rival,
      tags: ['Player 1', 'Player 2'],
      tape: `${chart.title}   ${Math.round(chart.bpm)} BPM   ${difficulty[0]!.toUpperCase()}${difficulty.slice(1)}`,
      spoken: this.picks,
    }) ?? null;
    this.sides.forEach((side, i) => {
      if (this.host.fx) side.renderer.backWall = (scene) => this.host.fx?.show.wall(scene, i);
    });
    this.raf = requestAnimationFrame(this.frame);
  }

  /** Three, two, one, spoken and shown together. */
  private beginCount(): void {
    if (this.phase !== 'faceoff') return;
    this.phase = 'count';
    this.countStart = performance.now();
    this.canvas.querySelector('.face-off')?.remove();
    this.splash?.part(this.root);
    this.splash = null;
    this.host.fx?.begin(this.root, () => this.sides.map((s) => s.pane.querySelector('.sp-stage')!.getBoundingClientRect()), true);
    this.host.stopCallout();
    (['3', '2', '1', 'GO'] as const).forEach((step, i) => this.host.count(step, (i * COUNT_MS) / 1000));
  }

  private stopLoop(): void {
    this.splash?.stop();
    this.splash = null;
    this.host.fx?.end();
    delete this.root.dataset.over;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers = [];
  }

  private setPaused(paused: boolean): void {
    if (paused && this.phase === 'play') {
      this.phase = 'paused';
      this.host.fx?.show.hide();
      this.host.pause();
      this.sides.forEach((s) => s.pressed.fill(false));
      const panel = document.createElement('div');
      panel.className = 'sp-panel sp-paused';
      panel.innerHTML = '<h2>PAUSED</h2><button type="button" class="sp-main" data-act="resume">Resume</button><button type="button" data-act="menu">Back to menu</button>';
      this.canvas.append(panel);
    } else if (!paused && this.phase === 'paused') {
      this.canvas.querySelector('.sp-paused')?.remove();
      this.phase = 'play';
      this.sides.forEach((s) => s.run.easeHolds(this.host.time()));
      this.host.resume();
    }
  }

  private key(e: KeyboardEvent, down: boolean): void {
    if (this.phase === 'closed') return;
    e.stopPropagation(); // the single-player bindings stay off while versus is open
    if (e.code === 'Escape' && down && !e.repeat) {
      e.preventDefault();
      if (this.phase === 'play') this.setPaused(true);
      else if (this.phase === 'paused') this.setPaused(false);
      else if (this.phase === 'faceoff') this.beginCount();
      else if (this.phase === 'setup' || this.phase === 'results') this.close();
      return;
    }
    if (this.phase === 'faceoff' && down && !e.repeat && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      this.beginCount();
      return;
    }
    const swipe = splitSwipe(e.code);
    if (swipe && down && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (this.phase !== 'play') return;
      e.preventDefault();
      if (!e.repeat) this.swipe(this.sides[swipe.player], swipe.dir, true, false);
      return;
    }
    const hit = splitKey(e.code);
    if (!hit) return;
    e.preventDefault();
    const side = this.sides[hit.player];
    if (!side) return;
    side.pressed[hit.lane] = down;
    side.pane.querySelector(`[data-lane="${hit.lane}"]`)?.classList.toggle('on', down);
    if (!down || e.repeat || this.phase !== 'play') return;
    const time = this.host.time();
    side.pad = false;
    if (!side.run.tryHit(hit.lane, time)) side.run.whiff(hit.lane, time);
    this.feedback(side);
    const rolled = side.roll.press(hit.lane, e.timeStamp);
    if (rolled) this.swipe(side, rolled, false, false);
  }

  private swipe(side: Side | undefined, dir: SwipeDir, whole: boolean, pad: boolean): void {
    if (!side || this.phase !== 'play') return;
    side.pad = pad;
    side.run.swipe(dir, this.host.time(), whole);
    this.feedback(side);
  }

  /** The sound and picture of a swipe, slam or glide. */
  private moveFeedback(side: Side, event: NonNullable<Run['lastJudge']>): void {
    if (event.name === 'miss') { side.chain = 0; return; }
    const now = performance.now();
    if (event.glide) {
      const { i, n, dir } = event.glide;
      this.host.glide(i, event.lane);
      if (i < n - 1) return;
      side.renderer.flick(dir > 0 ? 'right' : 'left', event.lane, now);
      this.host.flick(dir > 0 ? 'right' : 'left', 1);
    } else if (event.flick) {
      side.chain += 1;
      side.renderer.flick(event.flick, event.lane, now);
      this.host.flick(event.flick, side.chain);
      if (event.flick === 'slam') this.host.fx?.slam(this.sides.indexOf(side), side.character);
    }
  }

  private set(side: Side, ref: string, text: string): void {
    const el = side.pane.querySelector<HTMLElement>(`[data-ref="${ref}"]`)!;
    if (el.textContent !== text) el.textContent = text;
  }

  private holdFeedback(side: Side): void {
    const event = side.run.lastHold;
    if (!event || event.at === side.holdAt) return;
    side.holdAt = event.at;
    side.renderer.impact(event.lane, event.done ? 'perfect' : 'miss', event.groove);
    if (event.done) { side.renderer.strike('perfect', event.lane, 1, event.at); return; }
    side.renderer.noteResult('miss', event.broken, event.at);
    side.renderer.reactBreak(event.at);
    side.missAt = event.at;
    side.cheered = 0;
  }

  private feedback(side: Side): void {
    this.holdFeedback(side);
    const event = side.run.lastJudge;
    if (!event || event.at === side.shownAt) return;
    side.shownAt = event.at;
    side.renderer.impact(event.lane, event.name, event.groove);
    side.renderer.strike(event.name, event.lane, event.name === 'miss' ? 1 : chordCountForLane(side.run.notes, event.lane), event.at);
    side.renderer.noteResult(event.name, event.broken, event.at);
    if (event.name === 'miss') {
      side.renderer.reactBreak(event.at);
      side.missAt = event.at;
      side.cheered = 0;
    }
    this.host.sound(event.name, event.lane, event.empty);
    this.moveFeedback(side, event);
    this.set(side, 'judge', event.flick === 'slam' && event.name !== 'miss' ? 'SLAM!' : event.name.toUpperCase());
    side.judgeUntil = performance.now() + 450;
    // Silent combo strip under the highway (mockup 02).
    const milestone = [200, 150, 100, 50].find((m) => event.combo >= m) ?? 0;
    if (milestone > side.cheered) {
      side.cheered = milestone;
      side.cheerUntil = performance.now() + 1600;
      this.set(side, 'cheer-n', milestone + ' COMBO!');
    }
  }

  private frame = (now: number): void => {
    if (!this.chart || this.phase === 'closed' || this.phase === 'results') return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0, (now - this.lastNow) / 1000));
    this.lastNow = now;
    if (this.phase === 'paused') return;
    const count = this.canvas.querySelector<HTMLElement>('[data-ref="count"]')!;
    if (this.phase === 'faceoff' && now - this.countStart >= faceOffMs(this.picks)) this.beginCount();
    if (this.phase === 'count') {
      const step = Math.max(0, Math.floor((now - this.countStart) / COUNT_MS));
      count.textContent = ['3', '2', '1'][step] ?? '';
      if (step >= 3) {
        this.phase = 'play';
        count.textContent = '';
        this.host.play();
      }
    }
    const playing = this.phase === 'play';
    const time = playing ? this.host.time() : 0;
    for (const side of this.sides) {
      if (playing) {
        side.run.update(time, side.pressed);
        this.feedback(side);
      }
      const s = side.run.score;
      side.renderer.render({
        chartTime: time,
        bpm: this.chart.bpm,
        firstBeatOffset: this.chart.firstBeatOffset,
        notes: side.run.notes,
        hideNotes: !playing,
        pressed: side.pressed,
        difficulty: side.run.difficulty,
        now,
        dt,
        groove: s.groove,
        comboBroken: now - side.missAt < 900,
        combo: s.combo,
        ghost: null,
        syncState: null,
        swipeKeys: side.pad ? false : SPLIT_SWIPE_LABELS[this.sides.indexOf(side)],
        moveCue: true,
      });
      this.set(side, 'score', num(s.score));
      this.set(side, 'combo', String(s.combo));
      this.set(side, 'acc', accuracyOf(s).toFixed(1) + '%');
      this.set(side, 'big', s.combo >= 2 ? String(s.combo) : '');
      if (now > side.judgeUntil) this.set(side, 'judge', '');
      side.pane.querySelector<HTMLElement>('[data-ref="groove"]')!.style.width = s.groove + '%';
      const cheering = now <= side.cheerUntil;
      side.pane.querySelector<HTMLElement>('[data-ref="cheer"]')!.hidden = !cheering;
      side.pane.classList.toggle('cheering', cheering);
    }
    // Both play the same chart, so the song dulls for both at once.
    if (playing) this.host.windUp(windUpTo(this.sides[0]!.run.notes, this.chart.bpm, time));
    const [a, b] = this.sides.map((s) => s.run.score.score) as [number, number];
    const lead = a === b ? 'EVEN' : a > b ? '◀ P1 LEADS' : 'P2 LEADS ▶';
    const leadHtml = `<small>${lead}</small><b>${a === b ? '0' : '+' + num(Math.abs(a - b))}</b><span>ON SCORE</span>`;
    const leadEl = this.canvas.querySelector<HTMLElement>('[data-ref="lead"]')!;
    const ahead = a === b ? '' : a > b ? '1' : '2';
    if (ahead && leadEl.dataset.ahead !== ahead) {
      // The first score of a match is no steal.
      const steal = leadEl.dataset.ahead !== undefined;
      leadEl.dataset.ahead = ahead;
      leadEl.style.setProperty('--c', COLORS[this.sides[ahead === '1' ? 0 : 1]!.character]);
      const vs = this.canvas.querySelector<HTMLElement>('.sp-vs-text')!;
      if (steal) for (const el of [leadEl, vs, this.sides[ahead === '1' ? 0 : 1]!.pane]) {
        el.classList.remove('sp-steal');
        void el.offsetWidth;
        el.classList.add('sp-steal');
      }
    }
    if (leadEl.dataset.html !== leadHtml) {
      leadEl.dataset.html = leadHtml;
      leadEl.innerHTML = leadHtml;
    }
    const fill = Math.round(270 * (a + b ? a / (a + b) : 0.5));
    this.canvas.querySelector<HTMLElement>('[data-ref="share"]')!.style.height = fill + 'px';
    this.canvas.querySelector<HTMLElement>('[data-ref="marker"]')!.style.top = 368 + fill - 9 + 'px';
    if (playing && this.host.fx) {
      this.host.fx.update(this.sides.map(({ character, run }) => ({ who: character, score: run.score.score, combo: run.score.combo, accuracy: accuracyOf(run.score), gone: false })));
      this.host.fx.frame(now, time, this.chart.bpm, this.chart.firstBeatOffset, this.lastNote);
    }
    if (playing && this.sides.every((s) => s.run.status === 'results')) this.showResults();
  };

  private showResults(): void {
    this.stopLoop();
    this.phase = 'results';
    this.host.songOver();
    const stats = this.sides.map((s) => ({ ...s.run.score, accuracy: accuracyOf(s.run.score) }));
    const view = resultsView(stats[0]!, stats[1]!, this.matchSeed);
    const veil = document.createElement('div');
    veil.className = 'sp-results';
    // Winner card is always on the left (rev7).
    const order: (0 | 1)[] = view.winner === 1 ? [1, 0] : [0, 1];
    const card = (p: 0 | 1, slot: 0 | 1): string => {
      const c = this.sides[p]!.character;
      const role = slot === 0 ? 'won' : 'lost';
      const art = role === 'won' ? victoryFrameSrcs(c)[0]! : versionedAsset(lossSrc(c, 1), LOSS_VERSION[c]);
      const anim = role === 'won' ? `data-victory="${c}"` : `data-loss="${c}"`;
      const title = role === 'won' ? 'WINNER' : 'NEXT TIME';
      return `<div class="sp-card sp-slot${slot}" data-role="${role}" style="--c:${COLORS[c]}">
        <h2${view.dice ? ' class="die-reveal"' : ''}>${title}</h2><h3>${name(c)}</h3></div>
        <img class="sp-art sp-art${slot}" alt="" src="${art}" ${anim}>
        <div class="sp-stats sp-slot${slot}" data-role="${role}" data-how="${view.how}" style="--c:${COLORS[c]}">${statsHtml(view.how, stats[p]!, view.dice?.faces[`p${p + 1}`])}</div>`;
    };
    veil.innerHTML = `<p class="sp-header">TRACK COMPLETE · ${this.chart!.title.toUpperCase()}</p>
      ${view.pill ? `<div class="sp-pill" data-how="${view.how}">${view.pill}</div>` : ''}
      ${card(order[0]!, 0)}${card(order[1]!, 1)}
      ${view.dice ? `<div class="sp-dice"><small>${view.dice.rounds > 1 ? 'DICE RE-ROLL!' : 'DICE ROLL!'}</small><span>${order.map((p) => dieHtml(view.dice!.faces[`p${p + 1}`]!, COLORS[this.sides[p]!.character])).join('')}</span></div>` : ''}
      ${view.badge ? `<div class="sp-margin"><small>WINS BY</small><b>${view.badge}</b><small>${view.unit}</small></div>` : ''}
      <button type="button" class="sp-main" data-frame="play" data-act="rematch">REMATCH</button><button type="button" class="sp-menu" data-frame="small" data-act="menu">Back to menu</button>`;
    this.placed = [this.sides[order[0]!]!.character, this.sides[order[1]!]!.character];
    this.root.dataset.over = '1';
    this.canvas.append(veil);
    // One line per match. Player 1 is the local profile (their setup pick starts on the selected dancer).
    this.host.callout(this.sides[0]!.character, view.winner === 0 ? 'win' : 'loss', view.dice ? VERSUS_DICE_REVEAL_MS : this.stamp(order, stats));
    if (reducedMotion()) return;
    const loop = (img: HTMLImageElement, frames: string[], times: number[], i = 0): void => {
      if (this.phase !== 'results' || !img.isConnected) return;
      img.src = frames[i % frames.length]!;
      this.timers.push(window.setTimeout(() => loop(img, frames, times, i + 1), times[i % times.length]));
    };
    veil.querySelectorAll<HTMLImageElement>('[data-victory]').forEach((img) => loop(img, victoryFrameSrcs(img.dataset.victory as CharacterId), [125]));
    veil.querySelectorAll<HTMLImageElement>('[data-loss]').forEach((img) => loop(img, LOSS_TIMING.map((_, i) => versionedAsset(lossSrc(img.dataset.loss as CharacterId, i + 1), LOSS_VERSION[img.dataset.loss as CharacterId])), LOSS_TIMING));
  }

  /** The winner takes the screen before the cards. A full tie leaves the news to the dice. Returns how long the line should wait. */
  private stamp(order: readonly (0 | 1)[], stats: readonly Totals[]): number {
    const [won, lost] = order as [0 | 1, 0 | 1];
    const landed = this.host.fx?.result(this.root, {
      win: true,
      winner: this.sides[won]!.character,
      loser: this.sides[lost]!.character,
      rows: order.map((p, i) => ({ label: `Player ${p + 1}`, value: stats[p]!.score, who: this.sides[p]!.character, first: i === 0 })),
      stamp: `PLAYER ${won + 1} WINS`,
    });
    return landed ? landed * 1000 + 600 : 0;
  }

  // ---- Gamepads (staged): pad 1 plays P1, pad 2 plays P2; one pad plays P1 only. ----
  private padPrev: boolean[][] = [];
  private padStartPrev = false;
  private padNavPrev = { up: false, down: false, left: false, right: false, confirm: false, back: false };
  private padNavAt = { up: 0, down: 0, left: 0, right: 0 };
  private padNavRepeat = { up: 0, down: 0, left: 0, right: 0 };
  private padFocus: HTMLElement | null = null;
  padPlayers = 0;

  private padButtons(): HTMLElement[] {
    return Array.from(this.canvas.querySelectorAll<HTMLElement>('button[data-act]')).filter((b) => !(b as HTMLButtonElement).disabled);
  }

  private padSetFocus(el: HTMLElement | null): void {
    if (this.padFocus && this.padFocus !== el) this.padFocus.classList.remove('gp-focus');
    this.padFocus = el;
    if (el) {
      el.classList.add('gp-focus');
      el.focus({ preventScroll: true });
    }
  }

  private padEnsureFocus(): HTMLElement | null {
    const list = this.padButtons();
    if (this.padFocus && this.padFocus.isConnected && list.includes(this.padFocus)) {
      this.padFocus.classList.add('gp-focus');
      return this.padFocus;
    }
    const main = list.find((b) => b.classList.contains('sp-main')) ?? list[0] ?? null;
    this.padSetFocus(main);
    return main;
  }

  private padMove(dir: NavDir): void {
    const list = this.padButtons();
    const cur = this.padEnsureFocus();
    if (!cur || !list.length) return;
    const next = nextFocusIndex(list.map((b) => b.getBoundingClientRect()), list.indexOf(cur), dir);
    if (next >= 0) this.padSetFocus(list[next]!);
  }

  private padLane(player: 0 | 1, lane: number, down: boolean): void {
    const side = this.sides[player];
    if (!side) return;
    if (side.pressed[lane] === down) return;
    side.pressed[lane] = down;
    side.pane.querySelector('[data-lane="' + lane + '"]')?.classList.toggle('on', down);
    if (!down || this.phase !== 'play') return;
    side.pad = true;
    const time = this.host.time();
    if (!side.run.tryHit(lane, time)) side.run.whiff(lane, time);
    this.feedback(side);
  }

  /**
   * Called every animation frame while split-screen is open.
   * Play: each pad uses the normal lane mapping for its player; Start pauses.
   * Setup / pause / results: D-pad or left stick moves focus, A confirms, B goes back, Start confirms.
   */
  pollGamepads(pads: readonly (NavPadLike | null | undefined)[], now: number): void {
    if (this.phase === 'closed') return;
    const active = connectedPads(pads);
    this.padPlayers = Math.min(2, active.length);
    const inPlay = this.phase === 'play' || this.phase === 'count' || this.phase === 'faceoff';
    let startNow = false;
    active.forEach((pad, i) => {
      if (buttonDown(pad, 9)) startNow = true;
      if (i > 1) return;
      const player = i as 0 | 1;
      const prev = this.padPrev[player] ?? [false, false, false, false];
      for (let lane = 0; lane < 4; lane += 1) {
        const down = inPlay && GAMEPAD_LANE_BUTTONS[lane]!.some((b) => buttonDown(pad, b));
        if (down !== prev[lane]) this.padLane(player, lane, down);
        prev[lane] = down;
      }
      this.padPrev[player] = prev;
      const side = this.sides[player];
      for (const dir of side?.sticks.poll([pad]) ?? []) this.swipe(side, dir, true, true);
    });
    for (const player of [0, 1] as const) {
      if (active.length > player) continue;
      for (let lane = 0; lane < 4; lane += 1) if (this.padPrev[player]?.[lane]) this.padLane(player, lane, false);
      this.padPrev[player] = [false, false, false, false];
    }
    const startEdge = startNow && !this.padStartPrev;
    this.padStartPrev = startNow;

    const nav = { up: false, down: false, left: false, right: false, confirm: false, back: false };
    if (!inPlay) {
      for (const pad of active) {
        const x = pad.axes?.[0] ?? 0;
        const y = pad.axes?.[1] ?? 0;
        if (buttonDown(pad, 12) || y < -0.55) nav.up = true;
        if (buttonDown(pad, 13) || y > 0.55) nav.down = true;
        if (buttonDown(pad, 14) || x < -0.55) nav.left = true;
        if (buttonDown(pad, 15) || x > 0.55) nav.right = true;
        if (buttonDown(pad, 0)) nav.confirm = true;
        if (buttonDown(pad, 1)) nav.back = true;
      }
    }
    const fire: NavDir[] = [];
    for (const d of ['up', 'down', 'left', 'right'] as const) {
      if (nav[d] && !this.padNavPrev[d]) {
        fire.push(d);
        this.padNavAt[d] = now;
        this.padNavRepeat[d] = now;
      } else if (nav[d] && now - this.padNavAt[d] >= 380 && now - this.padNavRepeat[d] >= 140) {
        fire.push(d);
        this.padNavRepeat[d] = now;
      }
      this.padNavPrev[d] = nav[d];
    }
    const confirmEdge = nav.confirm && !this.padNavPrev.confirm;
    const backEdge = nav.back && !this.padNavPrev.back;
    this.padNavPrev.confirm = nav.confirm;
    this.padNavPrev.back = nav.back;

    if (this.phase === 'play' && startEdge) this.setPaused(true);
    else if (this.phase === 'paused' && startEdge) this.setPaused(false);
    if (this.phase === 'faceoff' && startEdge) this.beginCount();
    if (inPlay) return;
    if (this.phase === 'loading') {
      if (backEdge) this.close();
      return;
    }
    if (active.length && !this.padFocus?.isConnected) this.padEnsureFocus();
    for (const d of fire) this.padMove(d);
    if (confirmEdge || (startEdge && (this.phase === 'setup' || this.phase === 'results'))) {
      const cur = this.padEnsureFocus();
      const act = cur?.dataset.act;
      if (act) {
        void this.act(act);
        this.padFocus = null;
        if (this.phase === 'setup' || this.phase === 'results' || this.phase === 'paused') {
          const again = this.padButtons().find((b) => b.dataset.act === act);
          this.padSetFocus(again ?? null);
          if (!again) this.padEnsureFocus();
        }
      }
    }
    if (backEdge) {
      if (this.phase === 'paused') this.setPaused(false);
      else if (this.phase === 'setup' || this.phase === 'results') this.close();
      this.padFocus = null;
    }
  }
}
