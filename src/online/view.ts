import { dieHtml } from '../menu/dice';
/** Lobby and results screens, laid out on the 1280x800 canvas of the approved desktop mockups. */
import { CHARACTER_LIST, LOSS_VERSION, characterMeta, isCharacterId, jacketSrc, portraitSrc, victoryFrameSrcs } from '../dancers/characters';
import { TRACK_LIST, trackMeta } from '../songs/tracks';
import type { CharacterId } from '../dancers/characters';
import { BAREFOOT, BATTLE_FORMS } from '../battle/rules';
import { DIFFICULTIES, type TrackId } from '../rules/types';
import { BASELINE_CONTENT, BATTLE_PLAYERS, MAX_PLAYERS } from './room';
import { faceOffHtml } from '../menu/face-off';
import type { ContentList, MatchInfo, MatchSettings, RelayFeature, ResultRow, RoomPlayer, RoomState } from './protocol';
import { compareStats, decidedBy, settleTop, tenth, type Decider, type Settled } from './ranking';

export const COLORS: Record<CharacterId, string> = { neon: '#2EE9FF', ginger: '#FFB347', cherry: '#FF6B9D', sage: '#38F2A8', cadence: '#FF2D7E', drifa: '#A8E6FF' };
export const charName = (id: CharacterId): string => characterMeta(id).name.toUpperCase();
export const asset = (src: string): string => new URL(src, document.baseURI).href;
export const lossSrc = (id: CharacterId, frame: number): string => asset(`./dancers/loss/${id}-loss-${frame}.png?v=${LOSS_VERSION[id]}`);
export const DIFFICULTY_LABEL = { chill: 'Chill', normal: 'Normal', hard: 'Hard', expert: 'Expert' } as const;
/** How many can play with these settings. */
export const seatsFor = (s: MatchSettings): number => (s.mode === 'battle' ? BATTLE_PLAYERS : MAX_PLAYERS);
/** The song a battle is on until more of them have one. */
export const BATTLE_TRACK = BAREFOOT.trackId;
export const num = (n: number): string => n.toLocaleString('en-US');
const pct = (n: number): string => `${(tenth(n) / 10).toFixed(1)}%`;

const at = (x: number, y: number, w: number, h: number, extra = ''): string =>
  `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${extra}`;
const D = 'font-family:var(--display);';
const box = (x: number, y: number, w: number, h: number, extra: string, content: string | number = '', attrs = ''): string =>
  `<div style="${at(x, y, w, h, extra)}" ${attrs}>${content}</div>`;
const button = (x: number, y: number, w: number, h: number, extra: string, content: string, act: string, attrs = ''): string =>
  `<button type="button" class="ov-btn" style="${at(x, y, w, h, extra)}" data-act="${act}" ${attrs}>${content}</button>`;
const img = (src: string, x: number, y: number, w: number, h: number, extra = '', attrs = ''): string =>
  `<img alt="" src="${src}" style="${at(x, y, w, h, extra)}" ${attrs}>`;
const txt = (x: number, y: number, w: number, size: number, color: string, content: string | number, extra = ''): string =>
  box(x, y, w, size * 1.35, `${D}text-align:center;font-size:${size}px;line-height:1.3;color:${color};${extra}`, content);
const panel = (x: number, y: number, w: number, h: number, color = '#ffffff22', extra = ''): string =>
  box(x, y, w, h, `background:#0e0a1ef0;border:1px solid ${color};border-radius:20px;${extra}`, '', extra.includes('background') ? '' : 'data-panel');
const label = (x: number, y: number, w: number, text: string, color = '#8f87ad', size = 12, extra = ''): string =>
  box(x, y, w, size * 1.4, `${D}font-size:${size}px;letter-spacing:.2em;color:${color};${extra}`, text);
const GRADIENT = 'background:linear-gradient(90deg,#ff8fb8,#ffe56b,#7dfce8);color:#120a1e;';

function header(sub: string): string {
  const bars = [['#2ee9ff', 16], ['#b07cff', 28], ['#ff3d8a', 22], ['#ffe56b', 34]]
    .map(([c, h]) => `<i style="display:block;width:5px;height:${h}px;border-radius:3px;background:${c}"></i>`)
    .join('');
  return (
    box(372, 18, 536, 64, 'border:1px solid #2ee9ff88;border-radius:16px;background:#0d0a1ecc;box-shadow:0 0 22px #2ee9ff33') +
    box(390, 30, 34, 40, 'display:flex;gap:4px;align-items:flex-end', bars) +
    box(436, 24, 300, 30, `${D}font-size:24px;font-weight:800;letter-spacing:.14em`, 'FOURBEAT') +
    box(437, 52, 400, 16, `${D}font-size:11px;letter-spacing:.22em;color:#8f87ad`, sub)
  );
}

const trackTitle = (s: MatchSettings): string => trackMeta(s.trackId as TrackId).title;
const bpmText = (s: MatchSettings): string => String(Math.round(trackMeta(s.trackId as TrackId).bpm));

export interface EntryModel {
  name: string;
  code: string;
  settings: MatchSettings;
  busy: boolean;
  error: string;
}

export function entryHtml(m: EntryModel): string {
  let h = header('ONLINE VERSUS · NO ACCOUNTS');
  h += box(0, 92, 1280, 40, `${D}text-align:center;font-size:30px;font-weight:900;letter-spacing:.12em;text-shadow:0 0 18px #b07cff88`, 'ONLINE VERSUS');
  h += box(0, 132, 1280, 22, 'text-align:center;font-size:15px;color:#bdb6d8', 'Play live against 1 to 3 friends, each on their own phone or computer.');
  h += panel(372, 166, 536, 62);
  h += label(392, 176, 200, 'GUEST NAME');
  h += box(392, 194, 300, 26, `${D}font-size:20px;font-weight:700;letter-spacing:.08em`, m.name, 'data-ref="name"');
  h += button(700, 184, 190, 28, `${D}border:1px solid #ffffff33;border-radius:14px;font-size:12px;letter-spacing:.1em;color:#c9c3e0`, 'SHUFFLE NAME', 'shuffle', 'data-frame="small"');
  h += box(372, 232, 536, 18, 'font-size:12px;color:#8f87ad;text-align:center', 'Guest name, made up for this room only. Not an account, nothing saved.');

  h += panel(150, 268, 470, 440, '#2ee9ff66', 'box-shadow:0 0 26px #2ee9ff22');
  h += label(150, 290, 470, 'HOST', '#2ee9ff', 13, 'text-align:center');
  h += box(150, 312, 470, 40, `${D}text-align:center;font-size:30px;font-weight:900;letter-spacing:.08em`, 'CREATE A ROOM');
  h += box(180, 362, 410, 44, 'font-size:15px;color:#c9c3e0;text-align:center;line-height:1.4', 'Get a short room code to share.<br>You pick the track, BPM and difficulty.');
  const meta = trackMeta(m.settings.trackId as TrackId);
  const rows = [
    ['TRACK', trackTitle(m.settings) + (meta.vocal ? ' · VOCAL' : '')],
    ['BPM', bpmText(m.settings)],
    ['DIFFICULTY', DIFFICULTY_LABEL[m.settings.difficulty]],
    ['PLAYERS', m.settings.mode === 'battle' ? '2 · Battle' : `Up to ${MAX_PLAYERS}`],
  ];
  rows.forEach(([k, v], i) => {
    const y = 424 + i * 44;
    h += box(186, y, 398, 36, 'border-bottom:1px solid #ffffff14') + label(186, y + 9, 140, k);
    const style = `${D}text-align:right;font-size:17px;font-weight:700`;
    h += i < 3 ? button(306, y + 5, 278, 26, style, v, 'picker') : box(306, y + 5, 278, 26, style, v);
  });
  h += button(186, 612, 398, 60, `${D}border-radius:16px;${GRADIENT}font-size:21px;font-weight:800;letter-spacing:.14em`, 'CREATE ROOM', 'create', `data-frame="play" ${m.busy ? 'disabled' : ''}`);

  h += panel(660, 268, 470, 440, '#ff6b9d66', 'box-shadow:0 0 26px #ff6b9d22');
  h += label(660, 290, 470, 'GUEST', '#ff6b9d', 13, 'text-align:center');
  h += box(660, 312, 470, 40, `${D}text-align:center;font-size:30px;font-weight:900;letter-spacing:.08em`, 'JOIN WITH A CODE');
  h += box(690, 362, 410, 44, 'font-size:15px;color:#c9c3e0;text-align:center;line-height:1.4', 'Type the 4-character code<br>the host sent you.');
  for (let i = 0; i < 4; i++) h += box(722 + i * 88, 426, 72, 88, D, '', `class="ov-code" data-code="${i}"`);
  h += `<input class="ov-code-input" data-ref="code" aria-label="Room code" autocomplete="off" spellcheck="false" maxlength="12" value="${m.code}" style="${at(722, 426, 336, 88)}">`;
  h += box(660, 528, 470, 20, 'font-size:13px;color:#8f87ad;text-align:center', 'Letters and numbers, no look-alikes (no 0/O, 1/I/L).');
  h += box(660, 566, 470, 22, 'font-size:14px;color:#ffb84d;text-align:center', m.error, 'data-ref="error" role="alert"');
  h += button(696, 612, 398, 60, `${D}border-radius:16px;border:2px solid #ff6b9d;background:#ff6b9d1a;font-size:21px;font-weight:800;letter-spacing:.14em`, 'JOIN ROOM', 'join', `data-frame="tour" data-tint="#ff6b9d" ${m.busy ? 'disabled' : ''}`);
  h += button(540, 726, 200, 32, `${D}border-radius:12px;border:1px solid #ffffff33;font-size:14px`, 'Back to Menu', 'close', 'data-frame="small"');
  return h;
}

export function paintCodeBoxes(root: HTMLElement, code: string, focused: boolean): void {
  root.querySelectorAll<HTMLElement>('[data-code]').forEach((el) => {
    const i = Number(el.dataset.code);
    const active = focused && i === Math.min(code.length, 3);
    el.dataset.active = String(active);
    el.innerHTML = (code[i] ?? '') + (active && !code[i] ? '<span class="ov-caret"></span>' : '');
  });
}

export interface RoomModel {
  room: RoomState;
  me: string;
  notice: string;
  /** Says who keeps the match on plain notes, if anyone does. */
  moves?: string;
  /** Replaces the loading hint when this player's song is slow. */
  loadNote?: string;
  loading: boolean;
}

function slot(x: number, y: number, p: RoomPlayer | undefined, seat: number, m: RoomModel): string {
  const W = 380;
  const H = 222;
  if (!p) {
    return (
      box(x, y, W, H, 'background:#0e0a1ef0;border:1px dashed #ffffff33;border-radius:18px', '', 'data-panel') +
      box(x, y + H / 2 - 30, W, 30, `${D}text-align:center;font-size:20px;letter-spacing:.16em;color:#6f6890`, 'OPEN SLOT') +
      box(x, y + H / 2 + 4, W, 20, 'text-align:center;font-size:13px;color:#6f6890', 'Waiting for a player…')
    );
  }
  const color = COLORS[p.character as CharacterId];
  const host = p.id === m.room.hostId;
  let h = box(x, y, W, H, `background:#0e0a1ef0;border:1px solid ${color}aa;border-radius:18px`, '', `data-panel data-slot="${p.name}"`);
  // Her menu frame, lit once she is ready.
  h += box(x + W - 172, y + 20, 146, H - 40, '', '', `data-frame="cast" data-who="${p.character}" data-bust data-on="${p.ready && !p.away ? 1 : 0}"`);
  h += box(x + 16, y + 14, 120, 22, `${D}font-size:11px;letter-spacing:.14em;border-radius:11px;text-align:center;line-height:22px;${host ? 'background:#ffe56b;color:#120a1e' : 'border:1px solid #ffffff33;color:#c9c3e0'}`, host ? '★ HOST' : `PLAYER ${seat}`);
  if (p.id === m.me) h += box(x + 142, y + 14, 60, 22, `${D}font-size:11px;letter-spacing:.14em;border-radius:11px;text-align:center;line-height:20px;border:1px solid #2ee9ff;color:#2ee9ff`, 'YOU');
  h += box(x + 16, y + 46, W - 180, 32, `${D}font-size:24px;font-weight:800;letter-spacing:.04em`, p.name);
  h += box(x + 16, y + 84, W - 180, 22, `${D}font-size:14px;letter-spacing:.18em;color:${color}`, charName(p.character));
  const [text, c] = p.away ? ['RECONNECTING', '#ffb84d'] : p.ready ? ['READY', '#38F2A8'] : ['NOT READY', '#ffb84d'];
  h += box(x + 16, y + H - 46, 118, 28, `${D}font-size:12px;letter-spacing:.12em;border-radius:14px;text-align:center;line-height:26px;border:1px solid ${c};color:${c}`, text, `data-ready="${p.name}"`);
  return h;
}

export function roomHtml(m: RoomModel): string {
  const { room } = m;
  const self = room.players.find((p) => p.id === m.me);
  if (!self) return '';
  const host = room.hostId === m.me;
  const hostName = room.players.find((p) => p.id === room.hostId)?.name ?? '';
  let h = header('ONLINE VERSUS · ROOM LOBBY');
  h += panel(40, 104, 380, 150, '#ffe56b88', 'box-shadow:0 0 26px #ffe56b22');
  h += label(40, 118, 380, 'ROOM CODE · SHARE WITH FRIENDS', '#ffe56b', 12, 'text-align:center');
  h += box(40, 138, 380, 76, `${D}text-align:center;font-size:64px;font-weight:900;letter-spacing:.28em;text-indent:.28em;line-height:1.15;text-shadow:0 0 20px #ffe56b66`, room.code, 'data-ref="room-code"');
  h += button(66, 216, 160, 28, `${D}border:1px solid #ffe56b88;border-radius:14px;font-size:12px;letter-spacing:.12em;color:#ffe56b`, 'COPY INVITE LINK', 'copy-link') +
    button(238, 216, 156, 28, `${D}border:1px solid #ffffff33;border-radius:14px;font-size:12px;letter-spacing:.12em;color:#c9c3e0`, 'COPY CODE', 'copy');
  h += label(40, 270, 380, `PLAYERS · ${room.players.length} OF ${seatsFor(room.settings)}`, '#bdb6d8', 13);
  const spots = [[40, 296], [440, 296], [40, 532], [440, 532]];
  spots.slice(0, seatsFor(room.settings)).forEach(([x, y], i) => (h += slot(x, y, room.players[i], i + 1, m)));

  const sx = 850;
  const s = room.settings;
  const meta = trackMeta(s.trackId as TrackId);
  h += panel(sx, 104, 390, 650, '#b07cff66');
  h += label(sx, 122, 390, s.mode === 'battle' ? 'BATTLE · TAKE TURNS, THROW, BLOCK' : 'MATCH SETTINGS', '#b07cff', 13, 'text-align:center');
  h += box(sx + 85, 146, 220, 26, `${D}border-radius:13px;background:#ffe56b;color:#120a1e;text-align:center;line-height:26px;font-size:12px;font-weight:800;letter-spacing:.14em`, '🔒 LOCKED FOR EVERYONE');
  h += img(asset(jacketSrc(meta.jacket as CharacterId)), sx + 135, 186, 120, 120, 'border-radius:14px;border:1px solid #ffffff33');
  h += label(sx, 316, 390, 'TRACK', '#8f87ad', 11, 'text-align:center');
  h += box(sx, 332, 390, 30, `${D}text-align:center;font-size:22px;font-weight:800`, meta.title, 'data-ref="track"');
  h += box(sx, 362, 390, 18, 'text-align:center;font-size:13px;color:#bdb6d8', meta.subtitle);
  [['BPM', bpmText(s)], ['DIFFICULTY', DIFFICULTY_LABEL[s.difficulty]]].forEach(([k, v], i) => {
    const x = sx + 24 + i * 176;
    h += box(x, 392, 166, 70, 'background:#ffffff0a;border:1px solid #ffffff1a;border-radius:14px') + label(x, 400, 166, k, '#8f87ad', 11, 'text-align:center') + box(x, 416, 166, 40, `${D}text-align:center;font-size:28px;font-weight:900`, v);
  });
  const action = `${D}border-radius:16px;font-size:22px;font-weight:800;letter-spacing:.14em;`;
  const note = (y: number, color: string, text: string, ref = ''): string => box(sx + 24, y, 342, 18, `font-size:12px;color:${color};text-align:center`, text, ref);
  if (host) {
    h += button(sx + 24, 474, 342, 34, `${D}border:1px solid #b07cff88;border-radius:12px;font-size:13px;letter-spacing:.12em;color:#d9c8ff`, 'CHANGE MODE · TRACK · DIFFICULTY', 'picker');
    h += note(516, '#8f87ad', 'Only you, the host, can change these.');
    h += button(sx + 24, 556, 342, 66, action + GRADIENT, 'START MATCH', 'start', `data-frame="play" ${m.loading ? 'disabled' : ''}`);
    const waiting = room.players.find((p) => !p.ready);
    const hint = m.loading ? m.loadNote || 'Loading the track…' : m.notice || (room.players.length < 2 ? 'Waiting for a second player.' : waiting ? `${waiting.name} is not ready yet.` : `Everyone is ready.${m.moves ?? ''}`);
    h += note(630, '#ffb84d', hint, 'data-ref="hint"');
  } else {
    h += box(sx + 24, 474, 342, 34, `${D}border:1px solid #ffffff22;border-radius:12px;text-align:center;line-height:32px;font-size:13px;letter-spacing:.12em;color:#8f87ad`, `SET BY HOST · ${hostName}`);
    h += note(516, '#8f87ad', 'You can still pick your own dancer.');
    h += button(sx + 24, 556, 342, 66, `${action}border:2px solid #38F2A8;background:${self.ready ? '#38f2a833' : 'transparent'}`, self.ready ? '✓ READY' : 'READY', 'ready', `data-frame="tour" data-tint="#38f2a8" aria-pressed="${self.ready}" ${m.loading ? 'disabled' : ''}`);
    const hint = m.loading ? m.loadNote || 'Loading the track…' : m.notice || (self.ready ? 'You are ready. Waiting for the host to start.' : 'Press Ready when you are set.') + (m.moves ?? '');
    h += note(630, '#8f87ad', hint, 'data-ref="hint"');
  }
  h += button(sx + 24, 672, 160, 44, 'background:#ffffff0a;border:1px solid #ffffff1a;border-radius:12px', `<span style="display:block;${D}font-size:10px;letter-spacing:.2em;color:#8f87ad">YOUR DANCER</span><span style="display:block;${D}font-size:15px;font-weight:700;color:${COLORS[self.character]}">${charName(self.character)} ▾</span>`, 'dancer', `data-frame="small" ${m.loading ? 'disabled' : ''}`);
  h += button(sx + 206, 672, 160, 44, `${D}border:1px solid #ffffff33;border-radius:12px;font-size:14px;letter-spacing:.1em`, 'LEAVE ROOM', 'leave', 'data-frame="small"');
  return h;
}

/** The lobby can start: two or more players, nobody reconnecting and every guest READY ("Everyone is ready."). */
export const roomStartable = (room: RoomState): boolean =>
  room.phase === 'lobby' && room.players.length >= 2 && room.players.every((p) => !p.away && (p.ready || p.id === room.hostId));

/** A match has Swipes, Slams and Glides only when everyone does, so that scores compare. Starts with a space. */
export function movesNote(room: RoomState, me: string): string {
  if (room.settings.mode === 'battle' || room.players.length < 2) return '';
  const plain = room.players.find((p) => p.id === me && !p.moves) ?? room.players.find((p) => !p.moves);
  if (!plain) return '';
  return plain.id === me ? ' Plain notes only: your Swipe Notes are off in Options.' : ` Plain notes only: ${plain.name} has Swipe Notes off or needs to reload.`;
}

/** What this game can show online: everything it ships, so new roster entries need no edit here. */
export const ownContent = (): ContentList => ({ characters: [...CHARACTER_LIST], tracks: [...TRACK_LIST], levels: [...DIFFICULTIES], modes: ['battle'] });
export const isOnlineTrack = (id: string): boolean => (TRACK_LIST as string[]).includes(id);
export const canShow = (characters: string[], trackId: string, mode?: MatchSettings['mode']): boolean =>
  characters.every(isCharacterId) && isOnlineTrack(trackId) && (mode !== 'battle' || trackId in BATTLE_FORMS);
/** What these settings need from the relay that not every relay has. */
export const needs = (s: MatchSettings): RelayFeature | null => (s.mode === 'battle' ? 'battle' : s.difficulty === 'expert' ? 'expert' : null);
/** True if a relay without open roster support would accept this. */
export const onOldRelay = (kind: 'characters' | 'tracks', id: string): boolean => BASELINE_CONTENT[kind].includes(id);

/** Before the count: this player on the left, as in the lobby lights, then the others. */
export function faceHtml(match: MatchInfo, me: string): string {
  const mine = (p: RoomPlayer): number => (p.id === me ? 0 : 1);
  const players = [...match.players].sort((a, b) => mine(a) - mine(b));
  const sides = players.map((p) => ({ character: p.character, color: COLORS[p.character], tag: p.name + (p.id === me ? '<i>YOU</i>' : '') }));
  return (
    faceOffHtml(sides, `data-face="${match.matchNo}"`) +
    '<p class="ov-face-note" data-ref="face-note" role="status"></p><button type="button" class="ov-btn ov-face-leave" data-act="leave">Leave room</button>'
  );
}

const NEEDS_UPDATE = '<small>NEEDS SERVER UPDATE</small>';

/** The dancers in the menu's own frames, as in local versus. */
export function dancerMenuHtml(oldRelay = false, picked: CharacterId | null = null): string {
  const cast = CHARACTER_LIST.map((id) => {
    const off = oldRelay && !onOldRelay('characters', id);
    return `<button type="button" class="ov-btn" data-act="pick-dancer:${id}" data-frame="cast" data-who="${id}" data-bust aria-pressed="${id === picked}"${off ? ' data-off' : ''}><span>${charName(id)}${off ? NEEDS_UPDATE : ''}</span></button>`;
  }).join('');
  return `<section class="ov-page ov-dancers" data-ref="dancers"><h2>PICK YOUR DANCER</h2><div class="ov-cast">${cast}</div><button type="button" class="ov-btn ov-done" data-frame="small" data-act="dancer">Back</button></section>`;
}

/** `can` is what the relay of this room can do, or null before there is one. */
export type Can = readonly RelayFeature[] | null;
const lacks = (can: Can, feature: RelayFeature): boolean => Boolean(can && !can.includes(feature));
const BATTLE_ABOUT = 'Two players on one song. Trade turns, throw attacks when the drums stop, then both play the drop.';
/** The songs these settings can be played on. */
export const songsFor = (s: MatchSettings): TrackId[] => (s.mode === 'battle' ? TRACK_LIST.filter((id) => id in BATTLE_FORMS) : [...TRACK_LIST]);
/** The two kinds of match, and the levels, for both pickers. */
export const modeButtons = (s: MatchSettings, can: Can, cls = '', small = ''): string =>
  ([['duel', 'Duel', 'Same song, best score'], ['battle', 'Battle', 'Turns and attacks']] as const)
    .map(([id, name, about]) => {
      const off = id === 'battle' && lacks(can, 'battle');
      return `<button type="button" class="${cls}" data-act="mode:${id}" ${small} aria-pressed="${id === (s.mode ?? 'duel')}"${off ? ' data-off' : ''}><strong>${name}</strong><small>${off ? 'Needs server update' : about}</small></button>`;
    }).join('');
export const levelButtons = (s: MatchSettings, can: Can, cls = '', extra = ''): string =>
  DIFFICULTIES.map((d) => `<button type="button" class="${cls}" data-act="diff:${d}" ${extra} aria-pressed="${d === s.difficulty}"${d === 'expert' && lacks(can, 'expert') ? ' data-off' : ''}>${DIFFICULTY_LABEL[d]}</button>`).join('');

export function pickerHtml(s: MatchSettings, oldRelay = false, can: Can = null): string {
  const songs = songsFor(s).map((id) => {
    const t = trackMeta(id);
    const off = oldRelay && !onOldRelay('tracks', id);
    return `<button type="button" class="ov-btn" data-act="track:${id}" data-frame="small" data-who="${t.jacket}" aria-pressed="${id === s.trackId}"${off ? ' data-off' : ''}><strong>${t.title}</strong><small>${Math.round(t.bpm)} BPM${t.vocal ? ' · VOCAL' : ''}${off ? ' · NEEDS SERVER UPDATE' : ''}</small></button>`;
  }).join('');
  const levels = levelButtons(s, can, 'ov-btn', 'data-frame="small" data-tint="#ffe56b"');
  const modes = modeButtons(s, can, 'ov-btn', 'data-frame="small" data-tint="#ff6b9d"');
  return `<section class="ov-page ov-picker"><h2>MODE · TRACK · DIFFICULTY</h2><div class="ov-modes">${modes}</div><div class="ov-songs" data-ref="songs">${songs}</div><div class="ov-levels">${levels}</div><p>${s.mode === 'battle' ? BATTLE_ABOUT : 'BPM comes with the track.'}</p><button type="button" class="ov-btn ov-done" data-frame="play" data-act="picker-done">Done</button></section>`;
}

export interface ResultsModel {
  rows: ResultRow[];
  me: string;
  host: boolean;
  code: string;
  settings: MatchSettings;
  /** Same on every client; part of the dice seed. */
  matchNo: number;
  notice: string;
}

const RULE = 'TIE RULE: SCORE → ACCURACY → MAX COMBO';
const DNF_LABEL = { disconnected: 'DISCONNECTED', timeout: 'DID NOT FINISH' } as const;

function actions(m: ResultsModel, y: number, x: number, w: number, backX: number, backY: number, backW: number, backH: number): string {
  const back = backH > 30 ? 'font-size:17px;letter-spacing:.1em' : 'font-size:14px';
  return (
    button(x, y, w, 52, `${D}border-radius:16px;${GRADIENT}font-size:19px;letter-spacing:.14em`, m.host ? 'REMATCH' : 'REMATCH · HOST ONLY', 'rematch', m.host ? 'data-frame="play"' : 'data-frame="small" aria-disabled="true"') +
    button(backX, backY, backW, backH, `${D}border-radius:12px;border:1px solid #ffffff33;${back}`, 'Back to Room', 'back', 'data-frame="small"')
  );
}

function top(m: ResultsModel, pill: string, width: number): string {
  let h = txt(0, 10, 1280, 13, '#a9a2c4', `ONLINE VERSUS · ROOM ${m.code} · TRACK COMPLETE · ${trackTitle(m.settings).toUpperCase()}`, 'letter-spacing:.2em');
  // A notice takes the winner pill's place: lower down it would sit under the result cards.
  if (m.notice) h += box(240, 32, 800, 28, `${D}border:1px solid #ffb84d;border-radius:14px;color:#ffb84d;text-align:center;font-size:13px;letter-spacing:.1em;line-height:26px;white-space:nowrap`, m.notice, 'data-ref="notice"');
  else if (pill) h += box(640 - width / 2, 32, width, 28, `${D}border:1px solid #ffe56b;border-radius:14px;color:#ffe56b;text-align:center;font-size:13px;letter-spacing:.12em;line-height:26px;white-space:nowrap`, pill, 'data-ref="pill"');
  return h;
}

/** Winner animates the victory loop; the player in last place animates the loss frames. */
const winnerImg = (r: ResultRow, x: number): string => img(asset(victoryFrameSrcs(r.character)[0]), x, 150, 400, 400, '', `data-victory="${r.character}"`);
const loserImg = (r: ResultRow, x: number, y: number): string => img(lossSrc(r.character, 4), x, y, 400, 400, '', `data-loss="${r.character}"`);
const stillImg = (r: ResultRow, x: number): string => img(asset(portraitSrc(r.character)), x, 190, 320, 320, 'object-fit:contain');

function duelHtml(m: ResultsModel, settled: Settled<ResultRow>): string {
  const [a, b] = settled.rows as [ResultRow, ResultRow];
  const { dice, forfeit } = settled;
  const how: Decider | 'dice' | 'forfeit' = forfeit || (!a.dnf && b.dnf) ? 'forfeit' : (decidedBy(a.stats, b.stats) ?? 'dice');
  const pill = how === 'score' ? 'WINNER DECIDED BY SCORE' : how === 'accuracy' ? 'SCORES TIED · WINNER BY ACCURACY' : how === 'maxCombo' ? 'SCORE AND ACCURACY TIED · WINNER BY MAX COMBO' : how === 'dice' ? 'FULL TIE · DICE ROLL DECIDES' : 'OTHER PLAYER DID NOT FINISH';
  let h = top(m, pill, how === 'maxCombo' ? 540 : 400);
  // With a dice roll, titles appear once the dice have landed.
  const late = how === 'dice' ? ' class="die-reveal"' : '';
  [a, b].forEach((r, i) => {
    const x = i === 0 ? 100 : 680;
    const win = i === 0;
    const color = COLORS[r.character];
    const ink = win ? '#fff' : '#c9c3e0';
    const other = i === 0 ? b : a;
    h += box(x, 70, 500, 610, `background:#0e0a1ef2;border:1px solid ${win ? color : '#6f6890'};border-radius:24px;${win ? `box-shadow:0 0 34px ${color}66` : ''}`, '', `data-card="${r.name}"`);
    const title = win ? 'WINNER' : 'NEXT TIME';
    h += `<div${late}>` + txt(x, 80, 500, 34, win ? color : '#c9c3e0', title, `font-weight:900;letter-spacing:.08em;${win ? `text-shadow:0 0 16px ${color}88` : ''}`) + '</div>';
    h += txt(x, 122, 500, 16, '#fff', `${r.name} · <span style="color:${color};letter-spacing:.16em">${charName(r.character)}</span>`, 'letter-spacing:.04em');
    if (r.id === m.me) h += box(x + 20, 84, 62, 24, `${D}border:1px solid ${win ? color : '#c9c3e0'};border-radius:12px;text-align:center;line-height:22px;font-size:12px;letter-spacing:.14em;color:${win ? color : '#c9c3e0'}`, 'YOU');
    if (win) h += winnerImg(r, x + 50);
    else if (!r.dnf) h += loserImg(r, x + 50, 150);
    else h += stillImg(r, x + 90);
    if (r.dnf) h += box(x + 150, 506, 200, 24, `${D}border:1px solid #ffb84d;color:#ffb84d;border-radius:12px;text-align:center;line-height:22px;font-size:11px;letter-spacing:.14em`, DNF_LABEL[r.dnf]);
    h += box(x + 28, 540, 444, 132, `background:#ffffff0c;border-radius:16px;border:1px solid ${win ? color : '#ffffff22'}`);
    const s = r.stats;
    if (how === 'accuracy') {
      h += txt(x, 546, 500, 17, '#c9c3e0', `1 · SCORE ${num(s.score)} · TIED`, 'letter-spacing:.08em') + box(x + 60, 574, 380, 1, 'background:#ffffff22');
      h += txt(x, 578, 500, 12, '#ffe56b', '2 · ACCURACY · DECIDES', 'letter-spacing:.24em') + txt(x, 593, 500, 42, ink, pct(s.accuracy), 'font-weight:900');
      const cmp = s.maxCombo === other.stats.maxCombo ? 'equal' : s.maxCombo > other.stats.maxCombo ? 'higher' : 'lower';
      h += txt(x, 652, 500, 11, '#8f87ad', `3 · Max combo ${s.maxCombo} · ${cmp}, not reached`);
    } else if (how === 'maxCombo') {
      h += txt(x, 547, 500, 14, '#c9c3e0', `1 · SCORE ${num(s.score)} · TIED`, 'letter-spacing:.08em') + txt(x, 568, 500, 14, '#c9c3e0', `2 · ACCURACY ${pct(s.accuracy)} · TIED`, 'letter-spacing:.08em');
      h += box(x + 60, 592, 380, 1, 'background:#ffffff22') + txt(x, 596, 500, 12, '#ffe56b', '3 · MAX COMBO · DECIDES', 'letter-spacing:.24em') + txt(x, 612, 500, 40, ink, s.maxCombo, 'font-weight:900');
    } else if (how === 'dice') {
      h += txt(x, 547, 500, 14, '#c9c3e0', `SCORE ${num(s.score)} · TIED`, 'letter-spacing:.08em') + txt(x, 568, 500, 14, '#c9c3e0', `ACCURACY ${pct(s.accuracy)} · TIED`, 'letter-spacing:.08em') + txt(x, 589, 500, 14, '#c9c3e0', `MAX COMBO ${s.maxCombo} · TIED`, 'letter-spacing:.08em');
      h += box(x + 60, 614, 380, 1, 'background:#ffffff22') + txt(x, 620, 500, 12, '#ffe56b', 'DICE · DECIDES', 'letter-spacing:.24em') + txt(x, 638, 500, 22, ink, `ROLLED ${dice!.faces[r.id]}`, 'font-weight:900');
    } else {
      h += txt(x, 548, 500, 12, win ? color : '#a9a2c4', 'SCORE', 'letter-spacing:.3em') + txt(x, 568, 500, 42, ink, num(s.score), 'font-weight:900');
      h += txt(x, 638, 500, 12, '#8f87ad', `Accuracy ${pct(s.accuracy)} · Max combo ${s.maxCombo}`) + txt(x, 656, 500, 10, '#6f6890', RULE, 'letter-spacing:.14em');
    }
  });
  if (dice) {
    h += box(560, 312, 160, 108, 'background:#140b2b;border:2px solid #ffe56b;border-radius:14px;box-shadow:0 0 18px #E040FB', '', 'data-ref="dice"');
    h += txt(560, 320, 160, 12, '#ffe56b', dice.rounds > 1 ? 'DICE RE-ROLL!' : 'DICE ROLL!', 'letter-spacing:.14em');
    h += box(560, 348, 160, 56, 'display:flex;justify-content:center;gap:18px;align-items:center', dieHtml(dice.faces[a.id]!, COLORS[a.character]) + dieHtml(dice.faces[b.id]!, COLORS[b.character]));
  } else if (how !== 'dice' && how !== 'forfeit') {
    const value = how === 'score' ? num(a.stats.score - b.stats.score) : how === 'accuracy' ? `+${((tenth(a.stats.accuracy) - tenth(b.stats.accuracy)) / 10).toFixed(1)}%` : `+${a.stats.maxCombo - b.stats.maxCombo}`;
    const unit = how === 'score' ? 'POINTS' : how === 'accuracy' ? 'ACCURACY' : 'MAX COMBO';
    h += box(578, 318, 124, 96, 'background:#140b2b;border:2px solid #ffe56b;border-radius:14px;box-shadow:0 0 18px #E040FB', '', 'data-ref="margin"');
    h += txt(578, 326, 124, 12, '#ffe56b', 'WINS BY', 'letter-spacing:.14em') + txt(578, 346, 124, 24, '#fff', value) + txt(578, 382, 124, how === 'maxCombo' ? 11 : 12, '#ffe56b', unit, 'letter-spacing:.14em');
  }
  return h + actions(m, 696, 440, 400, 540, 756, 200, 30);
}

function rankingHtml(m: ResultsModel, settled: Settled<ResultRow>): string {
  const { rows, dice } = settled;
  let h = top(m, `${rows.length} PLAYERS · RANKED BY SCORE → ACCURACY → MAX COMBO`, 500);
  const same = (a: ResultRow, b?: ResultRow): boolean => Boolean(b) && !a.dnf === !b!.dnf && compareStats(a.stats, b!.stats) === 0;
  // Equal rows share a place number; the winner of a tie for first stands alone.
  const placeOf = (r: ResultRow, i: number): number => (i === 0 ? 1 : 1 + rows.findIndex((o, j) => j > 0 && same(o, r)));
  rows.forEach((r, i) => {
    const y = 76 + i * 128;
    const x = 60;
    const color = COLORS[r.character];
    const fullTie = same(r, rows[i - 1]) || same(r, rows[i + 1]);
    const win = i === 0;
    const last = i === rows.length - 1 && !fullTie;
    const die = dice?.faces[r.id];
    const neighbours = [rows[i - 1], rows[i + 1]].filter((o): o is ResultRow => Boolean(o) && !o!.dnf === !r.dnf && o!.stats.score === r.stats.score);
    const scoreTied = neighbours.length > 0;
    const accTied = neighbours.some((o) => tenth(o.stats.accuracy) === tenth(r.stats.accuracy));
    const tie = die ? `FULL TIE · ROLLED ${die}` : fullTie ? 'TIED · SHARED PLACE' : !scoreTied ? '' : accTied ? 'TIED SCORE + ACC. · BY MAX COMBO' : 'TIED SCORE · BY ACCURACY';
    h += box(x, y, 640, 118, `background:${r.id === m.me ? '#141033f2' : '#0e0a1ef2'};border:${win ? '2px solid #ffe56b' : `1px solid ${r.id === m.me ? '#2ee9ff88' : '#ffffff22'}`};border-radius:18px;${win ? 'box-shadow:0 0 22px #ffe56b44' : ''}`, '', `data-row="${r.name}"`);
    h += box(x + 14, y + 30, 64, 58, `${D}text-align:center;font-size:${win ? 40 : 36}px;font-weight:900;line-height:58px;color:${win ? '#ffe56b' : '#c9c3e0'}`, placeOf(r, i), `data-rank="${r.name}"`);
    h += box(x + 86, y + 14, 90, 90, 'border-radius:14px;overflow:hidden;background:#ffffff08') + img(asset(portraitSrc(r.character)), x + 80, y + 18, 102, 102, 'object-fit:contain');
    h += box(x + 190, y + 22, 220, 30, `${D}font-size:24px;font-weight:800`, r.name + (r.id === m.me ? ' <span class="ov-you">YOU</span>' : ''));
    h += box(x + 190, y + 56, 220, 18, `${D}font-size:12px;letter-spacing:.18em;color:${color}`, charName(r.character) + (r.host ? ' · HOST' : ''));
    const badge = `${D}border-radius:12px;text-align:center;font-size:12px;letter-spacing:.14em;`;
    if (r.dnf) h += box(x + 190, y + 80, 100, 24, `${badge}border:1px solid #ffb84d;color:#ffb84d;line-height:22px;font-size:9px`, DNF_LABEL[r.dnf]);
    else if (win) h += box(x + 190, y + 80, 120, 24, `${badge}background:#ffe56b;color:#120a1e;line-height:24px;font-weight:800`, '★ WINNER');
    else if (last) h += box(x + 190, y + 80, 120, 24, `${badge}border:1px solid #6f6890;color:#c9c3e0;line-height:22px`, 'LAST PLACE');
    if (tie) h += box(x + 296, y + 80, 214, 24, `${D}border:1px solid #ffe56b88;color:#ffe56b;border-radius:12px;text-align:center;line-height:22px;font-size:10px;letter-spacing:.08em;white-space:nowrap`, tie, `data-tie="${r.name}"`);
    const cx = x + 400;
    const accHot = scoreTied && !accTied ? '#ffe56b' : '';
    h += box(cx, y + 22, 120, 14, `${D}font-size:10px;letter-spacing:.2em;color:#8f87ad;text-align:right`, 'SCORE' + (scoreTied ? ' · TIED' : ''));
    h += box(cx, y + 38, 120, 36, `${D}font-size:28px;font-weight:900;text-align:right;color:${win ? '#fff' : '#e6e1f5'}`, num(r.stats.score));
    h += box(cx + 130, y + 22, 90, 14, `${D}font-size:10px;letter-spacing:.16em;text-align:right;color:${accHot || '#8f87ad'}`, 'ACCURACY');
    h += box(cx + 130, y + 40, 90, 32, `${D}font-size:24px;font-weight:800;text-align:right;color:${accHot || '#e6e1f5'}`, pct(r.stats.accuracy));
    h += box(cx + 130, y + 78, 90, 16, scoreTied && accTied && !fullTie ? `${D}font-size:11px;font-weight:800;color:#ffe56b;text-align:right` : 'font-size:11px;color:#6f6890;text-align:right', `Max combo ${r.stats.maxCombo}`);
  });
  const lastRow = rows[rows.length - 1]!;
  if (dice && same(lastRow, rows[rows.length - 2])) {
    h += box(730, 76, 490, 502, 'background:#0e0a1ef2;border:1px solid #ffe56b;border-radius:24px', '', 'data-ref="dice"');
    h += txt(730, 100, 490, 26, '#ffe56b', dice.rounds > 1 ? 'DICE RE-ROLL!' : 'DICE ROLL!', 'font-weight:900;letter-spacing:.08em');
    rows.filter((r) => dice.faces[r.id]).forEach((r, i) => {
      h += box(770, 160 + i * 96, 120, 60, 'text-align:center', dieHtml(dice.faces[r.id]!, COLORS[r.character])) + box(900, 174 + i * 96, 280, 30, `${D}font-size:20px;font-weight:800`, r.name + (i === 0 ? ' <span class="die-reveal">★ WINNER</span>' : ''));
    });
  } else if (!lastRow.dnf && !same(lastRow, rows[rows.length - 2])) {
    const color = COLORS[lastRow.character];
    h += box(730, 76, 490, 502, 'background:#0e0a1ef2;border:1px solid #6f6890;border-radius:24px', '', 'data-ref="last-panel"');
    h += txt(730, 90, 490, 26, '#c9c3e0', 'LAST PLACE', 'font-weight:900;letter-spacing:.08em');
    h += txt(730, 126, 490, 15, '#fff', `${lastRow.name} · <span style="color:${color};letter-spacing:.16em">${charName(lastRow.character)}</span>`);
    h += loserImg(lastRow, 775, 146);
  }
  h += actions(m, 672, 320, 300, 660, 672, 300, 52);
  h += txt(320, 736, 640, 12, '#d9d2ee', 'Tie rule: higher score, then higher accuracy, then higher max combo, then a dice roll.');
  return h;
}

type MatchKey = Pick<ResultsModel, 'rows' | 'code' | 'matchNo' | 'settings'>;

/** Ranked rows as the results screen shows them; the seed is shared by every client. */
export function settleMatch(m: MatchKey): Settled<ResultRow> {
  return settleTop(m.rows, `${m.code}|${m.matchNo}|${m.settings.trackId}|${m.settings.difficulty}`);
}

export function resultsHtml(m: ResultsModel): string {
  const settled = settleMatch(m);
  const { rows } = settled;
  if (rows.length === 2) return duelHtml(m, settled);
  if (rows.length === 1) {
    return top(m, '', 400) + txt(0, 360, 1280, 24, '#c9c3e0', 'Everyone else left the match.') + actions(m, 696, 440, 400, 540, 756, 200, 30);
  }
  return rankingHtml(m, settled);
}
