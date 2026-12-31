/**
 * The online server on Cloudflare: online versus, the leaderboards in scores.ts and the players' charts in charts.ts.
 *
 * Versus: the Worker picks or checks the room code; one Durable Object
 * per code runs the same RoomHub as the local Node relay. Sockets use the hibernation API.
 */
import { DurableObject } from 'cloudflare:workers';
import { CODE_ALPHABET, CODE_LENGTH, makeRoomCode } from '../src/online/codes.ts';
import { RoomHub, type RoomSnapshot } from '../src/online/room.ts';
import type { ClientMessage, ServerMessage } from '../src/online/protocol';
import { answerCharts, CHART_BODY } from './charts.ts';
import { answerScores, SCORE_BODY } from './scores.ts';
import { serve, type ScoresEnv } from './shared.ts';

interface Env extends ScoresEnv {
  ROOMS: DurableObjectNamespace<VersusRoom>;
  ALLOWED_ORIGINS?: string;
}

const MAX_MESSAGE = 4096;
/** Four players plus room for a few being refused. */
const MAX_SOCKETS = 12;
/** A silent connection is dropped after one unanswered ping: 5-10 s in a match, 15-30 s in a lobby. */
const MATCH_HEARTBEAT_MS = 5_000;
/** Longer in the lobby so the object has time to hibernate between pings. */
const LOBBY_HEARTBEAT_MS = 15_000;

const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;
const ROOM_PATH = new RegExp(`^/room/([${CODE_ALPHABET}]{${CODE_LENGTH}})$`);

function originAllowed(origin: string | null, env: Env): boolean {
  // Browsers always send Origin on a WebSocket; scripts that omit it could fake it anyway.
  if (!origin || LOCAL_ORIGIN.test(origin)) return true;
  return (env.ALLOWED_ORIGINS ?? '').split(',').some((allowed) => allowed.trim() === origin);
}

const secureRandom = (): number => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const address = new URL(request.url);
    const { pathname } = address;
    const part = pathname.split('/')[1];
    if (part === 'scores' || part === 'charts') {
      if (!originAllowed(request.headers.get('Origin'), env)) return new Response('Origin not allowed', { status: 403 });
      return part === 'scores' ? serve(request, address, env, SCORE_BODY, answerScores) : serve(request, address, env, CHART_BODY, answerCharts);
    }
    const code = ROOM_PATH.exec(pathname)?.[1];
    if (pathname !== '/create' && !code) return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (!originAllowed(request.headers.get('Origin'), env)) return new Response('Origin not allowed', { status: 403 });

    const forward = (roomCode: string, create: boolean): Promise<Response> => {
      const url = new URL(request.url);
      url.search = new URLSearchParams({ code: roomCode, create: create ? '1' : '' }).toString();
      return env.ROOMS.get(env.ROOMS.idFromName(roomCode)).fetch(new Request(url, request));
    };
    if (code) return forward(code, false);
    // A new room: draw codes until one lands on an object nobody is using.
    for (let attempt = 0; attempt < 8; attempt++) {
      const response = await forward(makeRoomCode(secureRandom, () => false), true);
      if (response.status !== 409) return response;
    }
    return new Response('No free room code', { status: 503 });
  },
} satisfies ExportedHandler<Env>;

/** Kept on each socket so it survives hibernation. */
interface Seat {
  id: string;
  code: string;
  /** Opened through /create, so it may create this room. */
  create: boolean;
  /** Pinged and not heard from since. */
  waiting: boolean;
  /** This connection has given up its seat, or another one has taken it over. */
  replaced?: boolean;
}

interface Saved {
  room: RoomSnapshot;
  heartbeatAt: number;
}

export class VersusRoom extends DurableObject<Env> {
  private hub: RoomHub;
  private code = '';
  private heartbeatAt = 0;
  private stored = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.hub = new RoomHub(
      (id, message) => this.deliver(id, message),
      Date.now,
      secureRandom,
      () => this.code,
    );
    void ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<Saved>('room');
      if (!saved) return;
      this.stored = true;
      this.code = saved.room.state.code;
      this.heartbeatAt = saved.heartbeatAt;
      this.hub.restore(saved.room);
      // Sockets that did not survive (a redeploy or crash) are lost: held if resumable, else gone.
      const here = new Set(ctx.getWebSockets().map((ws) => this.seat(ws)).filter((s) => !s.replaced).map((s) => s.id));
      const gone = saved.room.state.players.filter((p) => !here.has(p.id));
      for (const p of gone) this.hub.lost(p.id);
      console.log(`room ${this.code} restored, ${here.size} connected, ${gone.length} lost`);
    });
  }

  private seat(ws: WebSocket): Seat {
    return ws.deserializeAttachment() as Seat;
  }

  private deliver(id: string, message: ServerMessage): void {
    for (const ws of this.ctx.getWebSockets()) {
      const seat = this.seat(ws);
      if (seat.id !== id || seat.replaced) continue;
      try {
        ws.send(JSON.stringify(message));
      } catch {
        /* closing; its close event handles the seat */
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const query = new URL(request.url).searchParams;
    const code = query.get('code') ?? '';
    const create = query.get('create') === '1';
    const open = this.ctx.getWebSockets().length;
    if (create && (open || this.hub.roomState(code))) return new Response('Code in use', { status: 409 });
    if (open >= MAX_SOCKETS) return new Response('Too many connections', { status: 429 });
    this.code = code;

    const { 0: client, 1: server } = new WebSocketPair();
    const seat: Seat = { id: crypto.randomUUID().slice(0, 8), code, create, waiting: false };
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(seat);
    await this.schedule();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const seat = this.seat(ws);
    this.code = seat.code;
    if (seat.replaced) return;
    if (typeof data !== 'string' || data.length > MAX_MESSAGE) return this.shut(ws, 1009, 'Message too large');
    if (seat.waiting) ws.serializeAttachment({ ...seat, waiting: false });
    if (data === 'pong') return;
    let message: ClientMessage;
    try {
      message = JSON.parse(data) as ClientMessage;
      // One socket, one room: create only from /create, join only the code in the address.
      if (message?.type === 'create' && (!seat.create || this.hub.roomState(seat.code))) {
        return this.deliver(seat.id, { type: 'error', code: 'bad-request', message: 'Bad request.' });
      }
      if (message?.type === 'join' && String(message.code).toUpperCase() !== seat.code) {
        return this.deliver(seat.id, { type: 'error', code: 'bad-code', message: 'No room with that code.' });
      }
      if (message?.type === 'resume') this.resume(ws, seat, message);
      else this.hub.handle(seat.id, message);
    } catch (error) {
      console.warn('bad message', (error as Error).message);
      return;
    }
    // These arrive several times a second or change nothing in the room, so there is nothing worth storing.
    if (message?.type !== 'progress' && message?.type !== 'battle' && message?.type !== 'emote') await this.save();
  }

  /** Move a new connection onto the seat its token opens, replacing whatever held it. */
  private resume(ws: WebSocket, seat: Seat, message: Extract<ClientMessage, { type: 'resume' }>): void {
    const id = String(message.code).toUpperCase() === seat.code ? this.hub.seatFor(seat.code, message.token) : null;
    if (!id) return this.deliver(seat.id, { type: 'error', code: 'expired', message: 'Your seat in that room has expired.' });
    if (seat.id !== id) this.hub.drop(seat.id); // one connection, one seat
    for (const old of this.ctx.getWebSockets()) {
      const held = this.seat(old);
      if (old === ws || held.id !== id) continue;
      old.serializeAttachment({ ...held, replaced: true });
      try {
        old.close(1000, 'replaced');
      } catch {
        /* already closed */
      }
    }
    ws.serializeAttachment({ ...seat, id, waiting: false });
    this.hub.back(id);
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    await this.leave(ws);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.leave(ws);
  }

  private shut(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code, reason);
    } catch {
      /* already closed */
    }
    return this.leave(ws);
  }

  private async leave(ws: WebSocket): Promise<void> {
    const seat = this.seat(ws);
    this.code = seat.code;
    try {
      ws.close(1000, 'bye');
    } catch {
      /* already closed */
    }
    // Each connection gives up its seat once: a late second close must not undo a resume.
    if (!seat.replaced) {
      ws.serializeAttachment({ ...seat, replaced: true });
      this.hub.lost(seat.id);
    }
    await this.save(ws);
  }

  /** Heartbeats and the load / finish time limits share the one alarm. */
  async alarm(): Promise<void> {
    const now = Date.now();
    this.hub.tick();
    if (now >= this.heartbeatAt) {
      this.heartbeatAt = 0;
      for (const ws of this.ctx.getWebSockets()) {
        if (ws.readyState !== WebSocket.OPEN) continue;
        const seat = this.seat(ws);
        this.code = seat.code;
        if (seat.waiting) await this.shut(ws, 1001, 'No heartbeat');
        else {
          ws.serializeAttachment({ ...seat, waiting: true });
          ws.send('ping');
        }
      }
    }
    await this.save();
  }

  /** Store the room (or forget an empty one) and set the next wake-up. */
  private async save(closing?: WebSocket): Promise<void> {
    await this.schedule(closing);
    const room = this.hub.snapshot(this.code);
    if (room) {
      this.stored = true;
      await this.ctx.storage.put<Saved>('room', { room, heartbeatAt: this.heartbeatAt });
    } else if (this.stored) {
      this.stored = false;
      await this.ctx.storage.delete('room');
    }
  }

  private async schedule(closing?: WebSocket): Promise<void> {
    const connected = this.ctx.getWebSockets().some((ws) => ws !== closing && ws.readyState === WebSocket.OPEN);
    if (!connected) {
      this.heartbeatAt = 0;
      // Held seats still have to expire when nobody is connected.
      const expiry = this.hub.nextDeadline(this.code);
      return expiry ? this.ctx.storage.setAlarm(expiry) : this.ctx.storage.deleteAlarm();
    }
    const phase = this.hub.roomState(this.code)?.phase;
    const every = phase === 'loading' || phase === 'playing' ? MATCH_HEARTBEAT_MS : LOBBY_HEARTBEAT_MS;
    const now = Date.now();
    // Keep an already due or sooner heartbeat; otherwise pull it in to the current interval.
    if (!this.heartbeatAt || this.heartbeatAt > now + every) this.heartbeatAt = now + every;
    const deadline = this.hub.nextDeadline(this.code);
    const at = deadline ? Math.min(deadline, this.heartbeatAt) : this.heartbeatAt;
    if ((await this.ctx.storage.getAlarm()) !== at) await this.ctx.storage.setAlarm(at);
  }
}
