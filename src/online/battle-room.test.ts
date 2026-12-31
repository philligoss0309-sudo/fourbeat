import { describe, expect, it } from 'vitest';
import type { ClientMessage, ContentList, MatchSettings, ServerMessage } from './protocol';
import { EMOTE_GAP_MS, LOAD_TIMEOUT_MS, RoomHub } from './room';

const NEW: ContentList = { characters: ['neon', 'sage'], tracks: ['neon-01', 'sage-02'], levels: ['chill', 'normal', 'hard', 'expert'], modes: ['battle'] };
const OLD: ContentList = { characters: ['neon', 'sage'], tracks: ['neon-01', 'sage-02'] };
const duel: MatchSettings = { trackId: 'neon-01', difficulty: 'normal' };
const battle: MatchSettings = { trackId: 'sage-02', difficulty: 'normal', mode: 'battle' };
const stats = { score: 100, accuracy: 90, combo: 1, maxCombo: 1, groove: 60 };

function hub() {
  let now = 1000;
  const inbox: Record<string, ServerMessage[]> = {};
  const relay = new RoomHub((id, m) => (inbox[id] ??= []).push(structuredClone(m)), () => now, () => 0.5, () => 'K7QM');
  const say = (id: string, m: ClientMessage) => relay.handle(id, m);
  const all = <T extends ServerMessage['type']>(id: string, type: T) => (inbox[id] ?? []).filter((m) => m.type === type) as Extract<ServerMessage, { type: T }>[];
  const last = <T extends ServerMessage['type']>(id: string, type: T) => all(id, type).at(-1);
  const create = (settings: MatchSettings, moves?: boolean) => say('h', { type: 'create', name: 'DUCK-11', character: 'neon', settings, content: NEW, resume: true, moves });
  const join = (id: string, content?: ContentList, moves?: boolean) => say(id, { type: 'join', code: 'K7QM', name: 'MANGO-22', character: 'sage', content, resume: true, moves });
  const start = (load = ['h', 'g']) => {
    say('g', { type: 'ready', ready: true });
    say('h', { type: 'start' });
    for (const id of load) say(id, { type: 'loaded' });
  };
  const pass = (ms: number) => { now += ms; relay.tick(); };
  return { relay, say, all, last, create, join, start, pass, state: () => relay.roomState('K7QM')! };
}

describe('games of different ages in one room', () => {
  it('sends an older game exactly the settings it always got', () => {
    const t = hub();
    t.create(duel);
    t.join('g', OLD);
    expect(t.state().settings).toEqual({ trackId: 'neon-01', difficulty: 'normal' });
  });
  it.each([['expert', { ...duel, difficulty: 'expert' as const }], ['battle', battle]])('keeps an older game out of %s', (_, settings) => {
    const t = hub();
    t.create(settings);
    t.join('g', OLD);
    expect(t.last('g', 'error')?.code).toBe('content');
    t.join('g', NEW);
    expect(t.last('g', 'joined')?.room.settings).toEqual(settings);
  });
  it.each([['that difficulty', { ...duel, difficulty: 'expert' as const }], ['Battle', battle]])('will not switch a room with an older game to %s', (what, settings) => {
    const t = hub();
    t.create(duel);
    t.join('g', OLD);
    t.say('h', { type: 'settings', settings });
    expect(t.last('h', 'error')?.message).toContain(`does not have ${what}`);
    expect(t.state().settings).toEqual(duel);
  });
});

describe('battle rooms', () => {
  it('hold two players', () => {
    const t = hub();
    t.create(battle);
    t.join('g', NEW);
    t.join('x', NEW);
    expect(t.last('x', 'error')?.code).toBe('full');
    const u = hub();
    u.create(duel);
    u.join('g', NEW);
    u.join('x', NEW);
    u.say('h', { type: 'settings', settings: battle });
    expect(u.last('h', 'error')?.message).toContain('two players');
  });
  it('hand events to the other player only, and only during a battle', () => {
    const t = hub();
    t.create(battle);
    t.join('g', NEW);
    const events = [{ k: 'note', t: 1200, l: 2, j: 'perfect' }];
    t.say('g', { type: 'battle', events });
    expect(t.all('h', 'battle')).toHaveLength(0);
    t.start();
    t.say('g', { type: 'battle', events });
    expect(t.last('h', 'battle')).toEqual({ type: 'battle', id: 'g', events });
    expect(t.all('g', 'battle')).toHaveLength(0);
    const u = hub();
    u.create(duel);
    u.join('g', NEW);
    u.start();
    u.say('g', { type: 'battle', events });
    expect(u.all('h', 'battle')).toHaveLength(0);
  });
  it('drop anything that is not small, flat and plain', () => {
    const t = hub();
    t.create(battle);
    t.join('g', NEW);
    t.start();
    const bad: unknown[] = [null, [], [null], [[1]], [{ k: { a: 1 } }], [{ k: 'Some words' }], [{ k: '<b>' }], [{ k: Infinity }], [{ BAD: 1 }], Array(200).fill({ k: 'a' }), [Object.fromEntries([...'abcdefghij'].map((c) => [c, 1]))]];
    for (const events of bad) t.say('g', { type: 'battle', events } as ClientMessage);
    expect(t.all('h', 'battle')).toHaveLength(0);
  });
  it('are called off when a song does not load, and can start again', () => {
    const t = hub();
    t.create(battle);
    t.join('g', NEW);
    t.start(['h']);
    t.pass(LOAD_TIMEOUT_MS);
    expect(t.last('h', 'cancelled')?.message).toContain(t.state().players[1]!.name);
    expect(t.all('h', 'go')).toHaveLength(0);
    expect(t.state().phase).toBe('lobby');
    t.start();
    expect(t.all('g', 'go')).toHaveLength(1);
  });
  it('are called off at once when the other player leaves while loading', () => {
    const t = hub();
    t.create(battle);
    t.join('g', NEW);
    t.start([]);
    t.say('g', { type: 'leave' });
    expect(t.last('h', 'cancelled')).toBeDefined();
    expect(t.state().phase).toBe('lobby');
  });
  it('tell a player who comes back how far along the match is', () => {
    const t = hub();
    t.create(battle);
    t.join('g', NEW);
    t.start();
    t.relay.lost('g');
    t.pass(5600);
    t.relay.back('g');
    expect(t.last('g', 'resumed')?.match).toMatchObject({ runningMs: 5000, settings: battle });
  });
});

describe('emotes', () => {
  it('reach the others in the lobby and in a match, one at a time', () => {
    const t = hub();
    t.create(duel);
    t.join('g', OLD);
    t.say('g', { type: 'emote', emote: 'hype' });
    t.say('g', { type: 'emote', emote: 'shock' });
    expect(t.all('h', 'emote')).toEqual([{ type: 'emote', id: 'g', emote: 'hype' }]);
    expect(t.all('g', 'emote')).toHaveLength(0);
    t.pass(EMOTE_GAP_MS);
    t.start();
    t.say('g', { type: 'emote', emote: 'shock' });
    expect(t.all('h', 'emote')).toHaveLength(2);
    t.pass(EMOTE_GAP_MS);
    t.say('g', { type: 'emote', emote: 'you are bad' });
    expect(t.all('h', 'emote')).toHaveLength(2);
  });
});

describe('swipes, slams and glides', () => {
  it('are on only when everyone has them on', () => {
    const t = hub();
    t.create(duel, true);
    t.join('g', NEW);
    t.start();
    expect(t.last('h', 'load')?.match.moves).toBe(false);
    for (const id of ['h', 'g']) t.say(id, { type: 'finish', stats });
    t.say('g', { type: 'moves', on: true });
    expect(t.state().players.map((p) => p.moves)).toEqual([true, true]);
    t.start();
    expect(t.last('g', 'load')?.match.moves).toBe(true);
    t.say('g', { type: 'moves', on: false }); // locked once the match is on
    t.relay.lost('g');
    t.relay.back('g');
    expect(t.last('g', 'resumed')?.match?.moves).toBe(true);
  });
  it('are always off in a battle', () => {
    const t = hub();
    t.create(battle, true);
    t.join('g', NEW, true);
    t.start();
    expect(t.last('h', 'load')?.match.moves).toBe(false);
  });
});
