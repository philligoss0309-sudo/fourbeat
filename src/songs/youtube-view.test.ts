import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { agreeToYoutube, isSoundCloudLink, openingSource, shareInView, youtubeAgreed } from './youtube-view';

const read = (path: string) => readFileSync(path).toString('utf8');
const box = { left: 0, top: 0, width: 400, height: 200 };

describe('YouTube player on the page', () => {
  it('measures how much of the player can be seen', () => {
    expect(shareInView(box, () => true)).toBe(1);
    expect(shareInView(box, () => false)).toBe(0);
    expect(shareInView(box, (_x, y) => y < 100)).toBe(0.5);
    expect(shareInView({ ...box, height: 0 }, () => true)).toBe(0);
  });

  it('asks for agreement once, and not when storage is blocked and forgets', () => {
    const map = new Map<string, string>();
    const store = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
    expect(youtubeAgreed(store)).toBe(false);
    agreeToYoutube(store);
    expect(youtubeAgreed(store)).toBe(true);
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(() => agreeToYoutube(blocked)).not.toThrow();
    expect(youtubeAgreed(blocked)).toBe(false);
  });

  it('knows a SoundCloud link', () => {
    for (const url of ['https://soundcloud.com/a/b', 'on.soundcloud.com/abc', 'https://m.soundcloud.com/a/sets/b']) expect(isSoundCloudLink(url)).toBe(true);
    for (const url of ['https://youtu.be/dQw4w9WgXcQ', 'https://example.com/?u=https://soundcloud.com/a', 'notsoundcloud.com/a']) expect(isSoundCloudLink(url)).toBe(false);
  });

  it('keeps the player at least 200 pixels tall, with nothing laid over it', () => {
    const css = read('src/style.css');
    expect(css).toMatch(/\.yt-frame \{[^}]*min-height: 200px;/);
    expect(css).not.toContain('yt-shield');
    expect(read('index.html')).toMatch(/id="yt-frame" class="yt-frame">\s*<div id="yt-player"><\/div>\s*<\/div>/);
  });

  it('links the terms and both privacy pages', () => {
    const html = read('index.html');
    for (const url of ['https://www.youtube.com/t/terms', 'https://policies.google.com/privacy', './privacy.html']) expect(html).toContain(`href="${url}"`);
    const page = read('public/privacy.html');
    for (const text of ['YouTube API Services', 'https://www.youtube.com/t/terms', 'https://policies.google.com/privacy']) expect(page).toContain(text);
  });
});

describe('what the game opens on', () => {
  const old = 'https://music.youtube.com/playlist?list=PLHr-R-505ZIs';
  const mine = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

  it('opens on the soundtrack with no playlist filled in', () => {
    expect(openingSource({}, [])).toEqual({ mode: 'synth', link: '' });
    expect(read('index.html')).not.toContain('PLHr-R-505ZIs');
  });

  it('drops the old default playlist from a save, unless it is a favorite', () => {
    expect(openingSource({ mode: 'youtube', ytUrl: old }, [mine])).toEqual({ mode: 'synth', link: '' });
    expect(openingSource({ mode: 'youtube', ytUrl: old }, [old])).toEqual({ mode: 'youtube', link: old });
  });

  it("keeps a player's own link and source", () => {
    expect(openingSource({ mode: 'youtube', ytUrl: mine }, [])).toEqual({ mode: 'youtube', link: mine });
    expect(openingSource({ mode: 'synth', ytUrl: mine }, [])).toEqual({ mode: 'synth', link: mine });
  });

  it('opens on the soundtrack when the saved link is no use', () => {
    expect(openingSource({ mode: 'youtube', ytUrl: '' }, []).mode).toBe('synth');
    expect(openingSource({ mode: 'soundcloud', ytUrl: 3 }, [])).toEqual({ mode: 'synth', link: '' });
  });
});
