/** Versus, online and on one computer: the opening splash, what the scores set off during the song, and the result. */
import { characterHypeVocal, characterPeakVocal, countdownVocal } from '../sound/barks';
import type { CharacterId, OutfitId } from '../dancers/characters';
import { DEEP, GOLD, LAST_RED } from './art';
import { EFFECT_CHOICES } from './choices';
import { Moment } from './moment';
import { Fx, shout, STAMP_AT, type ResultRowLook, type SplashTimes } from './paint';
import { EffectShow, type EffectHost } from './show';
import { PART_S, splashTimes } from './times';
import { countdownAt, countStep, COUNT_FROM, LeadWatch, SLAM_REST_MS, StreakWatch } from './watch';

const RESULT_S = 3.4;

export interface SplashPlan {
  you: CharacterId;
  rival: CharacterId;
  tags: readonly [string, string];
  tape: string;
  spoken: readonly CharacterId[];
  /** Keep clear at the bottom, for a note or button. */
  foot?: number;
  under?: boolean;
}

/** The splash holds its last picture until `part` is called. */
export interface Splash {
  part(over: HTMLElement): void;
  stop(): void;
}

export interface VersusPlayer {
  who: CharacterId;
  score: number;
  combo: number;
  accuracy: number;
  gone: boolean;
  outfit?: OutfitId;
}

export interface VersusResult {
  /** Good news for whoever holds this screen. */
  win: boolean;
  winner: CharacterId;
  loser: CharacterId | null;
  rows: readonly ResultRowLook[];
  stamp: string;
}

export class VersusEffects {
  readonly show: EffectShow;
  private readonly fx: Fx;
  private lead = new LeadWatch();
  private streaks: StreakWatch[] = [];
  private slammed: number[] = [];
  /** Two players share the screen, so nobody is "you". */
  private shared = false;
  private players: readonly VersusPlayer[] = [];
  private close = false;
  private counted = 0;
  private warned = false;
  private moment: Moment | null = null;

  constructor(private readonly host: EffectHost) {
    this.show = new EffectShow(host);
    this.fx = new Fx(this.show.art);
  }

  get running(): boolean {
    return this.show.running;
  }

  /** Fetch what a match needs while its song loads. */
  warm(cast: readonly CharacterId[]): void {
    for (const id of new Set(cast)) for (const kind of ['pose', 'bust', 'cut', 'win', 'loss'] as const) this.show.art.load(kind, id);
  }

  splash(mount: HTMLElement, plan: SplashPlan): Splash {
    this.moment?.stop();
    this.warm([plan.you, plan.rival]);
    const { fx } = this;
    const natural = splashTimes(plan.spoken);
    const times: SplashTimes = { ...natural, part: Infinity, end: Infinity };
    mount.dataset.splash = '1';
    const moment = new Moment(mount, {
      under: plan.under,
      length: () => times.end,
      draw: (g, w, h, t) => {
        fx.calm = this.host.calm() || this.host.focus();
        fx.splash(g, w, h, t, { ...plan, times, foot: plan.foot ?? 0 });
      },
      cues: [
        [0, () => this.host.sound('line')],
        [times.first, () => this.host.sound('card', 0)],
        [times.second, () => this.host.sound('card', 1)],
        [times.impact, () => this.host.sound('impact')],
      ],
    });
    this.moment = moment;
    const clear = (): void => void delete mount.dataset.splash;
    void moment.done.then(clear);
    return {
      stop: () => moment.stop(),
      part: (over) => {
        moment.jump(natural.impact + 0.3);
        times.part = moment.time;
        times.end = times.part + PART_S;
        moment.moveTo(over);
        clear();
        this.host.sound('part');
      },
    };
  }

  /** `boards` are the lanes on screen: one online, two on a shared computer. */
  begin(mount: HTMLElement, boards: () => readonly DOMRect[], shared: boolean): void {
    this.shared = shared;
    this.lead = new LeadWatch();
    this.streaks = [];
    this.slammed = [];
    this.players = [];
    this.close = this.warned = false;
    this.counted = 0;
    this.show.start(mount, boards);
  }

  /** The scores, whenever they are news. Online the first player is the one at this screen. */
  update(players: readonly VersusPlayer[]): void {
    if (!this.running) return;
    this.players = players;
    const now = performance.now();
    const news = this.lead.feed(players.map((p) => (p.gone ? null : p.score)), now);
    if (news) this.leads(news.leader, news.comeback);
    players.forEach((p, i) => {
      const reached = (this.streaks[i] ??= new StreakWatch()).feed(p.combo);
      // My own streak online comes with the game's own combo cheer, see `cheer`.
      if (reached && !p.gone && (i || this.shared)) this.streak(i, reached);
    });
  }

  private leads(i: number, comeback: boolean): void {
    const { host, show } = this;
    const { who } = this.players[i]!;
    const mine = this.shared || i === 0;
    const side = this.shared ? (i as 0 | 1) : i ? 1 : 0;
    const flash = (): void => {
      show.show('sweep', 0.75, { side, color: DEEP[who] });
      host.sound(mine ? 'lead' : 'fall');
      host.duck(0.75, 0.25);
    };
    // During the last count the numbers keep the wall, so the colour says it alone.
    if (show.fuse) return flash();
    show.line(0.35, flash, true);
    const word = comeback && mine ? 'COMEBACK' : this.shared ? 'TAKES\nTHE LEAD' : `${shout(who)}\nLEADS`;
    this.ring(i);
    show.call(word, DEEP[who], { board: this.shared ? i : undefined, voice: comeback && mine ? characterPeakVocal(who) : null });
  }

  /** Online, whoever took the lead or lost it to you calls. Two players on one screen have no spare room. */
  private ring(i: number): void {
    if (this.shared) return;
    const best = this.players.reduce((top, p, k, all) => (k && !p.gone && p.score > (all[top]?.score ?? -1) ? k : top), 0);
    const rival = this.players[i || best];
    if (rival && (i || best)) this.host.window('call', { who: rival.who, outfit: rival.outfit, ahead: i > 0 }, 1.3);
  }

  private streak(i: number, count: number): void {
    if (EFFECT_CHOICES.streak !== 'slash' || this.show.fuse) return;
    const p = this.players[i];
    if (!p) return;
    const side = this.shared ? (i as 0 | 1) : i ? 1 : 0;
    this.show.streak({ side, who: p.who, word: String(count), small: 'STREAK', outfit: p.outfit, board: this.shared ? i : undefined }, count);
    if (count !== 100) return;
    if (p.accuracy >= 100) this.show.call('PERFECT\nRUN', '#7a35d8', { board: this.shared ? i : undefined });
    else if (i === 0 && !this.shared) this.show.call('ON\nFIRE', DEEP[p.who], { voice: characterHypeVocal(p.who) });
  }

  /** A Slam landed on board `i`. Songs full of them only cut in now and then. */
  slam(i: number, who: CharacterId, outfit?: OutfitId): void {
    const now = performance.now();
    if (!this.running || this.show.fuse || EFFECT_CHOICES.streak !== 'slash' || now - (this.slammed[i] ?? -Infinity) < SLAM_REST_MS) return;
    this.slammed[i] = now;
    this.show.slam({ side: this.shared ? (i as 0 | 1) : 0, who, word: 'SLAM!', outfit, board: this.shared ? i : undefined });
  }

  /** My combo cheer online. False leaves it to the game's silent pop-in. */
  cheer(who: CharacterId, count: number, outfit: OutfitId): boolean {
    if (!this.running || this.shared || EFFECT_CHOICES.streak !== 'slash' || this.host.focus()) return false;
    const me = this.players[0];
    this.players = [{ who, score: me?.score ?? 0, combo: count, accuracy: me?.accuracy ?? 0, gone: false, outfit }, ...this.players.slice(1)];
    this.streak(0, count);
    this.host.window('cam', { who, outfit }, 0.9);
    return true;
  }

  /** Once per frame during the song. `end` is the last note. */
  frame(now: number, time: number, bpm: number, first: number, end: number): void {
    const { show } = this;
    if (!this.running) return;
    show.beat = ((time - first) * bpm) / 60;
    this.neckAndNeck(time, end);
    this.count(time, end, bpm);
    show.tick(now);
  }

  private neckAndNeck(time: number, end: number): void {
    if (this.close || time < end * 0.6 || time > end - 15) return;
    const scores = this.players.filter((p) => !p.gone).map((p) => p.score).sort((a, b) => b - a);
    if (scores.length < 2 || scores[0]! <= 0) return;
    if (scores[0]! - scores[1]! > scores[0]! * 0.015) return;
    this.close = true;
    this.show.call('NECK\nAND NECK', LAST_RED);
  }

  private count(time: number, end: number, bpm: number): void {
    const { show, host } = this;
    if (end < 20) return;
    if (!this.warned && time > end - countStep(bpm) * COUNT_FROM - 2.2) {
      this.warned = true;
      show.dropQueue();
      show.call('LAST\nCHANCE', LAST_RED, { keep: true });
    }
    const at = countdownAt(time, end, bpm);
    const ahead = this.players.reduce((best, p, i, all) => (!p.gone && p.score > (all[best]?.score ?? -1) ? i : best), 0);
    show.fuse = at && { left: at.left, u: at.u, n: at.n, color: at.n <= 3 ? '#ff2447' : (this.players[ahead] && DEEP[this.players[ahead].who]) || GOLD };
    if (!at || at.n === this.counted) return;
    this.counted = at.n;
    host.sound(at.n <= 3 ? 'lastTick' : 'tick');
    if (at.n <= 3) host.say(countdownVocal(String(at.n) as '1' | '2' | '3'));
  }

  /** The song is over or was left. */
  end(): void {
    this.show.end();
  }

  /** The winner takes the screen, over the results page. Returns seconds until the stamp, or 0 when it does not play. */
  result(mount: HTMLElement, look: VersusResult): number {
    if (EFFECT_CHOICES.results !== 'stamp') return 0;
    const { host } = this;
    this.warm([look.winner, ...(look.loser ? [look.loser] : [])]);
    this.moment?.stop();
    const moment = (this.moment = new Moment(mount, {
      length: () => RESULT_S,
      fade: 0.3,
      skip: () => moment.jump(RESULT_S - 0.3),
      draw: (g, w, h, t) => {
        this.fx.calm = host.calm() || host.focus();
        this.fx.results(g, w, h, t, look);
      },
      cues: [
        [0.13, () => host.sound('impact')],
        [STAMP_AT, () => host.sound('stamp')],
        [STAMP_AT + 0.05, () => host.sound(look.win ? 'win' : 'lose')],
      ],
    }));
    return STAMP_AT;
  }

  /** Leaving altogether. */
  clear(): void {
    this.moment?.stop();
    this.moment = null;
    this.show.end();
    this.show.art.clear();
  }
}
