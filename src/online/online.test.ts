import { describe, expect, it } from 'vitest';
import { cleanCodeInput, CODE_ALPHABET, isGuestName, makeGuestName, makeRoomCode } from './codes';
import { compareStats, decidedBy, rankRows } from './ranking';
import { FINISH_GRACE_MS, LOAD_TIMEOUT_MS, RoomHub } from './room';
import type { ServerMessage } from './protocol';
import { relayUrl } from './transport';

const s = (score: number, accuracy: number, maxCombo: number) => ({ score, accuracy, maxCombo, combo: 0, groove: 60 });

describe('room codes and guest names', () => {
  it('uses 4 characters without look-alikes', () => {
    expect(CODE_ALPHABET).not.toMatch(/[01OIL]/);
    for (let i = 0; i < 500; i++) expect(makeRoomCode(Math.random, () => false)).toMatch(new RegExp(`^[${CODE_ALPHABET}]{4}$`));
  });
  it('skips taken codes', () => {
    let n = 0;
    expect(makeRoomCode(() => (n++ < 4 ? 0 : 0.5), (c) => c === 'AAAA')).not.toBe('AAAA');
  });
  it('cleans typed codes', () => {
    expect(cleanCodeInput(' k7-qm ')).toBe('K7QM');
    expect(cleanCodeInput('o0i1l')).toBe('');
    expect(cleanCodeInput('ABCDEFG')).toBe('ABCD');
  });
  it('makes valid guest names', () => {
    for (let i = 0; i < 200; i++) expect(isGuestName(makeGuestName())).toBe(true);
    expect(isGuestName('<img src=x>')).toBe(false);
  });
});

describe('ranking', () => {
  it('orders by score, then accuracy, then max combo', () => {
    expect(decidedBy(s(2, 0, 0), s(1, 100, 9))).toBe('score');
    expect(decidedBy(s(5, 96.4, 1), s(5, 94.1, 9))).toBe('accuracy');
    expect(decidedBy(s(5, 96.4, 128), s(5, 96.4, 112))).toBe('maxCombo');
    expect(compareStats(s(5, 96.4, 112), s(5, 96.4, 128))).toBeGreaterThan(0);
    const rows = [['d', s(1, 99, 99)], ['c', s(5, 90, 99)], ['a', s(9, 1, 1)], ['b', s(5, 95, 1)]].map(([id, stats]) => ({ id, stats }) as { id: string; stats: ReturnType<typeof s> });
    expect(rankRows(rows).map((r) => r.id)).toEqual(['a', 'b', 'c', 'd']);
  });
  it('ranks players who left or ran out of time below those who finished', () => {
    const rows = [{ id: 'gone', stats: s(900, 99, 99), dnf: 'disconnected' }, { id: 'late', stats: s(950, 99, 99), dnf: 'timeout' }, { id: 'done', stats: s(1, 1, 1), dnf: null }];
    expect(rankRows(rows).map((r) => r.id)).toEqual(['done', 'late', 'gone']);
  });
  it('compares accuracy as displayed', () => {
    expect(decidedBy(s(5, 96.41, 10), s(5, 96.44, 20))).toBe('maxCombo');
  });
  it('decides nothing when all three are equal', () => {
    expect(decidedBy(s(5, 90, 3), s(5, 90, 3))).toBeNull();
    expect(compareStats(s(5, 90, 3), s(5, 90, 3))).toBe(0);
  });
});

function setup() {
  const sent: Array<[string, ServerMessage]> = [];
  let now = 0;
  const hub = new RoomHub((id, m) => sent.push([id, JSON.parse(JSON.stringify(m))]), () => now);
  const last = <T extends ServerMessage['type']>(id: string, type: T) =>
    sent.filter(([to, m]) => to === id && m.type === type).at(-1)?.[1] as Extract<ServerMessage, { type: T }> | undefined;
  const settings = { trackId: 'neon-03', difficulty: 'normal' as const };
  hub.handle('h', { type: 'create', name: 'DUCK-42', character: 'neon', settings });
  const code = last('h', 'joined')!.room.code;
  const join = (id: string) => hub.handle(id, { type: 'join', code, name: 'DUCK-42', character: 'ginger' });
  const ready = (id: string) => hub.handle(id, { type: 'ready', ready: true });
  const play = (ids: string[]) => {
    hub.handle(ids[0], { type: 'start' });
    ids.forEach((id) => hub.handle(id, { type: 'loaded' }));
  };
  return { hub, sent, last, code, join, ready, play, settings, advance: (ms: number) => { now += ms; hub.tick(); } };
}

describe('room state', () => {
  it('seats up to 4, renames duplicates and refuses a 5th', () => {
    const t = setup();
    ['a', 'b', 'c', 'd'].forEach(t.join);
    expect(t.hub.roomState(t.code)!.players).toHaveLength(4);
    expect(new Set(t.hub.roomState(t.code)!.players.map((p) => p.name)).size).toBe(4);
    expect(t.last('d', 'error')?.code).toBe('full');
  });
  it('rejects a bad code', () => {
    const t = setup();
    t.hub.handle('x', { type: 'join', code: 'ZZZZ', name: 'FOX-01', character: 'sage' });
    expect(t.last('x', 'error')?.code).toBe('bad-code');
  });
  it('lets only the host set up and start, once every guest is ready', () => {
    const t = setup();
    t.hub.handle('h', { type: 'start' });
    expect(t.last('h', 'error')?.code).toBe('not-ready');
    t.join('a');
    t.hub.handle('a', { type: 'settings', settings: t.settings });
    expect(t.last('a', 'error')?.code).toBe('not-host');
    t.hub.handle('a', { type: 'start' });
    expect(t.last('a', 'error')?.code).toBe('not-host');
    t.hub.handle('h', { type: 'start' });
    expect(t.last('h', 'error')?.message).toMatch(/is not ready yet/);
    t.ready('a');
    t.hub.handle('h', { type: 'settings', settings: { trackId: 'sage-01', difficulty: 'hard' } });
    expect(t.hub.roomState(t.code)!.players[1].ready).toBe(false);
    t.ready('a');
    t.hub.handle('h', { type: 'start' });
    expect(t.last('a', 'load')?.match.settings.trackId).toBe('sage-01');
    t.hub.handle('h', { type: 'loaded' });
    expect(t.last('h', 'go')).toBeUndefined();
    t.hub.handle('a', { type: 'loaded' });
    expect(t.last('a', 'go')).toBeDefined();
    t.join('late');
    expect(t.last('late', 'error')?.code).toBe('in-progress');
  });
  it('relays progress and sends results when everyone finishes, then allows a rematch', () => {
    const t = setup();
    t.join('a');
    t.ready('a');
    t.play(['h', 'a']);
    t.hub.handle('a', { type: 'progress', stats: s(10, 100, 1) });
    expect(t.last('h', 'progress')).toMatchObject({ id: 'a', stats: { score: 10 } });
    t.hub.handle('a', { type: 'finish', stats: s(20, 100, 2) });
    expect(t.last('a', 'results')).toBeUndefined();
    t.hub.handle('h', { type: 'finish', stats: s(30, 100, 3) });
    expect(t.last('a', 'results')!.rows.map((r) => [r.stats.score, r.dnf])).toEqual([[30, null], [20, null]]);
    expect(t.hub.roomState(t.code)!.phase).toBe('lobby');
    t.hub.handle('h', { type: 'start', rematch: true });
    expect(t.last('a', 'load')?.match.matchNo).toBe(2);
  });
  it('ignores junk stats', () => {
    const t = setup();
    t.join('a');
    t.ready('a');
    t.play(['h', 'a']);
    t.hub.handle('a', { type: 'progress', stats: { score: Number.NaN } as never });
    expect(t.last('h', 'progress')).toBeUndefined();
  });
  it('frees a lobby slot and passes host on', () => {
    const t = setup();
    t.join('a');
    t.hub.drop('h');
    expect(t.hub.roomState(t.code)).toMatchObject({ hostId: 'a', players: [{ id: 'a', ready: true }] });
    t.hub.drop('a');
    expect(t.hub.roomState(t.code)).toBeUndefined();
  });
  it('keeps a mid-match dropout in the results with their last score', () => {
    const t = setup();
    ['a', 'b'].forEach(t.join);
    ['a', 'b'].forEach(t.ready);
    t.play(['h', 'a', 'b']);
    t.hub.handle('b', { type: 'progress', stats: s(77, 90, 4) });
    t.hub.drop('b');
    expect(t.last('h', 'gone')?.id).toBe('b');
    t.hub.handle('h', { type: 'finish', stats: s(1, 1, 1) });
    t.hub.handle('a', { type: 'finish', stats: s(2, 2, 2) });
    expect(t.last('h', 'results')!.rows[2]).toMatchObject({ dnf: 'disconnected', stats: { score: 77 } });
  });
  it('does not hang on a player who never loads or never finishes', () => {
    const t = setup();
    t.join('a');
    t.ready('a');
    t.hub.handle('h', { type: 'start' });
    t.hub.handle('h', { type: 'loaded' });
    t.advance(LOAD_TIMEOUT_MS);
    expect(t.last('h', 'go')).toBeDefined();
    t.hub.handle('h', { type: 'finish', stats: s(5, 5, 5) });
    t.advance(FINISH_GRACE_MS);
    expect(t.last('h', 'results')!.rows[1].dnf).toBe('timeout');
  });
});

describe('relay address', () => {
  it('exists only for local and LAN staging unless configured', () => {
    expect(relayUrl('localhost')).toBe('ws://localhost:8787');
    expect(relayUrl('192.168.1.20')).toBe('ws://192.168.1.20:8787');
    expect(relayUrl('philligoss0309-sudo.github.io')).toBe('');
    expect(relayUrl('example.com', 'wss://relay.example')).toBe('wss://relay.example');
  });
});
