import { describe, expect, it } from 'vitest';
import { builtInNotes } from '../songs/charts';
import { SwipeTracker, StickSwipes } from '../rules/swipes';
import { buildTrack, trackMeta } from '../songs/tracks';
import { DIFFICULTIES, type Difficulty } from '../rules/types';
import { ATTACKS, ATTACK_LIST, BAREFOOT, Battle, BLOCK_WINDOW, RIVAL, THROW, TURN, YOU, attackFor, partsOf, type AttackId, type BattleEvent } from './rules';

const meta = trackMeta(BAREFOOT.trackId);
/** Always the same roll: high never blocks and never misses, low blocks perfectly. */
function battleOf(difficulty: Difficulty = 'normal', roll = 0.99): { battle: Battle; events: BattleEvent[] } {
  const battle = new Battle({ form: BAREFOOT, notes: builtInNotes(buildTrack(BAREFOOT.trackId), difficulty)!, bpm: meta.bpm, barOffset: meta.barOffset, difficulty, random: () => roll });
  const events: BattleEvent[] = [];
  battle.onEvent = (event) => events.push(event);
  return { battle, events };
}
interface Script { play?: boolean; attack?: AttackId | null; blockOff?: number | null; until?: number; look?: (beat: number) => void }
/** Plays you exactly on time, 100 steps a second. */
function run(battle: Battle, { play = true, attack = 'fog', blockOff = null, until = BAREFOOT.finish + 5, look }: Script = {}): void {
  const { players } = battle;
  for (let t = battle.timeOf(BAREFOOT.lead); battle.beatOf(t) < until; t += 0.01) {
    const beat = battle.beatOf(t);
    if (play) for (const note of players[YOU].run.notes) {
      if (note.time > t) break;
      if (note.judged) continue;
      if (note.flick) battle.swipe(YOU, note.flick === 'slam' ? 'up' : note.flick, t);
      else battle.press(YOU, note.lane, t);
    }
    if (attack && battle.aiming(YOU, beat)?.attack === null) battle.swipe(YOU, ATTACKS[attack].move, t);
    const coming = battle.incoming(YOU, beat);
    if (blockOff !== null && coming?.attack && t >= battle.timeOf(coming.land) + blockOff) battle.swipe(YOU, ATTACKS[coming.attack].move, t);
    battle.step(t);
    look?.(beat);
  }
}

describe('battle form', () => {
  it('gives both players the same number of two-bar turns, then the quiet part and the drop', () => {
    const parts = partsOf(BAREFOOT);
    const turns = parts.filter((p) => p.name === 'turn');
    expect(turns.map((p) => p.who)).toEqual([YOU, RIVAL, YOU, RIVAL, YOU, RIVAL, YOU, RIVAL]);
    expect(turns.every((p) => p.to - p.from === TURN)).toBe(true);
    expect(parts.slice(-2).map((p) => p.name)).toEqual(['quiet', 'drop']);
    for (let i = 1; i < parts.length; i += 1) expect(parts[i]!.from).toBe(parts[i - 1]!.to);
  });
  it('fits inside the song and starts on bar lines', () => {
    const { battle } = battleOf();
    expect(battle.timeOf(BAREFOOT.lead)).toBeGreaterThan(0);
    expect(battle.timeOf(BAREFOOT.finish) + 2).toBeLessThan(meta.duration);
    for (const at of [BAREFOOT.lead, BAREFOOT.trade, BAREFOOT.quiet, BAREFOOT.drop, BAREFOOT.finish]) expect(at % 4).toBe(0);
  });
});

describe('battle notes', () => {
  it.each(DIFFICULTIES)('on %s only your own turns have your notes, with room for the swipe that passes the board', (level) => {
    const { battle } = battleOf(level);
    for (const player of battle.players) {
      for (const note of player.run.notes) {
        const beat = battle.beatOf(note.time);
        if (beat < BAREFOOT.quiet) expect(battle.turnAt(beat + 0.01)).toBe(player.seat);
        expect(note.hold).toBeUndefined();
      }
      for (const part of battle.parts.filter((p) => p.who === player.seat)) {
        const own = player.run.notes.filter((n) => battle.beatOf(n.time) >= part.from - 0.01 && battle.beatOf(n.time) < part.to);
        const swipe = own.find((n) => n.flick)!;
        expect(own.length).toBeGreaterThan(2);
        for (const n of own) if (n !== swipe) expect(swipe.time - n.time).toBeGreaterThan(0.25);
      }
    }
  });
  it.each(DIFFICULTIES)('on %s every turn is worth the same, however many notes it has', (level) => {
    const { battle } = battleOf(level);
    run(battle, { until: BAREFOOT.quiet - 0.5 });
    expect(Math.abs(battle.players[YOU].trade - 4000)).toBeLessThan(30);
  });
  it('leaves the shared chart untouched', () => {
    const chart = builtInNotes(buildTrack(BAREFOOT.trackId), 'normal')!;
    const before = JSON.stringify(chart);
    run(new Battle({ form: BAREFOOT, notes: chart, bpm: meta.bpm, barOffset: meta.barOffset, difficulty: 'normal', random: () => 0.5 }));
    expect(JSON.stringify(chart)).toBe(before);
  });
});

describe('throws', () => {
  it('gives each attack its own swipe', () => {
    expect(new Set(ATTACK_LIST.map((id) => ATTACKS[id].move)).size).toBe(4);
    for (const id of ATTACK_LIST) expect(attackFor(ATTACKS[id].move)).toBe(id);
  });
  it('lets the winner of the trade throw first, and a tie is yours', () => {
    const won = battleOf('normal', 0.99).battle;
    run(won, { until: BAREFOOT.quiet });
    expect(won.leader).toBe(YOU);
    const lost = battleOf('normal', 0.99).battle;
    run(lost, { play: false, until: BAREFOOT.quiet });
    expect(lost.leader).toBe(RIVAL);
    expect(lost.throws.map((t) => t.by)).toEqual([RIVAL, YOU]);
  });
  it('throws Static when nothing was picked in time', () => {
    const { battle } = battleOf();
    run(battle, { attack: null });
    expect(battle.throws.find((t) => t.by === YOU)?.attack).toBe('static');
  });
  it('puts fog on the rival for the first half of the drop when it lands', () => {
    const { battle } = battleOf();
    const seen: number[] = [];
    run(battle, { attack: 'fog', look: (beat) => { if (battle.players[RIVAL].effectAt(beat)) seen.push(beat); } });
    expect(battle.players[YOU].landed).toBe(1);
    expect(battle.players[RIVAL].effects).toEqual([{ attack: 'fog', from: BAREFOOT.drop, to: BAREFOOT.drop + 2 * TURN }]);
    expect(seen[0]).toBeGreaterThanOrEqual(BAREFOOT.drop);
  });
  it('blocks with the same swipe near the line, sends it back when perfect, and lands otherwise', () => {
    const result = (blockOff: number | null): Battle => {
      const { battle } = battleOf();
      run(battle, { blockOff });
      return battle;
    };
    const at = (b: Battle) => b.throws.find((t) => t.to === YOU)!.result;
    expect(at(result(0))).toBe('returned');
    expect(at(result(0.1))).toBe('blocked');
    expect(at(result(BLOCK_WINDOW + 0.05))).toBe('landed');
    expect(at(result(null))).toBe('landed');
    expect(result(0).players[RIVAL].effects).toHaveLength(2);
    expect(result(0.1).players[YOU].effects).toHaveLength(0);
    expect(result(null).players[YOU].effects).toHaveLength(1);
  });
  it('does not block with another direction', () => {
    const { battle } = battleOf();
    run(battle, { until: BAREFOOT.drop - 0.05 });
    const coming = battle.incoming(YOU, BAREFOOT.drop - 0.05)!;
    expect(coming.attack).not.toBeNull();
    for (const id of ATTACK_LIST) if (id !== coming.attack) battle.swipe(YOU, ATTACKS[id].move, battle.timeOf(coming.land));
    expect(coming.result).toBeNull();
  });
  it('never moves a note or its timing', () => {
    const { battle } = battleOf();
    const drop = battle.players[RIVAL].run.notes.filter((n) => battle.beatOf(n.time) >= BAREFOOT.drop).map((n) => [n.time, n.lane]);
    run(battle);
    expect(battle.players[RIVAL].run.notes.filter((n) => battle.beatOf(n.time) >= BAREFOOT.drop).map((n) => [n.time, n.lane])).toEqual(drop);
  });
  it('only sets the defender quiet notes, all done before the swipe to block', () => {
    const { battle } = battleOf();
    run(battle);
    for (const t of battle.throws) {
      const during = (seat: 0 | 1) => battle.players[seat].run.notes.map((n) => battle.beatOf(n.time)).filter((b) => b >= t.at && b < t.land);
      expect(during(t.by)).toHaveLength(0);
      expect(during(t.to).length).toBeGreaterThan(2);
      expect(Math.max(...during(t.to))).toBeLessThan(t.at + THROW.open);
    }
  });
});

describe('the computer and the result', () => {
  it('ends once, and the higher score wins', () => {
    const { battle, events } = battleOf();
    run(battle, { blockOff: 0 });
    expect(events.filter((e) => e.type === 'over')).toEqual([{ type: 'over', winner: YOU }]);
    const idle = battleOf().battle;
    run(idle, { play: false, attack: null });
    expect(idle.winner).toBe(RIVAL);
  });
  it('plays better on harder levels and never perfectly', () => {
    const accuracy = (level: Difficulty): number => {
      let seed = 7;
      const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
      let hit = 0;
      let all = 0;
      for (let i = 0; i < 12; i += 1) {
        const battle = new Battle({ form: BAREFOOT, notes: builtInNotes(buildTrack(BAREFOOT.trackId), level)!, bpm: meta.bpm, barOffset: meta.barOffset, difficulty: level, random });
        run(battle, { play: false, attack: null });
        const s = battle.players[RIVAL].run.score;
        hit += s.perfect + s.great + s.good;
        all += s.perfect + s.great + s.good + s.miss;
      }
      return hit / all;
    };
    const [chill, , , expert] = DIFFICULTIES.map(accuracy) as [number, number, number, number];
    expect(expert).toBeGreaterThan(chill);
    expect(chill).toBeGreaterThan(0.6);
    expect(expert).toBeLessThan(1);
  });
  it('charges nothing for tapping along on the rival turn', () => {
    const { battle } = battleOf();
    run(battle, { until: BAREFOOT.trade + TURN + 1 });
    const before = { ...battle.players[YOU].run.score };
    for (let i = 0; i < 6; i += 1) battle.press(YOU, i % 4, battle.timeOf(BAREFOOT.trade + TURN + 1 + i * 0.4));
    expect(battle.players[YOU].run.score).toEqual(before);
  });
});

describe('downward swipes', () => {
  it('reach a battle but never a song', () => {
    const flick = (use: 'read' | 'move') => {
      const finger = new SwipeTracker(0, 100, 100);
      return [16, 32, 48].map((ms) => finger[use](ms, 100, 100 + ms * 1.5)).filter(Boolean);
    };
    expect(flick('read')).toEqual(['down']);
    expect(flick('move')).toEqual([]);
    const pad = [{ connected: true, axes: [0, 1, 0, 0] }];
    expect(new StickSwipes().read(pad)).toEqual(['down']);
    expect(new StickSwipes().poll(pad)).toEqual([]);
  });
});
