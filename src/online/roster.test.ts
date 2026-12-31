import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHARACTER_LIST } from '../dancers/characters';
import { DIFFICULTIES } from '../rules/types';
import { TRACK_LIST } from '../songs/tracks';
import type { ClientMessage, ContentList, ServerMessage } from './protocol';
import { BASELINE_CONTENT, RoomHub } from './room';
import { canShow, COLORS, dancerMenuHtml, ownContent, pickerHtml } from './view';

function hub() {
  const inbox = new Map<string, ServerMessage[]>();
  const h = new RoomHub((id, m) => (inbox.get(id) ?? inbox.set(id, []).get(id)!).push(structuredClone(m)), () => 0, () => 0.5);
  const send = (id: string, message: unknown) => h.handle(id, message as ClientMessage);
  const last = <T extends ServerMessage['type']>(id: string, type: T) =>
    inbox.get(id)?.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type).at(-1);
  return { h, send, last };
}
const settings = { trackId: 'neon-01', difficulty: 'normal' as const };
/** A later build with one dancer and song this one has never heard of. */
const newer: ContentList = { characters: [...CHARACTER_LIST, 'vesper'], tracks: [...TRACK_LIST, 'vesper-01'] };

describe('online roster', () => {
  it('offers everything the game ships', () => {
    expect(ownContent()).toEqual({ characters: CHARACTER_LIST, tracks: TRACK_LIST, levels: DIFFICULTIES, modes: ['battle'] });
    for (const id of CHARACTER_LIST) {
      expect(dancerMenuHtml()).toContain('pick-dancer:' + id);
      expect(COLORS[id]).toMatch(/^#/);
      expect(existsSync('public/dancers/loss/' + id + '-loss-6.png')).toBe(true);
    }
    for (const id of TRACK_LIST) expect(pickerHtml(settings)).toContain('track:' + id);
    expect(pickerHtml(settings)).not.toContain('NEEDS SERVER UPDATE');
    expect(dancerMenuHtml(true)).toContain('NEEDS SERVER UPDATE');
  });

  it('takes dancers and songs the relay has never heard of, when every player has them', () => {
    const { send, last } = hub();
    send('a', { type: 'create', name: 'DUCK-11', character: 'vesper', settings: { ...settings, trackId: 'vesper-01' }, content: newer });
    const code = last('a', 'joined')!.room.code;
    expect(last('a', 'joined')!.openRoster).toBe(true);
    send('b', { type: 'join', code, name: 'MANGO-22', character: 'cadence', content: newer });
    expect(last('b', 'joined')!.room.players.map((p) => p.character)).toEqual(['vesper', 'cadence']);
    send('a', { type: 'settings', settings: { ...settings, trackId: 'cadence-02' } });
    expect(last('b', 'room')!.room.settings.trackId).toBe('cadence-02');
  });

  it('keeps a game with no content list on the first four, and never swaps a dancer', () => {
    const { send, last } = hub();
    send('old', { type: 'create', name: 'DUCK-11', character: 'neon', settings });
    const code = last('old', 'joined')!.room.code;
    send('new', { type: 'join', code, name: 'MANGO-22', character: 'cadence', content: ownContent() });
    expect(last('new', 'joined')).toBeUndefined();
    expect(last('new', 'error')).toMatchObject({ code: 'content' });
    send('new', { type: 'join', code, name: 'MANGO-22', character: 'sage', content: ownContent() });
    send('new', { type: 'character', character: 'cadence' });
    expect(last('new', 'error')!.message).toContain('DUCK-11');
    expect(last('new', 'room')!.room.players[1]!.character).toBe('sage');
    // The old player leaves; the newer game is now free to pick her and her songs.
    send('old', { type: 'leave' });
    send('new', { type: 'character', character: 'cadence' });
    send('new', { type: 'settings', settings: { ...settings, trackId: 'cadence-01' } });
    expect(last('new', 'room')!.room).toMatchObject({ settings: { trackId: 'cadence-01' }, players: [{ character: 'cadence' }] });
  });

  it('turns an old game away from a room it cannot draw', () => {
    const { send, last } = hub();
    send('new', { type: 'create', name: 'DUCK-11', character: 'cadence', settings, content: ownContent() });
    const code = last('new', 'joined')!.room.code;
    send('old', { type: 'join', code, name: 'MANGO-22', character: 'neon' });
    expect(last('old', 'joined')).toBeUndefined();
    expect(last('old', 'error')!.message).toContain('Reload');
  });

  it('refuses a song a player lacks and ids that are not ids', () => {
    const { send, last } = hub();
    send('a', { type: 'create', name: 'DUCK-11', character: 'neon', settings, content: newer });
    const code = last('a', 'joined')!.room.code;
    send('b', { type: 'join', code, name: 'MANGO-22', character: 'neon', content: ownContent() });
    send('a', { type: 'settings', settings: { ...settings, trackId: 'vesper-01' } });
    expect(last('a', 'error')!.message).toContain('MANGO-22');
    expect(last('b', 'room')!.room.settings.trackId).toBe('neon-01');
    for (const bad of ['<img>', 'X'.repeat(3), 'a'.repeat(40), '']) {
      send('c', { type: 'create', name: 'PIXEL-33', character: bad, settings, content: { characters: [bad], tracks: ['neon-01'] } });
      expect(last('c', 'joined')).toBeUndefined();
    }
  });

  it('has a client refuse content it does not have instead of substituting', () => {
    expect(canShow(['cadence', 'neon'], 'cadence-03')).toBe(true);
    expect(canShow(['vesper'], 'neon-01')).toBe(false);
    expect(canShow(['neon'], 'vesper-01')).toBe(false);
  });

  it('keeps the frozen baseline at the first four dancers', () => {
    expect(BASELINE_CONTENT.characters).toEqual(['neon', 'ginger', 'cherry', 'sage']);
    expect(BASELINE_CONTENT.tracks).toHaveLength(12);
  });
});
