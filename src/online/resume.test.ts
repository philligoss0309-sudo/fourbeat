import { describe, expect, it } from 'vitest';
import type { ClientMessage, ServerMessage } from './protocol';
import { AWAY_HOLD_MS, INVITE_HOLD_MS, RoomHub } from './room';

const settings = { trackId: 'neon-03', difficulty: 'normal' as const };
const stats = { score: 100, accuracy: 90, combo: 1, maxCombo: 1, groove: 60 };

function room(resume = true) {
  let now = 1000;
  const inbox: Record<string, ServerMessage[]> = {};
  const hub = new RoomHub((id, m) => (inbox[id] ??= []).push(structuredClone(m)), () => now, () => 0.5, () => 'K7QM');
  const say = (id: string, m: ClientMessage) => hub.handle(id, m);
  say('h', { type: 'create', name: 'DUCK-11', character: 'neon', settings, resume });
  say('g', { type: 'join', code: 'K7QM', name: 'MANGO-22', character: 'neon', resume });
  const last = <T extends ServerMessage['type']>(id: string, type: T) =>
    inbox[id].filter((m) => m.type === type).at(-1) as Extract<ServerMessage, { type: T }> | undefined;
  const pass = (ms: number) => {
    now += ms;
    hub.tick();
  };
  const start = () => {
    say('g', { type: 'ready', ready: true });
    say('h', { type: 'start' });
    say('h', { type: 'loaded' });
    say('g', { type: 'loaded' });
  };
  return { hub, say, last, pass, start };
}

describe('held seats', () => {
  it('drops a game that cannot resume at once, as before', () => {
    const { hub, last } = room(false);
    expect(last('g', 'joined')!.token).toBeUndefined();
    hub.lost('g');
    expect(hub.roomState('K7QM')!.players).toHaveLength(1);
  });

  it('holds a lost seat, hands it back for its token only, and shows it as away meanwhile', () => {
    const { hub, last, pass } = room();
    const { token } = last('g', 'joined')!;
    hub.lost('g');
    expect(last('h', 'room')!.room.players[1].away).toBe(true);
    pass(AWAY_HOLD_MS - 1);
    expect(hub.seatFor('K7QM', 'wrong')).toBeNull();
    expect(hub.seatFor('k7qm', token)).toBe('g');
    hub.back('g');
    pass(AWAY_HOLD_MS);
    expect(hub.roomState('K7QM')!.players.map((p) => p.away)).toEqual([undefined, undefined]);
    expect(last('g', 'resumed')!.match).toBeUndefined();
    expect(JSON.stringify(last('h', 'room'))).not.toContain(token);
  });

  it('gives the seat up when the hold runs out, and empties an abandoned room', () => {
    const { hub, last, pass } = room();
    const { token } = last('g', 'joined')!;
    hub.lost('g');
    expect(hub.nextDeadline('K7QM')).toBe(1000 + AWAY_HOLD_MS);
    pass(AWAY_HOLD_MS);
    expect(hub.seatFor('K7QM', token)).toBeNull();
    expect(hub.roomState('K7QM')!.players).toHaveLength(1);
    hub.lost('h');
    pass(AWAY_HOLD_MS);
    expect(hub.roomState('K7QM')).toBeUndefined();
  });

  it('keeps a room open while its host is away sending the invite', () => {
    let now = 1000;
    const sent: ServerMessage[] = [];
    const hub = new RoomHub((_, m) => sent.push(structuredClone(m)), () => now, () => 0.5, () => 'K7QM');
    hub.handle('h', { type: 'create', name: 'DUCK-11', character: 'neon', settings, resume: true });
    const { token } = sent[0] as Extract<ServerMessage, { type: 'joined' }>;
    hub.lost('h');
    now += INVITE_HOLD_MS - 1;
    hub.tick();
    hub.handle('g', { type: 'join', code: 'K7QM', name: 'MANGO-22', character: 'neon', resume: true });
    expect(hub.roomState('K7QM')!.players).toHaveLength(2);
    expect(hub.seatFor('K7QM', token)).toBe('h');
    hub.back('h');
    now += INVITE_HOLD_MS;
    hub.tick();
    expect(hub.roomState('K7QM')!.hostId).toBe('h');
    hub.lost('h');
    expect(hub.nextDeadline('K7QM')).toBe(now + AWAY_HOLD_MS);
  });

  it('will not start a match without an away player', () => {
    const { hub, say, last } = room();
    say('g', { type: 'ready', ready: true });
    hub.lost('g');
    say('h', { type: 'start' });
    expect(last('h', 'error')!.message).toBe('MANGO-22 is reconnecting.');
  });

  it('puts a player back into a running match', () => {
    const { hub, say, last, start } = room();
    start();
    hub.lost('g');
    hub.back('g');
    expect(last('g', 'resumed')!.match!.matchNo).toBe(1);
    say('g', { type: 'finish', stats });
    say('h', { type: 'finish', stats });
    expect(last('g', 'results')!.rows.map((r) => r.dnf)).toEqual([null, null]);
  });

  it('keeps results for a player who was away when they went out', () => {
    const { hub, say, last, pass, start } = room();
    start();
    hub.lost('g');
    say('h', { type: 'finish', stats });
    pass(30_000);
    expect(last('h', 'results')!.rows.find((r) => r.id === 'g')!.dnf).toBe('disconnected');
    hub.back('g');
    expect(last('g', 'resumed')!.results!.matchNo).toBe(1);
  });
});

describe('match settings', () => {
  it('takes every difficulty the game has, and nothing else', () => {
    const answer = (difficulty: string): string => {
      const sent: ServerMessage[] = [];
      const hub = new RoomHub((_, m) => sent.push(m), () => 0, () => 0.5, () => 'K7QM');
      hub.handle('h', { type: 'create', name: 'DUCK-11', character: 'neon', settings: { ...settings, difficulty } } as ClientMessage);
      return sent[0]!.type;
    };
    expect(['chill', 'normal', 'hard', 'expert'].map(answer)).toEqual(['joined', 'joined', 'joined', 'joined']);
    expect(answer('impossible')).toBe('error');
  });
});
