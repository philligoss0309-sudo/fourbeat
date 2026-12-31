import { describe, expect, it } from 'vitest';
import { builtInNotes } from '../songs/charts';
import { buildTrack, trackMeta } from '../songs/tracks';
import type { BattleWire } from '../online/protocol';
import { readNews } from './link';
import { ATTACKS, BAREFOOT, Battle, RIVAL, YOU, other, type AttackId, type BattleEvent, type Seat } from './rules';

const meta = trackMeta(BAREFOOT.trackId);
interface Plan {
  /** Seconds a message takes, and how far the second game's song is behind the first. */
  delay?: number;
  behind?: number;
  /** Chance to miss a note, attack thrown, and how far off each player's block is. */
  miss?: [number, number];
  attack?: [AttackId | null, AttackId | null];
  block?: [number | null, number | null];
  /** Nothing gets through between these beats. */
  cut?: [number, number];
}

/** Two games on two screens. Player 0 has the first turn. */
function play({ delay = 0.08, behind = 0.05, miss = [0, 0], attack = ['fog', 'quake'], block = [null, null], cut }: Plan = {}) {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const mail: { at: number; to: 0 | 1; wire: BattleWire | number }[] = [];
  const events: BattleEvent[][] = [[], []];
  let now = 0;
  let open = true;
  const games = ([0, 1] as const).map((i) => {
    const game = new Battle({
      form: BAREFOOT, notes: builtInNotes(buildTrack(BAREFOOT.trackId), 'normal')!, bpm: meta.bpm, barOffset: meta.barOffset, difficulty: 'normal',
      first: i === 0 ? YOU : RIVAL,
      remote: { tell: (news) => { if (open) mail.push({ at: now + delay, to: i ? 0 : 1, wire: JSON.parse(JSON.stringify(news)) as BattleWire }); } },
    });
    game.onEvent = (e) => events[i]!.push(structuredClone(e));
    return game;
  });
  const skipped = new Set<object>();
  const start = games[0]!.timeOf(BAREFOOT.lead);
  for (; games.some((g) => !g.over) && now < 90; now += 0.01) {
    const beat0 = games[0]!.beatOf(start + now);
    const was = open;
    open = !cut || beat0 < cut[0] || beat0 > cut[1];
    if (open && !was) for (const g of games) g.retell();
    for (const m of mail.filter((x) => x.at <= now)) {
      mail.splice(mail.indexOf(m), 1);
      if (typeof m.wire === 'number') games[m.to]!.hearScore(m.wire);
      else games[m.to]!.hear(readNews(m.wire)!);
    }
    games.forEach((g, i) => {
      const t = start + now - (i ? behind : 0);
      const beat = g.beatOf(t);
      for (const note of g.players[YOU].run.notes) {
        if (note.time > t) break;
        if (note.judged || skipped.has(note)) continue;
        if (random() < miss[i]!) skipped.add(note);
        else if (note.flick) g.swipe(YOU, note.flick === 'slam' ? 'up' : note.flick, t);
        else g.press(YOU, note.lane, t);
      }
      const pick = attack[i];
      if (pick && g.aiming(YOU, beat)?.attack === null) g.swipe(YOU, ATTACKS[pick]!.move, t);
      const coming = g.incoming(YOU, beat);
      const off = block[i];
      if (off !== null && off !== undefined && coming?.attack && t >= g.timeOf(coming.land) + off) g.swipe(YOU, ATTACKS[coming.attack].move, t);
      g.step(t);
      if (open && Math.round(now * 100) % 15 === 0) mail.push({ at: now + delay, to: i ? 0 : 1, wire: g.players[YOU].score });
    });
  }
  return { a: games[0]!, b: games[1]!, events };
}
type Games = ReturnType<typeof play>;
/** Both screens tell the same story, seen from opposite sides. */
function agree({ a, b }: Games): void {
  for (const seat of [YOU, RIVAL] as Seat[]) {
    const mine = a.players[seat];
    const same = b.players[other(seat)];
    expect(mine.score).toBe(same.score);
    expect(mine.landed).toBe(same.landed);
    expect(mine.blocks).toBe(same.blocks);
    expect(mine.effects).toEqual(same.effects);
  }
  expect(a.leader).toBe(other(b.leader!));
  expect(a.throws.map((t) => [t.by, t.attack, t.result])).toEqual(b.throws.map((t) => [other(t.by), t.attack, t.result]));
  expect(a.winner).toBe(b.winner === null ? null : other(b.winner));
}

describe('an online battle', () => {
  it('gives the turns to opposite players on the two screens', () => {
    const { a, b } = play();
    expect(a.parts.map((p) => p.who)).toEqual(b.parts.map((p) => (p.who === null ? null : other(p.who))));
    expect(a.parts[0]!.who).toBe(YOU);
  });
  it.each([[0.02, 0], [0.08, 0.05], [0.25, 0.1], [0.4, -0.15]])('ends the same on both screens with %s s of delay and one song %s s behind', (delay, behind) => {
    agree(play({ delay, behind, miss: [0.2, 0.1] }));
    agree(play({ delay, behind, miss: [0.05, 0.3], block: [0.1, 0] }));
  });
  it('gives an equal trade to the player who went second', () => {
    const { a, b } = play();
    expect([a.leader, b.leader]).toEqual([RIVAL, YOU]);
  });
  it('lets the better trade throw first, whoever that is', () => {
    expect(play({ miss: [0, 0.4] }).a.leader).toBe(YOU);
    expect(play({ miss: [0.4, 0] }).a.leader).toBe(RIVAL);
  });
  it('lets the player being thrown at decide the block on their own clock', () => {
    const late = play({ delay: 0.3, behind: 0.1, block: [0, 0.1] });
    agree(late);
    expect(late.a.throws.map((t) => t.result).sort()).toEqual(['blocked', 'returned']);
  });
  it('shows the attack before it opens, even on a slow connection', () => {
    const { b, events } = play({ delay: 0.4 });
    const launch = events[1]!.find((e) => e.type === 'launch' && e.throw.by === RIVAL);
    expect(launch?.type === 'launch' && launch.throw.attack).toBe('fog');
    expect(b.throws.find((t) => t.by === RIVAL)!.attack).toBe('fog');
  });
  it('throws Static for a player who picks nothing', () => {
    const quiet = play({ attack: [null, null] });
    agree(quiet);
    expect(quiet.a.throws.map((t) => t.attack)).toEqual(['static', 'static']);
  });
  it.each([[40, 60], [90, 97], [102, 109], [110, 122], [120, 135]])('agrees again after a connection lost from beat %s to %s', (from, to) => {
    const { a, b } = play({ miss: [0.1, 0.1], cut: [from, to] });
    expect(a.leader).toBe(other(b.leader!));
    expect(a.throws.map((t) => t.result)).toEqual(b.throws.map((t) => t.result));
    expect(a.players[RIVAL].score).toBe(b.players[YOU].score);
    expect(b.players[RIVAL].score).toBe(a.players[YOU].score);
  });
  it('lets a throw that arrives too late miss, on both screens', () => {
    const { a, b } = play({ cut: [95.5, 111.5] });
    expect(a.throws[0]!.result).toBeNull();
    expect(b.throws[0]!.result).toBeNull();
    expect(a.throws[1]!.result).toBe('landed');
  });
  it('invents nothing for a rival who sends nothing', () => {
    const { a } = play({ cut: [0, 999] });
    expect(a.players[RIVAL].score).toBe(0);
    expect(a.players[RIVAL].run.notes.every((n) => !n.judged)).toBe(true);
    expect(a.over).toBe(true);
  });
});

describe('news on the wire', () => {
  it('ignores what this game does not know', () => {
    for (const bad of [{}, { k: 'dance' }, { k: 'note', t: 1 }, { k: 'note', t: 1, l: 0, j: 'super' }, { k: 'throw', n: 2, a: 'fog' }, { k: 'throw', n: 0, a: 'constructor' }, { k: 'end', n: 0, a: 'fog', r: 'maybe' }, { k: 'lead', mine: 1 }] as BattleWire[]) {
      expect(readNews(bad)).toBeNull();
    }
  });
});
