/**
 * Online versus on a phone. Same models and the same `data-act` buttons as view.ts, laid out by
 * phone.css for one column (upright) or two (sideways), where the desktop canvas would be too small to read.
 */
import './phone.css';
import { dieHtml } from '../menu/dice';
import { CHARACTER_LIST, jacketSrc, portraitSrc, victoryFrameSrcs, type CharacterId } from '../dancers/characters';
import { TRACK_LIST, trackMeta } from '../songs/tracks';
import type { TrackId } from '../rules/types';
import type { LivePlayer } from './hud';
import { dialogueBustSrc } from '../dancers/story-dialogue';
import type { MatchInfo, MatchSettings, ResultRow, RoomPlayer } from './protocol';
import { compareStats, decidedBy, tenth } from './ranking';
import { MAX_PLAYERS } from './room';
import { asset, charName, COLORS, DIFFICULTY_LABEL, lossSrc, num, onOldRelay, settleMatch, type EntryModel, type ResultsModel, type RoomModel } from './view';

/** True where the 1280x800 desktop canvas would shrink past reading. Tablets and computers keep it. */
export const phoneSized = (width: number, height: number): boolean => Math.min(width / 1280, height / 800) < 0.72;

const btn = (act: string, label: string, cls: string, attrs = ''): string => `<button type="button" class="ph-btn ${cls}" data-act="${act}" ${attrs}>${label}</button>`;
const face = (id: CharacterId): string => `<span class="ph-face" style="--c:${COLORS[id]}"><img alt="" src="${asset(portraitSrc(id))}"></span>`;
const page = (cls: string, head: string, body: string, foot: string): string =>
  `<div class="ph ${cls}"><header class="ph-head">${head}</header><div class="ph-body">${body}</div><footer class="ph-foot">${foot}</footer></div>`;
const pct = (n: number): string => `${(tenth(n) / 10).toFixed(1)}%`;

function song(s: MatchSettings, change: boolean): string {
  const t = trackMeta(s.trackId as TrackId);
  const inner =
    `<img class="ph-jacket" alt="" src="${asset(jacketSrc(t.jacket as CharacterId))}">` +
    `<span class="ph-song-copy"><b>${t.title}</b><small>${Math.round(t.bpm)} BPM · ${DIFFICULTY_LABEL[s.difficulty]}</small></span>`;
  return change ? `<button type="button" class="ph-song" data-act="picker">${inner}<em>Change</em></button>` : `<div class="ph-song">${inner}<em>Host picks</em></div>`;
}

export function phoneEntryHtml(m: EntryModel): string {
  const boxes = [0, 1, 2, 3].map((i) => `<span class="ov-code" data-code="${i}"></span>`).join('');
  const body =
    `<section class="ph-card ph-host" data-panel><h3>Start a room</h3>${song(m.settings, true)}${btn('create', 'Create room', 'ph-main', `data-frame="play" ${m.busy ? 'disabled' : ''}`)}</section>` +
    `<section class="ph-card ph-guest" data-panel><h3>Join a friend</h3><div class="ph-code-entry">${boxes}<input class="ov-code-input" data-ref="code" aria-label="Room code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" value="${m.code}"></div>` +
    `${btn('join', 'Join room', 'ph-main', `data-frame="tour" data-tint="#ff6b9d" ${m.busy ? 'disabled' : ''}`)}</section>`;
  const error = `<p class="ph-note ph-warn" data-ref="error" role="alert">${m.error}</p>`;
  return page('ph-entry', `<h2>Online versus</h2><p>Up to ${MAX_PLAYERS} players, no accounts</p>`, body + error,
    `<button type="button" class="ph-name" data-act="shuffle">You are <b data-ref="name">${m.name}</b> <span aria-hidden="true">⟳</span><span class="ph-sr">, tap for another name</span></button>${btn('close', 'Back to menu', 'ph-small', 'data-frame="small"')}`);
}

/** Shown while an invite link is connecting. */
export const phoneJoiningHtml = (code: string): string =>
  page('ph-joining', '<h2>Online versus</h2>', `<p class="ph-big">Joining room</p><p class="ph-code">${code}</p>`, btn('close', 'Cancel', 'ph-small', 'data-frame="small"'));

/** The face-off: stacked when upright, side by side when sideways. Same hooks as faceHtml in view.ts. */
export function phoneFaceHtml(match: MatchInfo, me: string): string {
  const players = [...match.players].sort((a, b) => Number(b.id === me) - Number(a.id === me));
  const sides = players.map((p) => `<div class="ph-face-side" style="--c:${COLORS[p.character]}"><img alt="" src="${dialogueBustSrc(p.character)}"><span><b>${charName(p.character)}</b><small>${p.name}${p.id === me ? ' <i>You</i>' : ''}</small></span></div>`).join('');
  return `<div class="ph-face-off" data-face="${match.matchNo}" data-n="${players.length}">${sides}<strong>VS</strong><p class="ph-note" data-ref="face-note" role="status"></p>${btn('leave', '‹ Leave', 'ph-link')}</div>`;
}

function seat(p: RoomPlayer | undefined, m: RoomModel): string {
  if (!p) return '<li class="ph-seat ph-open"><span class="ph-face"></span><span class="ph-who"><b>Open spot</b><small>Send the link to fill it</small></span></li>';
  const [text, tone] = p.away ? ['Reconnecting', 'warn'] : p.id === m.room.hostId ? ['Host', 'host'] : p.ready ? ['Ready', 'ok'] : ['Not ready', 'warn'];
  return `<li class="ph-seat" style="--c:${COLORS[p.character]}" data-slot="${p.name}">${face(p.character)}<span class="ph-who"><b>${p.name}${p.id === m.me ? ' <i>You</i>' : ''}</b><small>${charName(p.character)}</small></span><span class="ph-state" data-tone="${tone}" data-ready="${p.name}">${text}</span></li>`;
}

export function phoneRoomHtml(m: RoomModel): string {
  const { room } = m;
  const self = room.players.find((p) => p.id === m.me);
  if (!self) return '';
  const host = room.hostId === m.me;
  const alone = room.players.length < 2;
  const waiting = room.players.find((p) => !p.ready);
  const hint = m.loading ? m.loadNote || 'Loading the track…'
    : m.notice || (host ? (alone ? 'Send the link, then keep this page open.' : waiting ? `${waiting.name} is not ready yet.` : `Everyone is ready.${m.moves ?? ''}`) : (self.ready ? 'Waiting for the host to start.' : 'Tap Ready when you are set.') + (m.moves ?? ''));
  const invite =
    `<section class="ph-card ph-invite" data-panel><div><small>Room code</small><p class="ph-code" data-ref="room-code">${room.code}</p></div>` +
    `<div class="ph-invite-go">${btn('invite', 'Invite a friend', 'ph-main', `data-frame="${host && alone ? 'play' : 'tour'}"`)}${btn('copy-link', 'Copy link', 'ph-link')}</div></section>`;
  const spots = room.players.map((p) => seat(p, m)).join('') + (room.players.length < MAX_PLAYERS ? seat(undefined, m) : '');
  const go = host
    ? btn('start', 'Start match', 'ph-main', `data-frame="play" ${m.loading ? 'disabled' : ''} ${alone ? 'aria-disabled="true"' : ''}`)
    : btn('ready', self.ready ? '✓ Ready' : 'Ready', 'ph-main', `data-frame="${self.ready ? 'tour' : 'play'}" data-tint="#38f2a8" aria-pressed="${self.ready}" ${m.loading ? 'disabled' : ''}`);
  return page('ph-room', `${btn('leave', '‹ Leave', 'ph-link')}<h2>Room lobby</h2>`,
    `${invite}<ul class="ph-seats">${spots}</ul>${song(room.settings, host && !m.loading)}`,
    `<p class="ph-note" data-ref="hint">${hint}</p><div class="ph-go">${btn('dancer', `<small>Dancer</small>${charName(self.character)}`, 'ph-small', `data-frame="small" ${m.loading ? 'disabled' : ''}`)}${go}</div>`);
}

export function phoneDancersHtml(current: CharacterId, oldRelay = false): string {
  const list = CHARACTER_LIST.map((id) => {
    const off = oldRelay && !onOldRelay('characters', id);
    return `<button type="button" class="ph-dancer" data-act="pick-dancer:${id}" style="--c:${COLORS[id]}" aria-pressed="${id === current}">${face(id)}<b>${charName(id)}</b>${off ? '<small>Needs server update</small>' : ''}</button>`;
  }).join('');
  return `<div class="ph-sheet" data-ref="dancers"><h3>Your dancer</h3><div class="ph-dancers">${list}</div>${btn('dancer', 'Done', 'ph-link')}</div>`;
}

export function phonePickerHtml(s: MatchSettings, oldRelay = false): string {
  const levels = (['chill', 'normal', 'hard'] as const).map((d) => `<button type="button" data-act="diff:${d}" aria-pressed="${d === s.difficulty}">${DIFFICULTY_LABEL[d]}</button>`).join('');
  const songs = TRACK_LIST.map((id) => {
    const t = trackMeta(id);
    const off = oldRelay && !onOldRelay('tracks', id);
    return `<button type="button" data-act="track:${id}" aria-pressed="${id === s.trackId}"><img alt="" loading="lazy" src="${asset(jacketSrc(t.jacket as CharacterId))}"><span><b>${t.title}</b><small>${Math.round(t.bpm)} BPM${t.vocal ? ' · Vocal' : ''}${off ? ' · Needs server update' : ''}</small></span></button>`;
  }).join('');
  return `<div class="ph-sheet"><h3>Song and difficulty</h3><div class="ph-levels">${levels}</div><div class="ph-songs" data-ref="songs">${songs}</div>${btn('picker-done', 'Done', 'ph-main', 'data-frame="play"')}</div>`;
}

const DNF = { disconnected: 'Disconnected', timeout: 'Did not finish' } as const;

export function phoneResultsHtml(m: ResultsModel): string {
  const { rows, dice, forfeit } = settleMatch(m);
  const [first, second] = rows;
  const mine = first?.id === m.me;
  let how = 'Everyone else left the match.';
  if (first && second) {
    const by = decidedBy(first.stats, second.stats);
    how = dice ? 'Full tie. The dice decide.' : forfeit ? 'The other player did not finish.'
      : by === 'score' ? `By ${num(first.stats.score - second.stats.score)} points`
      : by === 'accuracy' ? 'Same score, better accuracy' : 'Same score and accuracy, longer combo';
  }
  const title = !second ? 'Match over' : mine ? 'You win!' : `${first!.name} wins`;
  const place = (r: ResultRow, i: number): number => (i === 0 ? 1 : 1 + rows.findIndex((o, j) => j > 0 && compareStats(o.stats, r.stats) === 0));
  const list = rows.map((r, i) =>
    `<li style="--c:${COLORS[r.character]}" data-row="${r.name}" ${i === 0 && second ? 'data-win' : ''}><strong data-rank="${r.name}">${place(r, i)}</strong>${face(r.character)}` +
    `<span class="ph-who"><b>${r.name}${r.id === m.me ? ' <i>You</i>' : ''}</b><small>${r.dnf ? DNF[r.dnf] : `${pct(r.stats.accuracy)} · Combo ${r.stats.maxCombo}`}</small></span>` +
    `${dice?.faces[r.id] ? dieHtml(dice.faces[r.id]!, COLORS[r.character]) : ''}<em>${num(r.stats.score)}</em></li>`).join('');
  const last = rows[rows.length - 1];
  const stage = first && second
    ? `<div class="ph-stage"><img class="ph-winner" alt="" src="${asset(victoryFrameSrcs(first.character)[0])}" data-victory="${first.character}">${last!.dnf ? '' : `<img class="ph-loser" alt="" src="${lossSrc(last!.character, 4)}" data-loss="${last!.character}">`}</div>`
    : '';
  const late = dice ? 'class="die-reveal"' : '';
  return page('ph-results', `<h2 ${late} style="--c:${first ? COLORS[first.character] : '#fff'}">${title}</h2><p data-ref="pill">${m.notice || how}</p>`,
    `${stage}<ol class="ph-ranks">${list}</ol>`,
    `<div class="ph-go">${btn('back', 'Room', 'ph-small', 'data-frame="small"')}${btn('rematch', m.host ? 'Rematch' : 'Host can rematch', 'ph-main', m.host ? 'data-frame="play"' : 'data-frame="small" aria-disabled="true"')}</div>`);
}

/** Milliseconds since a rival or this player took the lead, and a rival's fresh combo milestone. From hud.ts. */
type StripPlayer = LivePlayer & { steal?: number; cheer?: number; cheerAt?: number };
const EFFECT_MS = 900;

/**
 * The rivals during a song, in one slim row above the lanes. One rival gets a tug bar that leans
 * toward whoever leads; two or three share the row.
 */
export function phoneStripHtml(players: StripPlayer[], meId: string): string {
  const ranked = [...players].sort((a, b) => Number(a.gone) - Number(b.gone) || compareStats(a.stats, b.stats));
  const me = players.find((p) => p.player.id === meId);
  if (!me) return '';
  const rivals = ranked.filter((p) => p !== me);
  const cell = (p: StripPlayer): string => {
    const gap = me.stats.score - p.stats.score;
    const text = p.gone ? 'Left' : p.player.away ? 'Reconnecting' : p.cheer && (p.cheerAt ?? Infinity) < EFFECT_MS ? `${p.cheer} combo!` : gap === 0 ? 'Even' : gap > 0 ? `You +${num(gap)}` : `Ahead ${num(-gap)}`;
    const total = me.stats.score + p.stats.score;
    const lean = total ? Math.max(8, Math.min(92, 50 + (gap / total) * 150)) : 50;
    return `<div class="ph-rival" style="--c:${COLORS[p.player.character]};--lean:${lean.toFixed(0)}%" data-opp="${p.player.name}" data-lead="${gap > 0 ? 'me' : gap < 0 ? 'them' : 'even'}" ${p.gone || p.player.away ? 'data-off' : ''} ${(p.steal ?? Infinity) < EFFECT_MS ? 'data-steal' : ''}>${face(p.player.character)}<span class="ph-rival-copy"><b>${p.player.name}</b><strong data-f="score">${num(p.stats.score)}</strong><small data-f="lead">${text}</small></span><i class="ph-tug"></i></div>`;
  };
  return `<div class="ph-strip" data-rivals="${rivals.length}">${rivals.map(cell).join('')}</div>`;
}
