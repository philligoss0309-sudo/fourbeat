import type { TrackId } from '../rules/types';

/**
 * Music for the screens around a song: Tour, versus and Your songs. It is the song that belongs to
 * the screen, heard through the wall. How far the door is open says how things are going: nearly
 * shut before a stop, wide open after a win.
 */
export type RoomPlace = 'home' | 'story' | 'stop' | 'picked' | 'won' | 'lost' | 'lobby' | 'workshop';

export interface Room {
  track: TrackId;
  place: RoomPlace;
}

export interface RoomSound {
  /** Low-pass edge in Hz. */
  tone: number;
  /** Share of the music volume. */
  level: number;
}

/** The menu's own sound, and what a room opens back up to. */
export const OPEN_TONE = 18000;

export const ROOM_SOUND: Record<RoomPlace, RoomSound> = {
  home: { tone: 2200, level: 0.7 },
  story: { tone: 420, level: 0.45 },
  stop: { tone: 640, level: 0.75 },
  picked: { tone: 5200, level: 0.6 },
  won: { tone: OPEN_TONE, level: 0.7 },
  lost: { tone: 340, level: 0.55 },
  lobby: { tone: 1300, level: 0.6 },
  workshop: { tone: 2200, level: 0.45 },
};
