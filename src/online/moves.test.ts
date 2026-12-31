import { describe, expect, it } from 'vitest';
import type { RoomPlayer, RoomState } from './protocol';
import { movesNote } from './view';

const player = (id: string, moves?: boolean): RoomPlayer => ({ id, name: id.toUpperCase(), character: 'neon', ready: true, ...(moves ? { moves } : {}) });
const room = (...players: RoomPlayer[]): RoomState => ({ code: 'ABCD', hostId: 'a', phase: 'lobby', settings: { trackId: 'neon-01', difficulty: 'normal' }, players, matchNo: 0 });

describe('who keeps an online match on plain notes', () => {
  it('says nothing when everyone has the moves, or while waiting for a second player', () => {
    expect(movesNote(room(player('a', true), player('b', true)), 'a')).toBe('');
    expect(movesNote(room(player('a')), 'a')).toBe('');
  });
  it('names the player, and yourself first', () => {
    expect(movesNote(room(player('a', true), player('b')), 'a')).toContain('B has Swipe Notes off');
    expect(movesNote(room(player('a'), player('b')), 'a')).toContain('your Swipe Notes are off');
  });
  it('stays out of a battle, which has moves of its own', () => {
    const battle = room(player('a'), player('b'));
    battle.settings = { ...battle.settings, mode: 'battle' };
    expect(movesNote(battle, 'a')).toBe('');
  });
});
