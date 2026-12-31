/**
 * Room state machine run by the relay. No sockets or timers in here, so it can be unit tested
 * and moved onto whichever production relay is chosen.
 */
import { isGuestName, makeGuestName, makeRoomCode } from './codes.ts';
import type {
  BattleWire,
  ClientMessage,
  ContentList,
  MatchInfo,
  MatchSettings,
  OnlineCharacter,
  PlayerStats,
  RelayFeature,
  ResultRow,
  RoomErrorCode,
  RoomState,
  ServerMessage,
} from './protocol';

export const MAX_PLAYERS = 4;
/** A battle is one against one. */
export const BATTLE_PLAYERS = 2;
export const LOAD_TIMEOUT_MS = 20_000;
export const FINISH_GRACE_MS = 30_000;
export const START_DELAY_MS = 600;
/** How long a seat is held after the relay notices that its connection is gone. */
export const AWAY_HOLD_MS = 45_000;
/** Longer in a room nobody has joined yet: on a phone, the host leaves the game to send the invite. */
export const INVITE_HOLD_MS = 600_000;
/** One emote per player in this time. Faster ones are dropped. */
export const EMOTE_GAP_MS = 1_200;
export const FEATURES: RelayFeature[] = ['expert', 'battle', 'emote', 'moves'];

/** One room as plain JSON, so a host that sleeps between messages can store and restore it. */
export type RoomSnapshot = Omit<Room, 'match'> & { match: MatchPlayer[] };

export type Send = (clientId: string, message: ServerMessage) => void;

interface MatchPlayer extends ResultRow {
  loaded: boolean;
  finished: boolean;
}

export interface Room {
  state: RoomState;
  match: Map<string, MatchPlayer>;
  /** What each player's game can show, by player id. Rooms saved by an older relay have none. */
  content?: Record<string, ContentList>;
  loadDeadline: number;
  finishDeadline: number;
  /** Secret per seat for taking it back, by player id. Never sent to anyone else. */
  tokens?: Record<string, string>;
  /** Someone besides the host has been in this room. */
  joined?: boolean;
  /** When each disconnected seat is given up, by player id. */
  away?: Record<string, number>;
  /** The last results, for a player who was disconnected when they went out. */
  last?: { matchNo: number; rows: ResultRow[] };
  /** Whether the match under way uses the moves, and when it was started. */
  moves?: boolean;
  startedAt?: number;
}

/**
 * The relay keeps no roster. Ids are checked for shape, and each player says what their game has,
 * so a new dancer or song needs a new game build but no relay deploy.
 */
const CHARACTER_ID = /^[a-z][a-z0-9-]{0,23}$/;
const TRACK_ID = /^[a-z][a-z0-9-]{0,27}-[0-9]{2}$/;
const MAX_CONTENT = 128;
/** What games that send no content list can show. A record of old builds: never add to it. */
const BASELINE_DANCERS: OnlineCharacter[] = ['neon', 'ginger', 'cherry', 'sage'];
export const BASELINE_CONTENT: ContentList = {
  characters: BASELINE_DANCERS,
  tracks: BASELINE_DANCERS.flatMap((c) => [1, 2, 3].map((n) => `${c}-0${n}`)),
};
/** The same for games that send no levels or match kinds. */
const BASELINE_LEVELS = ['chill', 'normal', 'hard'];
const WORD = /^[a-z][a-z0-9-]{0,15}$/;
const MAX_EVENTS = 48;
const MAX_FIELDS = 8;
const DIFFICULTIES = ['chill', 'normal', 'hard', 'expert'];
const zeroStats = (): PlayerStats => ({ score: 0, accuracy: 0, combo: 0, maxCombo: 0, groove: 60 });

function cleanSettings(s: unknown): MatchSettings | null {
  const value = s as MatchSettings | null;
  if (!value || typeof value.trackId !== 'string' || !TRACK_ID.test(value.trackId)) return null;
  if (!DIFFICULTIES.includes(value.difficulty)) return null;
  return { trackId: value.trackId, difficulty: value.difficulty, ...(value.mode === 'battle' ? { mode: 'battle' as const } : {}) };
}

const isCharacter = (id: unknown): id is OnlineCharacter => typeof id === 'string' && CHARACTER_ID.test(id);

function cleanContent(c: unknown): ContentList {
  const v = c as ContentList | undefined;
  const list = (ids: unknown, ok: RegExp): string[] | null =>
    Array.isArray(ids) && ids.length <= MAX_CONTENT && ids.every((id) => typeof id === 'string' && ok.test(id)) ? ids : null;
  const characters = list(v?.characters, CHARACTER_ID);
  const tracks = list(v?.tracks, TRACK_ID);
  if (!characters || !tracks) return BASELINE_CONTENT;
  const levels = list(v?.levels, WORD);
  const modes = list(v?.modes, WORD);
  return { characters, tracks, ...(levels ? { levels } : {}), ...(modes ? { modes } : {}) };
}

const SONG = 'that song';
/** Why a game with this content cannot play these settings, or null. */
function cannotPlay(content: ContentList, s: MatchSettings): string | null {
  if (!content.tracks.includes(s.trackId)) return SONG;
  if (!(content.levels ?? BASELINE_LEVELS).includes(s.difficulty)) return 'that difficulty';
  if (s.mode && !content.modes?.includes(s.mode)) return 'Battle';
  return null;
}

/** Flat, small objects of plain words and numbers, or null. What they mean is up to the games. */
function cleanEvents(events: unknown): BattleWire[] | null {
  if (!Array.isArray(events) || !events.length || events.length > MAX_EVENTS) return null;
  for (const event of events as unknown[]) {
    if (!event || typeof event !== 'object' || Array.isArray(event)) return null;
    const fields = Object.entries(event);
    if (fields.length > MAX_FIELDS) return null;
    for (const [key, value] of fields) {
      if (!WORD.test(key)) return null;
      if (typeof value === 'string' ? !WORD.test(value) : typeof value === 'number' ? !Number.isFinite(value) : typeof value !== 'boolean') return null;
    }
  }
  return events as BattleWire[];
}

function cleanStats(s: unknown): PlayerStats | null {
  const v = s as PlayerStats | null;
  if (!v) return null;
  const nums = [v.score, v.accuracy, v.combo, v.maxCombo, v.groove];
  if (!nums.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < 1e9)) return null;
  return {
    score: Math.round(v.score),
    accuracy: Math.min(100, v.accuracy),
    combo: Math.round(v.combo),
    maxCombo: Math.round(v.maxCombo),
    groove: Math.min(100, v.groove),
  };
}

export class RoomHub {
  private rooms = new Map<string, Room>();
  private where = new Map<string, string>();

  private send: Send;
  private now: () => number;
  private random: () => number;

  private newCode: (() => string) | null;
  private emotedAt = new Map<string, number>();

  /** newCode: a host with one object per room already knows the code. */
  constructor(send: Send, now: () => number = Date.now, random: () => number = Math.random, newCode: (() => string) | null = null) {
    this.newCode = newCode;
    this.send = send;
    this.now = now;
    this.random = random;
  }

  roomState(code: string): RoomState | undefined {
    return this.rooms.get(code)?.state;
  }

  private fail(id: string, code: RoomErrorCode, message: string): void {
    this.send(id, { type: 'error', code, message });
  }

  private broadcast(room: Room, message: ServerMessage, except?: string): void {
    for (const p of room.state.players) if (p.id !== except) this.send(p.id, message);
  }

  private publish(room: Room): void {
    this.broadcast(room, { type: 'room', room: room.state });
  }

  /** The name of a player whose game cannot show this dancer. */
  private lacks(room: Room, id: string): string | undefined {
    return room.state.players.find((p) => !(room.content?.[p.id] ?? BASELINE_CONTENT).characters.includes(id))?.name;
  }

  private matchInfo(room: Room): MatchInfo {
    const { state } = room;
    return { matchNo: state.matchNo, settings: state.settings, players: state.players, hostId: state.hostId, moves: room.moves === true };
  }

  /** Turn a change down and resend the room, so the sender's screen shows what is really set. */
  private refuse(room: Room, id: string, message: string): void {
    this.send(id, { type: 'room', room: room.state });
    this.fail(id, 'content', message);
  }

  private freeName(room: Room | null, requested: unknown): string {
    let name = isGuestName(requested) ? requested : makeGuestName(this.random);
    while (room?.state.players.some((p) => p.name === name)) name = makeGuestName(this.random);
    return name;
  }

  handle(id: string, msg: ClientMessage): void {
    if (!msg || typeof msg !== 'object') return this.fail(id, 'bad-request', 'Bad request.');
    if (msg.type === 'create') return this.create(id, msg);
    if (msg.type === 'join') return this.join(id, msg);
    if (msg.type === 'leave') return this.drop(id);
    const room = this.rooms.get(this.where.get(id) ?? '');
    const player = room?.state.players.find((p) => p.id === id);
    if (!room || !player) return this.fail(id, 'bad-request', 'You are not in a room.');
    const state = room.state;

    switch (msg.type) {
      case 'settings': {
        if (state.hostId !== id) return this.fail(id, 'not-host', 'Only the host can change these.');
        const settings = cleanSettings(msg.settings);
        if (!settings || state.phase !== 'lobby') return this.fail(id, 'bad-request', 'Settings are locked.');
        for (const p of state.players) {
          const what = cannotPlay(room.content?.[p.id] ?? BASELINE_CONTENT, settings);
          // Whoever asks for a difficulty or a battle has it.
          if (what && (p.id !== id || what === SONG)) return this.refuse(room, id, `${p.name}'s game does not have ${what}. Pick another, or ask them to reload.`);
        }
        if (settings.mode === 'battle' && state.players.length > BATTLE_PLAYERS) return this.refuse(room, id, 'Battle is for two players.');
        state.settings = settings;
        for (const p of state.players) p.ready = p.id === state.hostId;
        return this.publish(room);
      }
      case 'character': {
        if (!isCharacter(msg.character) || state.phase !== 'lobby') return;
        const lacking = this.lacks(room, msg.character);
        if (lacking) return this.refuse(room, id, `${lacking}'s game cannot show that dancer. Pick another, or ask them to reload.`);
        player.character = msg.character;
        return this.publish(room);
      }
      case 'ready':
        if (state.phase !== 'lobby' || state.hostId === id) return;
        player.ready = Boolean(msg.ready);
        return this.publish(room);
      case 'moves':
        if (state.phase !== 'lobby') return;
        if (msg.on === true) player.moves = true;
        else delete player.moves;
        return this.publish(room);
      case 'emote': {
        if (typeof msg.emote !== 'string' || !WORD.test(msg.emote)) return;
        const now = this.now();
        if (now - (this.emotedAt.get(id) ?? -Infinity) < EMOTE_GAP_MS) return;
        this.emotedAt.set(id, now);
        return this.broadcast(room, { type: 'emote', id, emote: msg.emote }, id);
      }
      case 'battle': {
        const events = cleanEvents(msg.events);
        if (!events || state.settings.mode !== 'battle' || state.phase !== 'playing' || !room.match.has(id)) return;
        return this.broadcast(room, { type: 'battle', id, events }, id);
      }
      case 'start':
        return this.start(room, id, Boolean(msg.rematch));
      case 'loaded': {
        const entry = room.match.get(id);
        if (entry) entry.loaded = true;
        return this.maybeGo(room);
      }
      case 'progress':
      case 'finish': {
        const entry = room.match.get(id);
        const stats = cleanStats(msg.stats);
        if (state.phase !== 'playing' || !entry || entry.finished || !stats) return;
        entry.stats = stats;
        this.broadcast(room, { type: 'progress', id, stats }, id);
        if (msg.type === 'finish') {
          entry.finished = true;
          if (!room.finishDeadline) room.finishDeadline = this.now() + FINISH_GRACE_MS;
          this.maybeResults(room);
        }
        return;
      }
      default:
        return this.fail(id, 'bad-request', 'Unknown message.');
    }
  }

  private create(id: string, msg: Extract<ClientMessage, { type: 'create' }>): void {
    const settings = cleanSettings(msg.settings);
    const content = cleanContent(msg.content);
    if (!settings || !isCharacter(msg.character)) return this.fail(id, 'bad-request', 'Bad request.');
    if (!content.characters.includes(msg.character) || !content.tracks.includes(settings.trackId)) return this.fail(id, 'bad-request', 'Bad request.');
    this.drop(id);
    const code = this.newCode?.() ?? makeRoomCode(this.random, (c) => this.rooms.has(c));
    const room: Room = {
      state: {
        code,
        hostId: id,
        phase: 'lobby',
        settings,
        matchNo: 0,
        players: [{ id, name: this.freeName(null, msg.name), character: msg.character, ready: true, ...(msg.moves === true ? { moves: true } : {}) }],
      },
      match: new Map(),
      content: { [id]: content },
      loadDeadline: 0,
      finishDeadline: 0,
    };
    this.rooms.set(code, room);
    this.where.set(id, code);
    this.send(id, { type: 'joined', you: id, room: room.state, openRoster: true, token: this.issueToken(room, id, msg.resume), can: FEATURES });
  }

  private join(id: string, msg: Extract<ClientMessage, { type: 'join' }>): void {
    const room = this.rooms.get(String(msg.code).toUpperCase());
    if (!room) return this.fail(id, 'bad-code', 'No room with that code.');
    if (room.state.players.some((p) => p.id === id)) return;
    const battle = room.state.settings.mode === 'battle';
    if (room.state.players.length >= (battle ? BATTLE_PLAYERS : MAX_PLAYERS)) return this.fail(id, 'full', battle ? 'That room is full. Battle is for two players.' : 'That room is full.');
    if (room.state.phase !== 'lobby') return this.fail(id, 'in-progress', 'That room is mid-match. Try again after it ends.');
    const content = cleanContent(msg.content);
    if (!isCharacter(msg.character) || !content.characters.includes(msg.character)) return this.fail(id, 'bad-request', 'Bad request.');
    const missing = cannotPlay(content, room.state.settings);
    if (missing && missing !== SONG) return this.fail(id, 'content', 'This room is using a difficulty or mode your game does not have. Reload the game and join again.');
    if (missing || room.state.players.some((p) => !content.characters.includes(p.character))) {
      return this.fail(id, 'content', 'This room is using a dancer or song your game does not have. Reload the game and join again.');
    }
    const lacking = this.lacks(room, msg.character);
    if (lacking) return this.fail(id, 'content', `${lacking}'s game cannot show your dancer. Pick another, or ask them to reload.`);
    this.drop(id);
    (room.content ??= {})[id] = content;
    room.joined = true;
    room.state.players.push({ id, name: this.freeName(room, msg.name), character: msg.character, ready: false, ...(msg.moves === true ? { moves: true } : {}) });
    this.where.set(id, room.state.code);
    this.send(id, { type: 'joined', you: id, room: room.state, openRoster: true, token: this.issueToken(room, id, msg.resume), can: FEATURES });
    this.publish(room);
  }

  /** Only games that say they can resume get a held seat; older ones leave as soon as they drop. */
  private issueToken(room: Room, id: string, resume: unknown): string | undefined {
    return resume === true ? ((room.tokens ??= {})[id] = crypto.randomUUID()) : undefined;
  }

  private start(room: Room, id: string, rematch: boolean): void {
    const state = room.state;
    if (state.hostId !== id) return this.fail(id, 'not-host', 'Only the host can start.');
    if (state.phase !== 'lobby') return;
    if (state.players.length < 2) return this.fail(id, 'not-ready', 'Waiting for a second player.');
    const away = state.players.find((p) => p.away);
    if (away) return this.fail(id, 'not-ready', `${away.name} is reconnecting.`);
    const waiting = state.players.find((p) => !p.ready && p.id !== state.hostId);
    if (waiting && !(rematch && state.matchNo > 0)) return this.fail(id, 'not-ready', `${waiting.name} is not ready yet.`);
    state.phase = 'loading';
    state.matchNo += 1;
    room.moves = state.settings.mode !== 'battle' && state.players.every((p) => p.moves === true);
    room.finishDeadline = 0;
    room.loadDeadline = this.now() + LOAD_TIMEOUT_MS;
    room.match = new Map(
      state.players.map((p) => [
        p.id,
        { id: p.id, name: p.name, character: p.character, host: p.id === state.hostId, stats: zeroStats(), dnf: null, loaded: false, finished: false },
      ]),
    );
    this.publish(room);
    this.broadcast(room, { type: 'load', match: this.matchInfo(room) });
  }

  private maybeGo(room: Room, force = false): void {
    if (room.state.phase !== 'loading') return;
    const entries = [...room.match.values()];
    if (room.state.settings.mode === 'battle') {
      const out = entries.find((m) => m.dnf || (force && !m.loaded));
      if (out) return this.cancel(room, out.dnf ? `${out.name} left before the battle started.` : `The song did not load in time for ${out.name}.`);
    }
    if (!force && entries.some((m) => !m.dnf && !m.loaded)) return;
    room.startedAt = this.now() + START_DELAY_MS;
    room.state.phase = 'playing';
    this.publish(room);
    this.broadcast(room, { type: 'go', delayMs: START_DELAY_MS });
  }

  /** Back to the lobby without a result. */
  private cancel(room: Room, message: string): void {
    this.toLobby(room);
    this.broadcast(room, { type: 'cancelled', message });
    this.publish(room);
  }

  private toLobby(room: Room): void {
    room.state.phase = 'lobby';
    room.finishDeadline = 0;
    room.match = new Map();
    for (const p of room.state.players) p.ready = p.id === room.state.hostId;
  }

  private maybeResults(room: Room, force = false): void {
    if (room.state.phase !== 'playing') return;
    const entries = [...room.match.values()];
    if (!force && entries.some((m) => !m.finished && !m.dnf)) return;
    const rows: ResultRow[] = entries.map(({ loaded: _l, finished, ...row }) => ({
      ...row,
      dnf: row.dnf ?? (finished ? null : room.away?.[row.id] ? 'disconnected' : 'timeout'),
    }));
    room.last = { matchNo: room.state.matchNo, rows };
    this.toLobby(room);
    this.broadcast(room, { type: 'results', rows });
    this.publish(room);
  }

  /** A connection closed without the player leaving. Hold the seat if their game can take it back. */
  lost(id: string): void {
    const room = this.rooms.get(this.where.get(id) ?? '');
    const player = room?.state.players.find((p) => p.id === id);
    if (!room || !player || !room.tokens?.[id]) return this.drop(id);
    if (player.away) return;
    player.away = true;
    (room.away ??= {})[id] = this.now() + (room.joined ? AWAY_HOLD_MS : INVITE_HOLD_MS);
    this.publish(room);
  }

  /** The seat a resume token opens, or null. The relay then moves the new connection onto that id. */
  seatFor(code: unknown, token: unknown): string | null {
    const tokens = this.rooms.get(String(code).toUpperCase())?.tokens;
    if (!tokens || typeof token !== 'string') return null;
    return Object.keys(tokens).find((id) => tokens[id] === token) ?? null;
  }

  /** The player of this seat is connected again, under the id seatFor() returned. */
  back(id: string): void {
    const room = this.rooms.get(this.where.get(id) ?? '');
    const player = room?.state.players.find((p) => p.id === id);
    if (!room || !player) return;
    delete player.away;
    delete room.away?.[id];
    const state = room.state;
    const match: MatchInfo | undefined =
      state.phase !== 'lobby' && room.match.has(id)
        ? { ...this.matchInfo(room), ...(state.phase === 'playing' && room.startedAt ? { runningMs: Math.max(0, this.now() - room.startedAt) } : {}) }
        : undefined;
    const results = room.last?.rows.some((r) => r.id === id) ? room.last : undefined;
    this.send(id, { type: 'resumed', you: id, room: state, match, results });
    for (const p of state.players) if (p.id !== id) this.send(p.id, { type: 'room', room: state });
  }

  /** A player left, or their seat was given up. The next player in the room becomes host. */
  drop(id: string): void {
    const code = this.where.get(id);
    if (!code) return;
    this.where.delete(id);
    this.emotedAt.delete(id);
    const room = this.rooms.get(code);
    if (!room) return;
    const state = room.state;
    state.players = state.players.filter((p) => p.id !== id);
    delete room.content?.[id];
    delete room.tokens?.[id];
    delete room.away?.[id];
    if (!state.players.length) {
      this.rooms.delete(code);
      return;
    }
    if (state.hostId === id) {
      const next = state.players.find((p) => !p.away) ?? state.players[0];
      state.hostId = next.id;
      next.ready = true;
    }
    const entry = room.match.get(id);
    if (entry && !entry.finished) {
      entry.dnf = 'disconnected';
      this.broadcast(room, { type: 'gone', id });
    }
    this.publish(room);
    this.maybeGo(room);
    this.maybeResults(room);
  }

  snapshot(code: string): RoomSnapshot | undefined {
    const room = this.rooms.get(code);
    return room && { ...room, match: [...room.match.values()] };
  }

  restore(snapshot: RoomSnapshot): void {
    const room: Room = { ...snapshot, match: new Map(snapshot.match.map((m) => [m.id, m])) };
    this.rooms.set(room.state.code, room);
    for (const p of room.state.players) this.where.set(p.id, room.state.code);
  }

  /** When tick() next has something to do for this room, or 0 if nothing is timed. */
  nextDeadline(code: string): number {
    const room = this.rooms.get(code);
    if (!room) return 0;
    const phase = room.state.phase;
    const match = phase === 'loading' ? room.loadDeadline : phase === 'playing' ? room.finishDeadline : 0;
    const times = [match, ...Object.values(room.away ?? {})].filter((t) => t > 0);
    return times.length ? Math.min(...times) : 0;
  }

  /** Call about once a second, or at nextDeadline(). */
  tick(): void {
    const now = this.now();
    for (const room of this.rooms.values()) {
      if (room.state.phase === 'loading' && now >= room.loadDeadline) this.maybeGo(room, true);
      if (room.state.phase === 'playing' && room.finishDeadline && now >= room.finishDeadline) this.maybeResults(room, true);
      for (const [id, until] of Object.entries(room.away ?? {})) if (now >= until) this.drop(id);
    }
  }
}
