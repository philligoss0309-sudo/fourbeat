/** Online versus wire format. Shared by the browser client and the local staging relay. */
/**
 * A dancer id. The relay checks its shape only, so new dancers need no relay change; a client checks
 * what it receives against its own roster before drawing it.
 */
export type OnlineCharacter = CharacterId;
/** The dancers and songs one player's game can show. */
export interface ContentList {
  characters: string[];
  tracks: string[];
  /** Difficulties and match kinds beyond the first three and the plain duel. Missing from older games. */
  levels?: string[];
  modes?: string[];
}
import type { CharacterId } from '../dancers/characters';
export type OnlineDifficulty = 'chill' | 'normal' | 'hard' | 'expert';
/** What a newer relay can do. Older ones send no list. */
export type RelayFeature = 'expert' | 'battle' | 'emote' | 'moves';

export interface MatchSettings {
  /** Built-in track id. Its BPM is fixed by the recording, so BPM is not sent separately. */
  trackId: string;
  difficulty: OnlineDifficulty;
  /** Two players trading turns. Left out for a plain duel, so older games see what they always did. */
  mode?: 'battle';
}

/**
 * One thing that happened in a battle, as a flat object. The relay checks its shape and size only and hands it to the
 * other player; `src/battle/link.ts` says what the events mean, so changing them needs no relay deploy.
 */
export type BattleWire = Record<string, string | number | boolean>;

export interface PlayerStats {
  score: number;
  /** 0-100. 0 until the first note is judged. */
  accuracy: number;
  combo: number;
  maxCombo: number;
  groove: number;
}

export interface RoomPlayer {
  id: string;
  name: string;
  character: OnlineCharacter;
  ready: boolean;
  /** Connection lost; the seat is held for them for a short while. */
  away?: boolean;
  /** This player's game can play Swipes, Slams and Glides, and they have them on. */
  moves?: boolean;
}

export interface RoomState {
  code: string;
  hostId: string;
  phase: 'lobby' | 'loading' | 'playing';
  settings: MatchSettings;
  players: RoomPlayer[];
  /** Matches started in this room. */
  matchNo: number;
}

export interface MatchInfo {
  matchNo: number;
  settings: MatchSettings;
  players: RoomPlayer[];
  hostId: string;
  /** Everyone in this match plays Swipes, Slams and Glides. Fixed when it starts, and never in a battle. */
  moves?: boolean;
  /** Only when coming back to a running match: how long ago it was started. */
  runningMs?: number;
}

export interface ResultRow {
  id: string;
  name: string;
  character: OnlineCharacter;
  host: boolean;
  stats: PlayerStats;
  /** Why this row has no final result, if it has none. */
  dnf: 'disconnected' | 'timeout' | null;
}

export type ClientMessage =
  // resume: this game can take its seat back after a lost connection, so hold it.
  | { type: 'create'; name: string; character: OnlineCharacter; settings: MatchSettings; content?: ContentList; resume?: boolean; moves?: boolean }
  | { type: 'join'; code: string; name: string; character: OnlineCharacter; content?: ContentList; resume?: boolean; moves?: boolean }
  // Sent on a new connection in place of join. The relay handles it, not the room.
  | { type: 'resume'; code: string; token: string }
  | { type: 'settings'; settings: MatchSettings }
  | { type: 'character'; character: OnlineCharacter }
  | { type: 'ready'; ready: boolean }
  // Lobby only, like ready.
  | { type: 'moves'; on: boolean }
  // Any time in a room. A name from src/online/emotes.ts.
  | { type: 'emote'; emote: string }
  // During a battle.
  | { type: 'battle'; events: BattleWire[] }
  | { type: 'start'; rematch?: boolean }
  | { type: 'loaded' }
  | { type: 'progress'; stats: PlayerStats }
  | { type: 'finish'; stats: PlayerStats }
  | { type: 'leave' };

export type RoomErrorCode = 'bad-code' | 'full' | 'in-progress' | 'not-host' | 'not-ready' | 'bad-request' | 'content' | 'expired';

export type ServerMessage =
  // openRoster is absent from relays that only accept the first four dancers.
  // token is absent from relays that cannot hold a seat, and can from relays without anything in it.
  | { type: 'joined'; you: string; room: RoomState; openRoster?: boolean; token?: string; can?: RelayFeature[] }
  // match: there is one running that this player is in. results: the last ones that included them.
  | { type: 'resumed'; you: string; room: RoomState; match?: MatchInfo; results?: { matchNo: number; rows: ResultRow[] } }
  | { type: 'room'; room: RoomState }
  | { type: 'error'; code: RoomErrorCode; message: string }
  | { type: 'load'; match: MatchInfo }
  | { type: 'go'; delayMs: number }
  | { type: 'progress'; id: string; stats: PlayerStats }
  | { type: 'emote'; id: string; emote: string }
  | { type: 'battle'; id: string; events: BattleWire[] }
  // A battle needs both players, so it is called off when one cannot load or leaves before the start.
  | { type: 'cancelled'; message: string }
  | { type: 'gone'; id: string }
  | { type: 'results'; rows: ResultRow[] };
