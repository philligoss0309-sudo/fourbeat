/**
 * Battle mode's rules: two dancers trade turns on the board, throw attacks in the quiet part, block them with a swipe,
 * and play the drop with whatever got through. Drawing, sound and input live in `mode.ts`.
 *
 * All positions are in beats from the song's first bar line. An attack only changes what a player sees: notes, their
 * speed and their timing never move.
 */
import { Run, type RunRules } from '../rules/game';
import type { Move } from '../rules/swipes';
import type { BattleNews } from './link';
import type { Difficulty, JudgementName, Note, TrackId } from '../rules/types';

export type Seat = 0 | 1;
export const YOU: Seat = 0;
export const RIVAL: Seat = 1;
export const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

export type AttackId = 'static' | 'blackout' | 'quake' | 'fog';
export interface AttackSpec {
  name: string;
  /** The swipe that throws it, and the same one blocks it. */
  move: Move;
  what: string;
  /** The broken-sound enemy that carries it. */
  foe: 'Skip' | 'Mute' | 'Hum' | 'Clip';
}
export const ATTACKS: Readonly<Record<AttackId, AttackSpec>> = {
  static: { name: 'Static', move: 'left', what: 'Snow over the lanes', foe: 'Clip' },
  blackout: { name: 'Blackout', move: 'up', what: 'Lights out', foe: 'Mute' },
  fog: { name: 'Fog', move: 'down', what: 'Half the time to react', foe: 'Skip' },
  quake: { name: 'Quake', move: 'right', what: 'The board rocks', foe: 'Hum' },
};
export const ATTACK_LIST = Object.keys(ATTACKS) as AttackId[];
export const attackFor = (move: Move): AttackId => ATTACK_LIST.find((id) => ATTACKS[id].move === move)!;

/** Where a song's battle falls, in beats from its first bar line. */
export interface BattleForm {
  trackId: TrackId;
  /** The music starts here. */
  lead: number;
  trade: number;
  quiet: number;
  drop: number;
  /** The downbeat both players slam on. */
  finish: number;
}
/** Barefoot Drift: its drums stop for bars 25 to 32. */
export const BAREFOOT: BattleForm = { trackId: 'sage-02', lead: 24, trade: 32, quiet: 96, drop: 128, finish: 160 };
/** The songs a battle can be played on, by track id. */
export const BATTLE_FORMS: Readonly<Record<string, BattleForm>> = { [BAREFOOT.trackId]: BAREFOOT };
export const TURN = 8;
/** The match is over this many beats after the last slam. */
export const TAIL = 4;
/** A turn's last beats are left for the swipe that passes the board. */
const HAND_OFF = 6;
const HAND_CLEAR = 0.6;
/** Steps of one throw, in beats from the start of its half. */
export const THROW = { aim: 2, launch: 8, show: 10.4, open: 12, land: 16 } as const;

export interface Part { from: number; to: number; who: Seat | null; name: 'turn' | 'quiet' | 'drop' }
export function partsOf(form: BattleForm, first: Seat = YOU): Part[] {
  const parts: Part[] = [];
  for (let at = form.trade, i = 0; at < form.quiet; at += TURN, i += 1) parts.push({ from: at, to: at + TURN, who: i % 2 ? other(first) : first, name: 'turn' });
  parts.push({ from: form.quiet, to: form.drop, who: null, name: 'quiet' }, { from: form.drop, to: form.finish + TAIL, who: null, name: 'drop' });
  return parts;
}

/** A block may be this far off, and this close is perfect and sends the attack back. */
export const BLOCK_WINDOW = 0.17;
export const BLOCK_PERFECT = 0.055;
export const POINTS = { turn: 1000, note: 100, quiet: 50, block: 250, landed: 250, slam: 300 } as const;
const QUALITY: Record<Exclude<JudgementName, 'miss'>, number> = { perfect: 1, great: 0.75, good: 0.5 };

export interface Throw {
  by: Seat;
  to: Seat;
  /** Start of its half of the quiet part. */
  at: number;
  land: number;
  attack: AttackId | null;
  result: 'landed' | 'blocked' | 'returned' | null;
}
/** Something that got through, and when it is on that player's board. */
export interface Effect { attack: AttackId; from: number; to: number }

export type BattleEvent =
  | { type: 'turn'; who: Seat }
  | { type: 'hand'; by: Seat }
  | { type: 'trade'; leader: Seat }
  | { type: 'aim'; by: Seat }
  | { type: 'pick'; by: Seat; attack: AttackId }
  | { type: 'launch'; throw: Throw }
  | { type: 'open'; throw: Throw }
  | { type: 'tick'; step: number }
  | { type: 'land'; throw: Throw }
  | { type: 'block'; throw: Throw }
  | { type: 'drop' }
  | { type: 'over'; winner: Seat | null };

/** How the computer plays at each level: chance to miss, to miss under an attack, to be perfect, to block, to send back. */
export const RIVAL_SKILL: Readonly<Record<Difficulty, { miss: number; hurt: number; perfect: number; block: number; back: number }>> = {
  chill: { miss: 0.16, hurt: 0.42, perfect: 0.5, block: 0.28, back: 0.06 },
  normal: { miss: 0.09, hurt: 0.34, perfect: 0.6, block: 0.42, back: 0.14 },
  hard: { miss: 0.06, hurt: 0.27, perfect: 0.68, block: 0.52, back: 0.2 },
  expert: { miss: 0.035, hurt: 0.2, perfect: 0.76, block: 0.62, back: 0.27 },
};

export class Player {
  readonly run = new Run();
  effects: Effect[] = [];
  blocks = 0;
  landed = 0;
  readonly points = new Map<Note, number>();
  /** What the turns were worth, for deciding who throws first. */
  trade = 0;
  constructor(readonly seat: Seat) {}

  get score(): number {
    return this.run.score.score;
  }
  effectAt(beat: number): Effect | undefined {
    return this.effects.find((e) => beat >= e.from && beat < e.to);
  }
}

export interface BattleSetup {
  form: BattleForm;
  /** The song's own chart for this level. */
  notes: readonly Note[];
  bpm: number;
  barOffset: number;
  difficulty: Difficulty;
  random?: () => number;
  /** Who has the first turn. */
  first?: Seat;
  /** The rival is a person at another screen: nothing they do is made up here, it all arrives through `hear`. */
  remote?: { tell(news: BattleNews): void };
}
/** Points this far apart are still an equal trade, because rounding the notes' shares can leave a point or two. */
const EVEN_TRADE = 10;
/** How long, in beats, the player who decides waits for the other one's trade. */
const TRADE_WAIT = 2;
/** A rival's score that stays different for this long, in seconds, is corrected. News in flight explains anything shorter. */
const SCORE_PATIENCE = 1.5;
/** A throw has to arrive this many beats before it lands. */
const LATEST_THROW = 2;

export class Battle {
  readonly players: readonly [Player, Player] = [new Player(YOU), new Player(RIVAL)];
  readonly parts: readonly Part[];
  throws: Throw[] = [];
  leader: Seat | null = null;
  over = false;
  winner: Seat | null = null;
  onEvent: (event: BattleEvent) => void = () => {};
  private readonly random: () => number;
  private readonly said = new Set<string>();
  private readonly plans = new Map<Note, number | null>();
  private readonly quietNotes: Note[] = [];
  private told = 0;
  /** Everything but notes, in case the other player missed it. */
  private readonly log: BattleNews[] = [];
  private rivalTrade: number | null = null;
  private scoreOffAt: number | null = null;
  private clock = 0;

  constructor(readonly setup: BattleSetup) {
    this.random = setup.random ?? Math.random;
    this.parts = partsOf(setup.form, setup.first);
    const { form } = setup;
    const chart = setup.notes.map((note) => ({ note, beat: this.beatOf(note.time) }));
    let last = -Infinity;
    for (const { note, beat } of chart) {
      // Only what a player can follow while watching a throw: at most one plain note a beat.
      if (beat < form.quiet || beat >= form.drop || beat - last < 0.9) continue;
      last = beat;
      this.quietNotes.push(plain(note));
    }
    for (const player of this.players) {
      const notes: Note[] = [];
      const add = (note: Note, points: number): void => {
        notes.push(note);
        player.points.set(note, points);
      };
      for (const part of this.parts) {
        if (part.who === player.seat) {
          const mine = chart.filter(({ beat }) => beat >= part.from - 0.01 && beat < part.from + HAND_OFF - HAND_CLEAR).map(({ note }) => plain(note));
          mine.push(this.move(part.from + HAND_OFF, player.seat === YOU ? 2 : 1, player.seat === YOU ? 'right' : 'left'));
          // Every turn is worth the same, however many notes the song gives it.
          for (const note of mine) add(note, POINTS.turn / mine.length);
        } else if (part.name === 'drop') {
          for (const { note, beat } of chart) if (beat >= form.drop + 0.99 && beat < form.finish - 1.4) add(plain(note), POINTS.note);
        }
      }
      add(this.move(form.finish, 1, 'slam'), POINTS.slam);
      notes.sort((a, b) => a.time - b.time);
      player.run.rules = this.scoring(player);
      player.run.load(notes, { bpm: setup.bpm, duration: Infinity, difficulty: setup.difficulty, mode: 'synth' });
    }
  }

  timeOf(beat: number): number {
    return this.setup.barOffset + (beat * 60) / this.setup.bpm;
  }
  beatOf(time: number): number {
    return ((time - this.setup.barOffset) * this.setup.bpm) / 60;
  }

  /** Who the board belongs to at this beat, or null when both are in play. */
  turnAt(beat: number): Seat | null {
    return this.parts.find((p) => beat >= p.from && beat < p.to)?.who ?? null;
  }
  /** The attack a player may choose now. */
  aiming(seat: Seat, beat: number): Throw | null {
    return this.throws.find((t) => t.by === seat && beat >= t.at + THROW.aim && beat < t.at + THROW.launch) ?? null;
  }
  /** The attack coming at a player, from the moment it is thrown. */
  incoming(seat: Seat, beat: number): Throw | null {
    return this.throws.find((t) => t.to === seat && !t.result && beat >= t.at + THROW.launch && beat < t.land + (t.attack ? 3 : 0)) ?? null;
  }

  press(seat: Seat, lane: number, time: number): JudgementName | null {
    const { run } = this.players[seat];
    const hit = run.tryHit(lane, time);
    if (hit) return hit;
    // Tapping along while the rival plays, aims or an attack comes in costs nothing.
    const beat = this.beatOf(time);
    const soon = run.notes.some((note) => !note.judged && Math.abs(note.time - time) < 0.6);
    if (soon && !(this.incoming(seat, beat) && beat > this.incoming(seat, beat)!.land - 1.5)) run.whiff(lane, time);
    return null;
  }

  /** True when the swipe did something: threw, blocked, or played a note. */
  swipe(seat: Seat, move: Move, time: number): boolean {
    if (this.over) return false;
    const beat = this.beatOf(time);
    const coming = this.incoming(seat, beat);
    if (coming?.attack && ATTACKS[coming.attack].move === move) {
      const off = Math.abs(this.timeOf(coming.land) - time);
      if (off <= BLOCK_WINDOW) {
        this.block(coming, off <= BLOCK_PERFECT);
        return true;
      }
    }
    if (this.pick(seat, attackFor(move), beat)) return true;
    return move !== 'down' && this.players[seat].run.swipe(move, time) !== null;
  }

  pick(seat: Seat, attack: AttackId, beat: number): boolean {
    const mine = this.aiming(seat, beat);
    if (!mine) return false;
    if (mine.attack !== attack) {
      mine.attack = attack;
      this.onEvent({ type: 'pick', by: seat, attack });
    }
    return true;
  }

  /** Moves the match to this song time. `pressed` is your lanes. */
  step(time: number): void {
    if (this.over || !Number.isFinite(time)) return;
    const { form } = this.setup;
    const beat = this.beatOf(time);
    for (const part of this.parts) if (part.who !== null) this.once(`turn${part.from}`, beat, part.from - 1.8, { type: 'turn', who: part.who });
    if (beat >= form.quiet - 1 && this.leader === null) this.decideLeader(beat);
    for (const t of this.throws) this.stepThrow(t, beat, time);
    this.once('drop', beat, form.drop + 1.2, { type: 'drop' });
    const { remote } = this.setup;
    if (!remote) this.playRival(time, beat);
    this.clock = time;
    for (const player of this.players) {
      if (!remote || player.seat === YOU) player.run.update(time);
      for (const part of this.parts) {
        if (part.who !== player.seat || beat < part.from + HAND_OFF - 1 || this.said.has(`hand${part.from}`)) continue;
        const at = this.timeOf(part.from + HAND_OFF);
        if (!player.run.notes.some((n) => n.flick && n.judged && Math.abs(n.time - at) < 0.01)) continue;
        this.said.add(`hand${part.from}`);
        this.onEvent({ type: 'hand', by: player.seat });
      }
    }
    if (remote) this.tellNotes();
    if (beat >= form.finish + TAIL) this.finish();
  }

  private once(key: string, beat: number, at: number, event: BattleEvent): void {
    if (beat < at || this.said.has(key)) return;
    this.said.add(key);
    // A stalled tab comes back late. Old news stays unsaid.
    if (beat < at + 3) this.onEvent(event);
  }

  /** Against the computer it is settled here. Between two people, whoever had the first turn settles it for both. */
  private decideLeader(beat: number): void {
    const { form, remote, first = YOU } = this.setup;
    const [you, rival] = this.players;
    if (!remote) return this.openQuiet(rival.score > you.score + EVEN_TRADE ? RIVAL : YOU);
    if (!this.said.has('trade')) {
      this.said.add('trade');
      this.tell({ k: 'trade', v: you.score });
      you.trade = you.score;
    }
    if (first !== YOU || (this.rivalTrade === null && beat < form.quiet - 1 + TRADE_WAIT)) return;
    const theirs = this.rivalTrade ?? rival.score;
    // Going second is the harder seat, so an equal trade is theirs.
    const leader = you.trade > theirs + EVEN_TRADE ? YOU : RIVAL;
    this.tell({ k: 'lead', mine: leader === YOU });
    this.openQuiet(leader);
  }

  private tell(news: BattleNews): void {
    if (news.k !== 'note') this.log.push(news);
    this.setup.remote?.tell(news);
  }

  private tellNotes(): void {
    const { hitSamples } = this.players[YOU].run;
    for (; this.told < hitSamples.length; this.told += 1) {
      const { time, lane, judgement } = hitSamples[this.told]!;
      this.tell({ k: 'note', t: Math.round(time * 1000), l: lane, j: judgement });
    }
  }

  /** Says everything that decides the match again, after either connection was lost. Hearing it twice changes nothing. */
  retell(): void {
    for (const news of this.log) this.setup.remote?.tell(news);
  }

  /** News from the other player's game. */
  hear(news: BattleNews): void {
    if (!this.setup.remote || this.over) return;
    const { run } = this.players[RIVAL];
    if (news.k === 'note') {
      // Their passing swipe points at this player's board, so on this screen it sits in another lane.
      const note = run.notes.find((n) => !n.judged && Math.abs(n.time * 1000 - news.t) < 1 && (n.flick || n.lane === news.l));
      if (note) run.settle(note, news.j);
    } else if (news.k === 'trade') this.rivalTrade ??= this.players[RIVAL].trade = news.v;
    else if (news.k === 'lead') {
      if (this.leader === null && this.setup.first === RIVAL) this.openQuiet(news.mine ? RIVAL : YOU);
    } else {
      const t = this.throws[news.n];
      if (!t || t.result) return;
      if (news.k === 'throw') {
        // Too late to be seen coming is too late to land.
        if (t.by === RIVAL && this.beatOf(this.clock) < t.land - LATEST_THROW) t.attack ??= news.a;
      } else if (t.to === RIVAL) {
        t.attack = news.a;
        if (news.r === 'landed') this.land(t);
        else this.block(t, news.r === 'returned');
      }
    }
  }

  /** What the other game says its player's score is. Lost notes make the two differ for good, news on its way only for a moment. */
  hearScore(score: number): void {
    const { run } = this.players[RIVAL];
    if (run.score.score === score) this.scoreOffAt = null;
    else if (this.scoreOffAt === null) this.scoreOffAt = this.clock;
    else if (this.clock - this.scoreOffAt > SCORE_PATIENCE) {
      run.score.score = score;
      this.scoreOffAt = null;
    }
  }

  private openQuiet(leader: Seat): void {
    const { form } = this.setup;
    if (!this.setup.remote) for (const p of this.players) p.trade = p.score;
    this.leader = leader;
    const half = (form.drop - form.quiet) / 2;
    this.throws = [this.leader, other(this.leader)].map((by, i) => ({ by, to: other(by), at: form.quiet + i * half, land: form.quiet + i * half + THROW.land, attack: null, result: null }));
    // Whoever is about to be thrown at still has the song's few quiet notes to play.
    for (const t of this.throws) {
      const { run, points } = this.players[t.to];
      for (const note of this.quietNotes) {
        const beat = this.beatOf(note.time);
        if (beat < t.at + 0.99 || beat >= t.at + THROW.open - 1) continue;
        const own = { ...note };
        points.set(own, POINTS.quiet);
        run.notes.push(own);
      }
      run.notes.sort((a, b) => a.time - b.time);
    }
    this.onEvent({ type: 'trade', leader: this.leader });
  }

  private stepThrow(t: Throw, beat: number, time: number): void {
    this.once(`aim${t.at}`, beat, t.at + THROW.aim, { type: 'aim', by: t.by });
    const { remote } = this.setup;
    if (!t.attack && !(remote && t.by === RIVAL) && beat >= t.at + (t.by === YOU ? THROW.launch : 5)) {
      // No swipe in time throws Static.
      t.attack = t.by === RIVAL ? ATTACK_LIST[Math.floor(this.random() * ATTACK_LIST.length)]! : 'static';
      this.onEvent({ type: 'pick', by: t.by, attack: t.attack });
    }
    if (remote && t.by === YOU && beat >= t.at + THROW.launch && !this.said.has(`tell${t.at}`)) {
      this.said.add(`tell${t.at}`);
      this.tell({ k: 'throw', n: this.throws.indexOf(t), a: t.attack! });
    }
    // Online an attack that has not arrived yet can't be shown, and one that never does can't land.
    if (!t.attack) return;
    this.once(`launch${t.at}`, beat, t.at + THROW.launch, { type: 'launch', throw: t });
    this.once(`open${t.at}`, beat, t.at + THROW.open, { type: 'open', throw: t });
    for (let step = 0; step < 4; step += 1) this.once(`tick${t.at + step}`, beat, t.at + THROW.open + step, { type: 'tick', step });
    if (t.result) return;
    const off = time - this.timeOf(t.land);
    if (t.to === RIVAL && remote) return; // their game says how it ended
    if (t.to === RIVAL && off >= 0) {
      const skill = RIVAL_SKILL[this.setup.difficulty];
      const roll = this.random();
      if (roll < skill.block) this.block(t, roll < skill.back);
      else this.land(t);
    } else if (off > BLOCK_WINDOW) this.land(t);
  }

  private block(t: Throw, perfect: boolean): void {
    t.result = perfect ? 'returned' : 'blocked';
    const player = this.players[t.to];
    player.blocks += 1;
    player.run.score.score += POINTS.block * (perfect ? 2 : 1);
    if (perfect) this.load(this.players[t.by], t.attack!, TURN);
    this.tellEnd(t);
    this.onEvent({ type: 'block', throw: t });
  }

  private land(t: Throw): void {
    t.result = 'landed';
    const thrower = this.players[t.by];
    thrower.landed += 1;
    thrower.run.score.score += POINTS.landed;
    this.load(this.players[t.to], t.attack!, t.by === this.leader ? 2 * TURN : TURN);
    this.tellEnd(t);
    this.onEvent({ type: 'land', throw: t });
  }

  private tellEnd(t: Throw): void {
    if (this.setup.remote && t.to === YOU) this.tell({ k: 'end', n: this.throws.indexOf(t), a: t.attack!, r: t.result! });
  }

  /** What got through waits for the drop. Two on the same player run one after the other. */
  private load(player: Player, attack: AttackId, beats: number): void {
    const { form } = this.setup;
    const from = player.effects.at(-1)?.to ?? form.drop;
    const to = Math.min(from + beats, form.finish - 2);
    if (to > from) player.effects.push({ attack, from, to });
  }

  private playRival(time: number, beat: number): void {
    const { run } = this.players[RIVAL];
    const hurt = Boolean(this.players[RIVAL].effectAt(beat));
    const skill = RIVAL_SKILL[this.setup.difficulty];
    const windows = run.windows();
    for (const note of run.notes) {
      if (note.time > time + 0.1) break;
      if (note.judged || note.skipped) continue;
      let plan = this.plans.get(note);
      if (plan === undefined) {
        const misses = !note.flick && this.random() < (hurt ? skill.hurt : skill.miss);
        const spread = this.random() < skill.perfect ? windows.perfect * 0.7 : windows.great * 0.9;
        plan = misses ? null : (this.random() * 2 - 1) * spread;
        this.plans.set(note, plan);
      }
      if (plan === null || time < note.time + plan) continue;
      if (note.flick) run.swipe(note.flick === 'slam' ? 'up' : note.flick, time);
      else run.tryHit(note.lane, time);
    }
  }

  private finish(): void {
    this.over = true;
    const [you, rival] = this.players;
    this.winner = you.score === rival.score ? null : you.score > rival.score ? YOU : RIVAL;
    this.onEvent({ type: 'over', winner: this.winner });
  }

  private move(beat: number, lane: number, flick: 'left' | 'right' | 'slam'): Note {
    return { time: this.timeOf(beat), lane, judged: false, skipped: false, flick };
  }

  /** Battle points are the note's share of its turn, with no streak bonus, so nobody runs away with it while the other waits. */
  private scoring(player: Player): RunRules {
    return {
      startGroove: 60,
      startCombo: 0,
      begin() {},
      hit: (note, name) => ({ points: (player.points.get(note) ?? POINTS.note) * QUALITY[name], groove: name === 'perfect' ? 6 : name === 'great' ? 4 : 2 }),
      miss: () => ({ loss: 9, combo: 0 }),
      stray: (combo) => ({ loss: 3, combo }),
      holdDone: () => ({ points: 0, groove: 0 }),
      holdDrop: () => ({ loss: 0, combo: 0 }),
      drain: () => 0,
      rescue: () => 12,
    };
  }
}

/** Battle notes are taps: a hold would run into the hand-off, and two thumbs also have to swipe. */
function plain(note: Note): Note {
  return { time: note.time, lane: note.lane, judged: false, skipped: false };
}
