export type YtTarget = { kind: 'playlist' | 'video'; id: string };

export const DEFAULT_PLAYLIST_URL = 'https://music.youtube.com/playlist?list=PLHr-R-505ZIs';
export const DEFAULT_PLAYLIST_ID = 'PLHr-R-505ZIs';

const VIDEO_RE = /^[a-zA-Z0-9_-]{11}$/;
const PLAYLIST_RE = /^[a-zA-Z0-9_-]{10,80}$/;

function asVideo(id: string | null | undefined): YtTarget | null {
  if (id && VIDEO_RE.test(id)) return { kind: 'video', id };
  return null;
}

function asPlaylist(id: string | null | undefined): YtTarget | null {
  if (id && PLAYLIST_RE.test(id)) return { kind: 'playlist', id };
  return null;
}

/**
 * Accept a YouTube / YouTube Music playlist URL, a watch / share / shorts URL,
 * or a raw video or playlist id. Playlist pages win over a stray video id.
 * A watch URL that also carries a list id is treated as that single video.
 */
export function parseYouTubeInput(raw: string): YtTarget | null {
  const input = raw.trim();
  if (!input) return null;

  if (VIDEO_RE.test(input)) return { kind: 'video', id: input };
  if (/^(PL|OL|RD|UU|FL|LL|WL)[a-zA-Z0-9_-]{8,}$/.test(input)) return asPlaylist(input);

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '');
  const allowed =
    host === 'youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be' ||
    host === 'youtube-nocookie.com';
  if (!allowed) return null;

  const list = url.searchParams.get('list');
  const watchId = url.searchParams.get('v');
  const parts = url.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') return asVideo(parts[0]);

  const marker = parts.findIndex((part) => part === 'embed' || part === 'shorts' || part === 'live' || part === 'v');
  if (marker >= 0) return asVideo(parts[marker + 1]);

  if (parts.includes('playlist')) return asPlaylist(list);
  const video = asVideo(watchId);
  if (video) return video;
  return asPlaylist(list);
}
