import { describe, expect, it, vi } from 'vitest';
import { inviteCode, inviteUrl } from './invite';
import type { LivePlayer } from './hud';
import type { MatchSettings, ResultRow, RoomPlayer, RoomState } from './protocol';

vi.stubGlobal('document', { baseURI: 'https://example.test/fourbeat/' });
const { phoneEntryHtml, phoneResultsHtml, phoneRoomHtml, phoneSized, phoneStripHtml } = await import('./phone');

const settings: MatchSettings = { trackId: 'neon-01', difficulty: 'normal' };
const stats = (score: number) => ({ score, accuracy: 90, combo: 3, maxCombo: 9, groove: 60 });
const player = (id: string, ready = false): RoomPlayer => ({ id, name: `FOX-0${id}`, character: 'neon', ready });
const room = (n: number): RoomState => ({ code: 'K7QM', hostId: '1', phase: 'lobby', settings, matchNo: 0, players: Array.from({ length: n }, (_, i) => player(String(i + 1), i === 0)) });
const lobby = (n: number, me: string): string => phoneRoomHtml({ room: room(n), me, notice: '', loading: false });

describe('invite links', () => {
  it('survive the round trip on the live game, the test site and a local build', () => {
    for (const pathname of ['/fourbeat/', '/fourbeat-claude/index.html', '/']) {
      const url = new URL(inviteUrl({ origin: 'https://example.test', pathname }, 'K7QM'));
      expect(inviteCode(url.hash)).toBe('K7QM');
      expect(url.pathname).toBe(pathname.replace('index.html', ''));
    }
  });
  it('accept lower case, and refuse damaged codes and other links', () => {
    expect(inviteCode('#room=k7qm')).toBe('K7QM');
    for (const hash of ['', '#', '#room=', '#room=K7Q', '#room=K7QMX', '#room=K0QM', '#room=<img>', '#ghost=K7QM', '#yt=abc']) expect(inviteCode(hash)).toBe('');
  });
});

describe('phone screens', () => {
  it('replace the desktop canvas on phones only', () => {
    for (const [w, h] of [[390, 844], [844, 390], [932, 430], [375, 667]]) expect(phoneSized(w!, h!)).toBe(true);
    for (const [w, h] of [[1280, 800], [1024, 768], [1920, 1080]]) expect(phoneSized(w!, h!)).toBe(false);
  });
  it('offer every action the desktop lobby has', () => {
    const entry = phoneEntryHtml({ name: 'FOX-01', code: '', settings, busy: false, error: '' });
    for (const act of ['create', 'join', 'picker', 'shuffle', 'close']) expect(entry).toContain(`data-act="${act}"`);
    for (const act of ['invite', 'copy-link', 'picker', 'start', 'dancer', 'leave']) expect(lobby(2, '1')).toContain(`data-act="${act}"`);
    expect(lobby(2, '2')).toContain('data-act="ready"');
    expect(lobby(2, '2')).not.toContain('data-act="picker"');
  });
  it('show an open spot until the room is full', () => {
    expect(lobby(3, '1')).toContain('Open spot');
    expect(lobby(4, '1')).not.toContain('Open spot');
  });
  it('name the winner for each side, and let only the host rematch', () => {
    const row = (id: string, score: number): ResultRow => ({ id, name: `FOX-0${id}`, character: 'neon', host: id === '1', stats: stats(score), dnf: null });
    const html = (me: string): string => phoneResultsHtml({ rows: [row('1', 100), row('2', 250)], me, host: me === '1', code: 'K7QM', settings, matchNo: 1, notice: '' });
    expect(html('2')).toContain('You win!');
    expect(html('1')).toContain('FOX-02 wins');
    expect(html('1')).toContain('By 150 points');
    expect(html('2')).toContain('Host can rematch');
  });
  it('show every rival but not the player in the strip', () => {
    const live = (id: string, score: number): LivePlayer => ({ player: player(id), stats: stats(score), gone: false });
    const html = phoneStripHtml([live('1', 500), live('2', 700), live('3', 100)], '1');
    expect(html.match(/data-opp/g)).toHaveLength(2);
    expect(html).not.toContain('data-opp="FOX-01"');
    expect(html).toContain('Ahead 200');
    expect(html).toContain('You +400');
  });
});
