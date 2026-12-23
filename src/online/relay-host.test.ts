import { describe, expect, it, vi } from 'vitest';
import { RoomHub } from './room';
import { roomUrl, WebSocketTransport } from './transport';

const settings = { trackId: 'neon-03', difficulty: 'normal' as const };

describe('room hosting on one object per room', () => {
  it('uses the code it is given', () => {
    const hub = new RoomHub(() => {}, () => 0, () => 0.5, () => 'K7QM');
    hub.handle('h', { type: 'create', name: 'DUCK-11', character: 'neon', settings });
    expect(hub.roomState('K7QM')?.hostId).toBe('h');
  });

  it('survives a snapshot round trip mid-match, deadlines included', () => {
    let now = 1000;
    const first = new RoomHub(() => {}, () => now, () => 0.5, () => 'K7QM');
    first.handle('h', { type: 'create', name: 'DUCK-11', character: 'neon', settings });
    first.handle('g', { type: 'join', code: 'K7QM', name: 'FOX-22', character: 'sage' });
    expect(first.nextDeadline('K7QM')).toBe(0);
    first.handle('g', { type: 'ready', ready: true });
    first.handle('h', { type: 'start' });
    expect(first.nextDeadline('K7QM')).toBe(21_000);

    const sent: string[] = [];
    const second = new RoomHub((_id, m) => sent.push(m.type), () => now);
    second.restore(JSON.parse(JSON.stringify(first.snapshot('K7QM'))));
    second.handle('h', { type: 'loaded' });
    second.handle('g', { type: 'loaded' });
    expect(sent).toContain('go');
    second.handle('g', { type: 'finish', stats: { score: 9, accuracy: 90, combo: 1, maxCombo: 1, groove: 60 } });
    expect(second.nextDeadline('K7QM')).toBe(31_000);
    now = 31_000;
    second.tick();
    expect(sent).toContain('results');
  });
});

describe('transport', () => {
  it('puts the room in the address', () => {
    expect(roomUrl('ws://localhost:8787', null)).toBe('ws://localhost:8787/create');
    expect(roomUrl('wss://relay.example/', 'K7QM')).toBe('wss://relay.example/room/K7QM');
  });

  it('answers the heartbeat without passing it to the game', async () => {
    const sent: string[] = [];
    class FakeSocket {
      static OPEN = 1;
      static last: FakeSocket;
      readyState = 1;
      onopen?: () => void;
      onmessage?: (e: { data: string }) => void;
      onclose?: () => void;
      constructor() {
        FakeSocket.last = this;
      }
      send(data: string) {
        sent.push(data);
      }
      close() {}
    }
    vi.stubGlobal('WebSocket', FakeSocket);
    vi.stubGlobal('window', globalThis);
    const transport = new WebSocketTransport('ws://x/create');
    const seen = vi.fn();
    transport.onMessage = seen;
    const connected = transport.connect();
    FakeSocket.last.onopen!();
    await connected;
    FakeSocket.last.onmessage!({ data: 'ping' });
    expect(sent).toEqual(['pong']);
    expect(seen).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
