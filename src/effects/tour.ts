/** Tour: the stop's opening against Static, its enemies, her lines, a low groove, Second Wind, the last chance and the result. */
import { characterHypeVocal, countdownVocal } from '../sound/barks';
import type { CharacterId, OutfitId } from '../dancers/characters';
import type { StageScene } from '../stage/render';
import { FIGHT_LINES, FOE_TEXT, type Boss, type FightEvent, type FoeId } from '../tour/fight';
import { DEEP, LAST_RED } from './art';
import { EFFECT_CHOICES } from './choices';
import { Moment } from './moment';
import { shout, STAMP_AT, type SplashTimes } from './paint';
import { EffectShow, type EffectHost } from './show';
import type { StopLook } from './static-paint';
import { splashTimes } from './times';
import { countdownAt, countStep, COUNT_FROM, SLAM_REST_MS } from './watch';

const LOW = 25;
const QUOTE_S = 3;
const RESULT_S = 3.4;

/** Words on the wall for things her upgrades do. The small label the game already shows stays. */
const PROCS: readonly [RegExp, string, string][] = [
  [/^Jackpot/, 'JACKPOT', '#a86400'],
  [/^Encore/, 'ENCORE', '#7a35d8'],
  [/^Crowd Surf/, 'CROWD\nSURF', '#16845a'],
  [/^Shield up/, 'SHIELD\nUP', '#2465c8'],
];

export class TourEffects {
  readonly show: EffectShow;
  private boss: Boss | null = null;
  private lead: CharacterId = 'neon';
  private restored = false;
  private spoke = false;
  private warned = false;
  private warning = false;
  private counted = 0;
  private beaten = -1;
  private calledAt = -Infinity;
  private slammedAt = -Infinity;
  private moment: Moment | null = null;

  constructor(private readonly host: EffectHost) {
    this.show = new EffectShow(host);
  }

  /** Lead against whoever Static has. Resolves when it has ended or was skipped. */
  intro(mount: HTMLElement, plan: { lead: CharacterId; boss: Boss; tape: string; tags: readonly [string, string]; names: () => void }): Promise<void> {
    const { host, show } = this;
    const { lead, boss } = plan;
    this.moment?.stop();
    for (const id of [lead, boss.id]) for (const kind of ['pose', 'bust', 'win', 'loss'] as const) show.art.load(kind, id);
    const times: SplashTimes = splashTimes([lead, boss.id]);
    show.fx.headliner = boss.headliner;
    let open = (): void => {};
    const parted = new Promise<void>((resolve) => (open = resolve));
    const moment = (this.moment = new Moment(mount, {
      length: () => times.end,
      skip: () => moment.jump(times.part),
      draw: (g, w, h, t) => {
        show.fx.calm = host.calm() || host.focus();
        show.fx.splash(g, w, h, t, { you: lead, rival: boss.id, tags: plan.tags, tape: plan.tape, times, foot: 0 });
      },
      cues: [
        [0, () => host.sound('line')],
        [times.first, () => { host.sound('card'); plan.names(); }],
        [times.second, () => { host.sound('static'); host.broken(boss.id); }],
        [times.impact, () => host.sound('impact')],
        [times.part, () => { host.sound('part'); open(); }],
      ],
    }));
    // Resolves as the picture splits, so the stage is there behind it. Also when it is stopped early.
    this.skipIntro = () => moment.jump(times.part);
    return Promise.race([parted, moment.done]);
  }

  skipIntro = (): void => {};

  begin(mount: HTMLElement, board: () => DOMRect, lead: CharacterId, boss: Boss | null): void {
    this.lead = lead;
    this.boss = boss;
    this.restored = this.spoke = this.warned = this.warning = false;
    this.counted = 0;
    this.beaten = -1;
    this.slammedAt = -Infinity;
    this.show.fx.headliner = boss?.headliner ?? false;
    this.moment?.moveTo(mount);
    this.show.start(mount, () => [board()]);
  }

  readonly wall = (scene: StageScene): void => this.show.wall(scene);

  fight(event: FightEvent, name: FoeId): void {
    const { show, host, boss } = this;
    if (!show.running || !boss) return;
    if (event === 'hit') host.sound('nick');
    else if (event === 'jump') host.sound('jump');
    else if (event === 'arrive') {
      show.line(1.6, () => {
        const text = FOE_TEXT[name];
        show.show('foe', 1.5, { name, trick: `${text[0]!.toUpperCase()}${text.slice(1).replace(/\.$/, '')}` });
        host.sound('arrive');
        host.duck(0.6, 0.45);
      });
    } else {
      show.line(0.8, () => {
        show.show('pop', 0.78, { who: this.lead, foe: name });
        host.sound('pop');
        host.duck(0.65, 0.3);
      }, true);
      if (event === 'restore') this.restore(boss.id);
    }
  }

  private restore(id: CharacterId): void {
    const { show, host } = this;
    this.restored = true;
    show.fuse = null;
    show.line(1.9, () => {
      show.show('sweep', 1.1, { color: DEEP[id], side: 1 });
      show.show('call', 1.85, { word: `${shout(id)}\nIS BACK`, color: DEEP[id] });
      host.sound('restored');
      host.duck(0.5, 1.2);
    }, true);
    this.quote(false);
  }

  private quote(bad: boolean): void {
    const { show, host, boss } = this;
    if (!boss) return;
    show.line(QUOTE_S + 0.1, () => {
      show.show('quote', QUOTE_S, { who: boss.id, bad, text: FIGHT_LINES[boss.id][bad ? 0 : 1] });
      if (bad) host.broken(boss.id);
      else host.say(characterHypeVocal(boss.id));
      host.duck(0.65, 1.2);
    }, !bad);
  }

  /** Something her upgrades did, from the rules. */
  proc(label: string): void {
    const { show, host } = this;
    if (!show.running) return;
    if (label === 'Second Wind') {
      show.dropQueue();
      show.line(1.6, () => {
        show.show('sweep', 0.9, { color: '#ffe56a', side: 0 });
        show.show('call', 1.55, { word: 'SECOND\nWIND', color: '#a86400' });
        host.sound('wind');
        host.duck(0.45, 0.8);
      }, true);
      return;
    }
    const hit = PROCS.find(([label_]) => label_.test(label));
    const now = performance.now();
    // Some of these come every few seconds.
    if (!hit || now - this.calledAt < 9000) return;
    this.calledAt = now;
    show.call(hit[1], hit[2]);
  }

  /** A Slam landed. Songs full of them only cut in now and then. */
  slam(who: CharacterId, outfit: OutfitId): void {
    const now = performance.now();
    if (!this.show.running || this.show.fuse?.n || EFFECT_CHOICES.streak !== 'slash' || now - this.slammedAt < SLAM_REST_MS) return;
    this.slammedAt = now;
    this.show.slam({ side: 0, who, word: 'SLAM!', outfit });
  }

  /** My combo cheer. False leaves it to the game's silent pop-in. */
  cheer(who: CharacterId, count: number, outfit: OutfitId): boolean {
    if (!this.show.running || EFFECT_CHOICES.streak !== 'slash' || this.host.focus()) return false;
    if (!this.show.fuse?.n) this.show.streak({ side: 0, who, word: String(count), small: 'STREAK', outfit }, count);
    this.host.window('cam', { who, outfit }, 0.9);
    return true;
  }

  /** Once per frame. `end` is the last note of this stop, `left` how many enemies are still to pop. */
  frame(now: number, s: { time: number; start: number; end: number; bpm: number; first: number; groove: number; left: number; warning?: { lane: number; left: number } | null }): void {
    const { show, host } = this;
    if (!show.running) return;
    const beat = ((s.time - s.first) * s.bpm) / 60;
    show.beat = beat;
    if (this.boss && !this.spoke && s.time > s.start + 1) {
      this.spoke = true;
      this.quote(true);
    }
    const chance = this.boss !== null && !this.restored && s.left > 0;
    if (chance && !this.warned && s.time > s.end - countStep(s.bpm) * COUNT_FROM - 2.2) {
      this.warned = true;
      show.dropQueue();
      show.call('LAST\nCHANCE', LAST_RED, { keep: true });
    }
    const at = chance ? countdownAt(s.time, s.end, s.bpm) : null;
    const { warning } = s;
    if (warning && this.boss && !this.warning) host.sound('nick');
    this.warning = Boolean(warning);
    host.window('static', warning && this.boss ? { who: this.boss.id, lane: warning.lane, left: (warning.left * s.bpm) / 60 } : null);
    const pulse = beat - Math.floor(beat);
    const low = s.groove > 0 && s.groove < LOW;
    show.fuse = at
      ? { left: at.left, u: at.u, n: at.n, color: at.n <= 3 ? '#ff2447' : '#ffe56a' }
      : low ? { left: Math.max(0.02, s.groove / LOW), u: pulse, color: '#ff2447' } : null;
    if (at && at.n !== this.counted) {
      this.counted = at.n;
      host.sound(at.n <= 3 ? 'lastTick' : 'tick');
      if (at.n <= 3) host.say(countdownVocal(String(at.n) as '1' | '2' | '3'));
    }
    const bar = Math.floor(beat / 2);
    if (low && !at && bar !== this.beaten) host.sound('beat');
    this.beaten = bar;
    show.tick(now);
  }

  end(): void {
    this.show.end();
  }

  /** Over the screen that comes next. Returns seconds until the stamp, or 0 when it does not play. */
  result(mount: HTMLElement, look: StopLook): number {
    if (EFFECT_CHOICES.results !== 'stamp') return 0;
    const { host, show } = this;
    this.moment?.stop();
    for (const kind of ['win', 'loss'] as const) show.art.load(kind, look.you);
    const moment = (this.moment = new Moment(mount, {
      length: () => RESULT_S,
      fade: 0.3,
      skip: () => moment.jump(RESULT_S - 0.3),
      draw: (g, w, h, t) => {
        show.fx.calm = host.calm() || host.focus();
        show.fx.stop(g, w, h, t, look);
      },
      cues: [
        [0.13, () => host.sound(look.win ? 'impact' : 'out')],
        [STAMP_AT, () => host.sound('stamp')],
        [STAMP_AT + 0.05, () => host.sound(look.win ? 'win' : 'lose')],
      ],
    }));
    return STAMP_AT;
  }

  clear(): void {
    this.moment?.stop();
    this.moment = null;
    this.show.end();
    this.show.art.clear();
  }
}
