/** Invite links: the game's own address with the room code after the #, so no server has to know about them. */
import { cleanCodeInput, CODE_LENGTH } from './codes';

const KEY = 'room=';

export function inviteUrl(location: { origin: string; pathname: string }, code: string): string {
  return `${location.origin}${location.pathname.replace(/index\.html$/, '')}#${KEY}${code}`;
}

/** The room code in an address, or '' if it holds none or a damaged one. */
export function inviteCode(hash: string): string {
  const part = hash.replace(/^#/, '').split('&').find((p) => p.startsWith(KEY));
  if (!part) return '';
  const raw = part.slice(KEY.length).toUpperCase();
  const code = cleanCodeInput(raw);
  return raw.length === CODE_LENGTH && code === raw ? code : '';
}

export const inviteText = (song: string): string => `Play me at Fourbeat! ${song}, right now.`;
