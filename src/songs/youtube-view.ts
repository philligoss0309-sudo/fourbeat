/**
 * What YouTube asks of a page that shows its player: the viewer has agreed to YouTube's terms first,
 * nothing lies over the player, and nothing plays while the player can't be seen.
 */
import { parseYouTubeInput } from './parseUrl';

/** Says that this device's player agreed to YouTube's terms. Nothing is loaded from YouTube before that. */
export const YT_AGREED_KEY = 'fourbeat-yt-agreed-v1';

export function youtubeAgreed(store: Pick<Storage, 'getItem'> = localStorage): boolean {
  try {
    return store.getItem(YT_AGREED_KEY) === '1';
  } catch {
    return false;
  }
}

export function agreeToYoutube(store: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    store.setItem(YT_AGREED_KEY, '1');
  } catch {
    /* private mode: asked again next time */
  }
}

/** The playlist the game used to fill in by itself, until 2027-01-01. */
const OLD_DEFAULT_LIST = 'PLHr-R-505ZIs';

/**
 * What the game opens on: a soundtrack song, unless the player left off on a YouTube link of their own.
 * Saves hold the old default playlist whether or not anyone picked it, so it only counts when it is among the favorites.
 */
export function openingSource(prefs: { mode?: unknown; ytUrl?: unknown }, favorites: readonly string[]): { mode: 'synth' | 'youtube'; link: string } {
  const listId = (raw: string) => parseYouTubeInput(raw)?.id;
  let link = typeof prefs.ytUrl === 'string' ? prefs.ytUrl.trim() : '';
  if (listId(link) === OLD_DEFAULT_LIST && !favorites.some((url) => listId(url) === OLD_DEFAULT_LIST)) link = '';
  return { mode: prefs.mode === 'youtube' && parseYouTubeInput(link) ? 'youtube' : 'synth', link };
}

type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

/** The share of the player a viewer can see, from 0 to 1. `shows` says whether the player is what's on top at a point. */
export function shareInView(box: Box, shows: (x: number, y: number) => boolean): number {
  if (box.width < 1 || box.height < 1) return 0;
  const COLS = 5;
  const ROWS = 4;
  let seen = 0;
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS; r++) {
      if (shows(box.left + (box.width * (c + 0.5)) / COLS, box.top + (box.height * (r + 0.5)) / ROWS)) seen++;
    }
  }
  return seen / (COLS * ROWS);
}

/** SoundCloud songs were taken out, so an old link deserves a clearer answer than "not a YouTube link". */
export const isSoundCloudLink = (raw: string): boolean => /^\s*(https?:\/\/)?([\w-]+\.)*soundcloud\.com(\/|\s*$)/i.test(raw);
