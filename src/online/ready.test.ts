import { describe, expect, it } from 'vitest';
import type { RoomState } from './protocol';
import { roomStartable } from './view';

const room = (patch: Partial<RoomState> = {}, guest: Partial<RoomState['players'][number]> = {}): RoomState => ({
  code: 'ABCD',
  hostId: 'h',
  phase: 'lobby',
  settings: { trackId: 'neon-01', difficulty: 'normal' },
  players: [
    { id: 'h', name: 'Host', character: 'neon', ready: true },
    { id: 'g', name: 'Guest', character: 'sage', ready: true, ...guest },
  ],
  matchNo: 0,
  ...patch,
});

describe('versus lobby ready check', () => {
  it('is startable with two players, nobody reconnecting and every guest ready', () => {
    expect(roomStartable(room())).toBe(true);
  });
  it('is not startable alone, with a guest not ready, with anyone reconnecting, or outside the lobby', () => {
    expect(roomStartable(room({ players: room().players.slice(0, 1) }))).toBe(false);
    expect(roomStartable(room({}, { ready: false }))).toBe(false);
    expect(roomStartable(room({}, { away: true }))).toBe(false);
    expect(roomStartable(room({ phase: 'loading' }))).toBe(false);
    expect(roomStartable(room({ phase: 'playing' }))).toBe(false);
  });
});
