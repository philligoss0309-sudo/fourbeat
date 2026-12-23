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
}
import type { CharacterId } from '../characters';
export type OnlineDifficulty = 'chill' | 'normal' | 'hard';

export interface MatchSettings {
  /** Built-in track id. Its BPM is fixed by the recording, so BPM is not sent separately. */
  trackId: string;
  difficulty: OnlineDifficulty;
}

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
  | { type: 'create'; name: string; character: OnlineCharacter; settings: MatchSettings; content?: ContentList }
  | { type: 'join'; code: string; name: string; character: OnlineCharacter; content?: ContentList }
  | { type: 'settings'; settings: MatchSettings }
  | { type: 'character'; character: OnlineCharacter }
  | { type: 'ready'; ready: boolean }
  | { type: 'start'; rematch?: boolean }
  | { type: 'loaded' }
  | { type: 'progress'; stats: PlayerStats }
  | { type: 'finish'; stats: PlayerStats }
  | { type: 'leave' };

export type RoomErrorCode = 'bad-code' | 'full' | 'in-progress' | 'not-host' | 'not-ready' | 'bad-request' | 'content';

export type ServerMessage =
  // openRoster is absent from relays that only accept the first four dancers.
  | { type: 'joined'; you: string; room: RoomState; openRoster?: boolean }
  | { type: 'room'; room: RoomState }
  | { type: 'error'; code: RoomErrorCode; message: string }
  | { type: 'load'; match: MatchInfo }
  | { type: 'go'; delayMs: number }
  | { type: 'progress'; id: string; stats: PlayerStats }
  | { type: 'gone'; id: string }
  | { type: 'results'; rows: ResultRow[] };
