import type { ClientMessage, ServerMessage } from './protocol';

export const HEARTBEAT_PING = 'ping';
export const HEARTBEAT_PONG = 'pong';

/**
 * Longest the client waits without hearing anything before it calls the connection lost.
 * The relay pings every 15 s in a lobby and every 5 s from loading to results, so each limit is
 * at least two missed pings, and later than the point where the relay itself closes the connection.
 * The relay then holds the seat for a while, and the game tries to take it back.
 */
export const LOBBY_SILENCE_MS = 35_000;
export const MATCH_SILENCE_MS = 15_000;
const WATCH_MS = 1_000;
/** A longer gap between checks means this tab was frozen, not that the relay went quiet. */
const STALLED_MS = 5_000;

/**
 * The Durable Object relay keeps one object per room, so the room is chosen by the address:
 * /create for a new room, /room/CODE to join one. The local Node relay ignores the path.
 */
export function roomUrl(base: string, code: string | null): string {
  return `${base.replace(/\/+$/, '')}/${code ? `room/${code}` : 'create'}`;
}

/** The only thing the game knows about the network. A production relay implements this. */
export interface RelayTransport {
  connect(): Promise<void>;
  send(message: ClientMessage): void;
  close(): void;
  onMessage: (message: ServerMessage) => void;
  onClose: () => void;
}

export class WebSocketTransport implements RelayTransport {
  onMessage: (message: ServerMessage) => void = () => {};
  onClose: () => void = () => {};
  /** How long a silence means the connection is gone. The controller shortens it during a match. */
  silenceLimitMs = LOBBY_SILENCE_MS;
  private socket: WebSocket | null = null;
  private url: string;
  private watch = 0;
  private lastHeard = 0;

  constructor(url: string) {
    this.url = url;
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(this.url);
      this.socket = socket;
      const timer = window.setTimeout(() => socket.close(), 6000);
      socket.onopen = () => {
        window.clearTimeout(timer);
        this.startWatch(socket);
        resolve();
      };
      socket.onmessage = (event) => {
        this.lastHeard = Date.now();
        // The Durable Object relay cannot send protocol pings, so it asks in a text frame.
        if (event.data === HEARTBEAT_PING) return socket.send(HEARTBEAT_PONG);
        try {
          this.onMessage(JSON.parse(String(event.data)) as ServerMessage);
        } catch {
          /* ignore a malformed frame */
        }
      };
      socket.onclose = () => {
        window.clearTimeout(timer);
        reject(new Error('Relay unreachable'));
        if (this.socket !== socket) return;
        window.clearInterval(this.watch);
        this.onClose();
      };
    });
  }

  send(message: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  /** A silently dead network sends no close event, so give up on the socket ourselves. */
  private startWatch(socket: WebSocket): void {
    let checked = (this.lastHeard = Date.now());
    window.clearInterval(this.watch);
    this.watch = window.setInterval(() => {
      const now = Date.now();
      if (now - checked > STALLED_MS) this.lastHeard = now; // let queued frames arrive first
      checked = now;
      if (now - this.lastHeard <= this.silenceLimitMs || this.socket !== socket) return;
      window.clearInterval(this.watch);
      // A dead socket can take minutes to report its own close, so detach before closing.
      this.socket = null;
      socket.close();
      this.onClose();
    }, WATCH_MS);
  }

  close(): void {
    window.clearInterval(this.watch);
    const socket = this.socket;
    this.socket = null;
    socket?.close();
  }
}

/**
 * Staging only: VITE_VERSUS_RELAY, or a relay on port 8787 of this computer or LAN host.
 * Anywhere else (including GitHub Pages) there is no relay and the menu entry stays hidden.
 */
export function relayUrl(hostname: string, configured?: string): string {
  if (configured) return configured;
  const local = /^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(hostname);
  return local ? `ws://${hostname}:8787` : '';
}
