import { afterEach, describe, expect, it, vi } from 'vitest';
import { LOBBY_SILENCE_MS, MATCH_SILENCE_MS, WebSocketTransport } from './transport';

class FakeSocket {
  static OPEN = 1;
  static last: FakeSocket;
  readyState = 1;
  closed = false;
  onopen?: () => void;
  onmessage?: (e: { data: string }) => void;
  onclose?: () => void;
  constructor() {
    FakeSocket.last = this;
  }
  send() {}
  close() {
    this.closed = true;
  }
}

async function open() {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.stubGlobal('window', globalThis);
  const transport = new WebSocketTransport('ws://x/create');
  const lost = vi.fn();
  transport.onClose = lost;
  const connected = transport.connect();
  FakeSocket.last.onopen!();
  await connected;
  return { transport, lost, socket: FakeSocket.last };
}

const pingEvery = (socket: FakeSocket, ms: number, times: number) => {
  for (let i = 0; i < times; i++) {
    vi.advanceTimersByTime(ms);
    socket.onmessage!({ data: 'ping' });
  }
};

describe('silent connection loss', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('gives up once, after the lobby limit, without waiting for a close event', async () => {
    const { lost, socket } = await open();
    vi.advanceTimersByTime(LOBBY_SILENCE_MS);
    expect(lost).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(lost).toHaveBeenCalledTimes(1);
    expect(socket.closed).toBe(true);
    socket.onclose!();
    expect(lost).toHaveBeenCalledTimes(1);
  });

  it('stays connected while late pings keep arriving', async () => {
    const { transport, lost, socket } = await open();
    pingEvery(socket, 25_000, 8);
    transport.silenceLimitMs = MATCH_SILENCE_MS;
    pingEvery(socket, 12_000, 8);
    expect(lost).not.toHaveBeenCalled();
    vi.advanceTimersByTime(MATCH_SILENCE_MS + 2000);
    expect(lost).toHaveBeenCalledTimes(1);
  });

  it('does not count time while the tab was frozen', async () => {
    const { transport, lost } = await open();
    transport.silenceLimitMs = MATCH_SILENCE_MS;
    vi.advanceTimersByTime(5000);
    vi.setSystemTime(Date.now() + 120_000);
    vi.advanceTimersByTime(2000);
    expect(lost).not.toHaveBeenCalled();
  });

  it('stops watching once closed', async () => {
    const { transport, lost } = await open();
    transport.close();
    vi.advanceTimersByTime(LOBBY_SILENCE_MS * 2);
    expect(lost).not.toHaveBeenCalled();
  });
});
