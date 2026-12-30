/** In-match opponent panels in the side gutters. Nothing is drawn over the cabinet. */
import { characterTierFrameSrcs } from '../characters';
import { visualTier } from '../visual';
import type { PlayerStats, RoomPlayer } from './protocol';
import { compareStats } from './ranking';
import { phoneSized, phoneStripHtml } from './phone';
import { asset, charName, COLORS, num } from './view';

export interface LivePlayer {
  player: RoomPlayer;
  stats: PlayerStats;
  gone: boolean;
}

const D = 'font-family:var(--display);';
const at = (x: number, y: number, w: number, h: number, extra = ''): string =>
  `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${extra}`;
const box = (x: number, y: number, w: number, h: number, extra: string, content: string | number = '', attrs = ''): string =>
  `<div style="${at(x, y, w, h, extra)}" ${attrs}>${content}</div>`;

interface Ranked extends LivePlayer {
  rank: number;
}

function chip(x: number, y: number, w: number, h: number, o: Ranked, me: Ranked, duel: boolean, size: number): string {
  const color = COLORS[o.player.character];
  const gap = me.stats.score - o.stats.score;
  let text: string;
  let style: string;
  const yellow = 'background:#ffe56b;color:#120a1e';
  const theirs = `background:${color};color:#120a1e`;
  const grey = 'border:1px solid #ffffff44;color:#c9c3e0';
  if (o.gone) [text, style] = ['DISCONNECTED', 'border:1px solid #ffb84d;color:#ffb84d'];
  else if (o.player.away) [text, style] = ['RECONNECTING', 'border:1px solid #ffb84d;color:#ffb84d'];
  else if (gap === 0) [text, style] = ['EVEN', grey];
  else if (duel) [text, style] = gap > 0 ? ['YOU LEAD', yellow] : ['OPP. LEADS', theirs];
  else if (gap > 0) [text, style] = ['YOU AHEAD', yellow];
  else [text, style] = o.rank === 1 ? ['LEADER', theirs] : ['AHEAD OF YOU', grey];
  const fs = text.length > 10 ? size - 2 : size;
  return box(x, y, w, h, `${D}border-radius:${h / 2}px;text-align:center;line-height:${h}px;font-size:${fs}px;font-weight:800;letter-spacing:.06em;white-space:nowrap;${style}`, text, 'data-f="lead"');
}

/** 512px sprite canvas placed so the source ground line (y=488) sits on `bottom`. */
function sprite(o: Ranked, cx: number, bottom: number, scale: number, beat: number): string {
  const tier = o.gone ? 'dismal' : visualTier(o.stats.groove);
  const frames = characterTierFrameSrcs(o.player.character, tier);
  const src = asset(frames[o.gone ? 0 : Math.floor(beat * 2) % frames.length]);
  const s = 512 * scale;
  return `<img alt="" data-f="sprite" data-src="${src}" style="${at(cx - s / 2, bottom - 488 * scale, s, s, o.gone ? 'filter:grayscale(1)' : '')}">`;
}

const acc = (s: PlayerStats): string => `${s.accuracy.toFixed(1)}%`;

function medium(o: Ranked, me: Ranked, duel: boolean, beat: number): string {
  const w = 278;
  const color = COLORS[o.player.character];
  const gap = me.stats.score - o.stats.score;
  const margin = o.gone || gap === 0 ? '' : duel ? `BY ${num(Math.abs(gap))}` : gap > 0 ? `YOU +${num(gap)}` : `AHEAD BY ${num(-gap)}`;
  let h = box(0, 0, w, 196, `background:#0b0818f2;border:1px solid ${color}aa;border-radius:18px;box-shadow:0 0 18px ${color}33`);
  h += box(12, 10, 150, 16, `${D}font-size:11px;letter-spacing:.2em;color:#8f87ad`, duel ? 'OPPONENT' : `OPPONENT · #${o.rank}`);
  h += box(12, 26, 148, 24, `${D}font-size:19px;font-weight:800;letter-spacing:.03em;white-space:nowrap`, o.player.name);
  h += box(12, 50, 160, 16, `${D}font-size:11px;letter-spacing:.18em;color:${color}`, charName(o.player.character));
  h += chip(w - 118, 10, 106, 24, o, me, duel, 12);
  h += box(w - 118, 36, 106, 16, `${D}text-align:center;font-size:11px;color:#ffe56b;letter-spacing:.04em`, margin);
  h += box(8, 72, 118, 116, `border-radius:12px;background:radial-gradient(ellipse at 50% 90%, ${color}33, #ffffff05 70%)`);
  h += sprite(o, 67, 184, 0.27, beat);
  const sx = 134;
  h += box(sx, 74, 134, 14, `${D}font-size:10px;letter-spacing:.2em;color:#8f87ad`, 'SCORE');
  h += box(sx, 87, 134, 28, `${D}font-size:24px;font-weight:900`, num(o.stats.score), 'data-f="score"');
  h += box(sx, 120, 64, 13, `${D}font-size:10px;letter-spacing:.16em;color:#8f87ad`, 'COMBO') + box(sx + 68, 120, 66, 13, `${D}font-size:10px;letter-spacing:.16em;color:#8f87ad`, 'ACCURACY');
  h += box(sx, 133, 64, 24, `${D}font-size:20px;font-weight:800`, o.stats.combo, 'data-f="combo"') + box(sx + 68, 133, 66, 24, `${D}font-size:20px;font-weight:800`, acc(o.stats), 'data-f="acc"');
  return h;
}

function small(o: Ranked, me: Ranked, beat: number): string {
  const w = 278;
  const color = COLORS[o.player.character];
  let h = box(0, 0, w, 94, `background:#0b0818f2;border:1px solid ${color}aa;border-radius:14px;box-shadow:0 0 14px ${color}2b`);
  h += box(6, 6, 70, 82, `border-radius:10px;background:radial-gradient(ellipse at 50% 90%, ${color}33, #ffffff05 70%)`);
  h += sprite(o, 41, 87, 0.19, beat);
  const sx = 84;
  h += box(sx, 7, 104, 20, `${D}font-size:16px;font-weight:800;letter-spacing:.02em;white-space:nowrap`, o.player.name);
  h += box(sx, 27, 104, 14, `${D}font-size:10px;letter-spacing:.16em;color:${color}`, `${charName(o.player.character)} · #${o.rank}`);
  h += chip(w - 88, 7, 78, 20, o, me, false, 10);
  const head = `${D}font-size:9px;letter-spacing:.14em;color:#8f87ad`;
  h += box(sx, 44, 90, 12, head, 'SCORE') + box(sx, 55, 96, 24, `${D}font-size:20px;font-weight:900`, num(o.stats.score), 'data-f="score"');
  h += box(sx + 98, 44, 48, 12, head, 'COMBO') + box(sx + 142, 44, 52, 12, head, 'ACC');
  h += box(sx + 98, 56, 48, 22, `${D}font-size:17px;font-weight:800`, o.stats.combo, 'data-f="combo"') + box(sx + 142, 56, 52, 22, `${D}font-size:17px;font-weight:800`, acc(o.stats), 'data-f="acc"');
  return h;
}

export class Hud {
  private left = document.createElement('div');
  private right = document.createElement('div');
  private strip = document.createElement('div');
  private last = '';

  constructor() {
    this.left.className = 'ov-gutter ov-gutter-left';
    this.right.className = 'ov-gutter ov-gutter-right';
    this.left.hidden = this.right.hidden = true;
    this.strip.className = 'ph-hud';
    this.strip.hidden = true;
    document.body.append(this.left, this.right);
    document.getElementById('play-col')?.before(this.strip);
  }

  /** Where the panels start, left and right, so the side dancers can stand on them. */
  tops: readonly [number | null, number | null] = [null, null];

  hide(): void {
    this.tops = [null, null];
    this.left.hidden = this.right.hidden = this.strip.hidden = true;
    this.last = '';
  }

  /** Stacks are bottom-anchored so they sit below the combo cut-in and above the visualizers, as mocked. */
  private place(): void {
    const stage = document.getElementById('stage')?.getBoundingClientRect();
    if (!stage) return;
    const rightRoom = window.innerWidth - stage.right - 18;
    const leftRoom = stage.left - 17;
    const scale = (room: number): number => Math.max(0.5, Math.min(1, (room - 8) / 278));
    Object.assign(this.right.style, { left: `${stage.right + 18}px`, bottom: '122px', transform: `scale(${scale(rightRoom)})` });
    Object.assign(this.left.style, { left: `${Math.max(4, stage.left - 17 - 278 * scale(leftRoom))}px`, bottom: '158px', transform: `scale(${scale(leftRoom)})` });
  }

  update(players: LivePlayer[], meId: string, code: string, beat: number): void {
    const phone = phoneSized(window.innerWidth, window.innerHeight);
    if (this.strip.hidden === phone) {
      this.hide();
      this.strip.hidden = !phone;
    }
    if (phone) {
      const html = phoneStripHtml(players, meId);
      if (html !== this.last) this.strip.innerHTML = this.last = html;
      return;
    }
    const ranked: Ranked[] = [...players].sort((a, b) => compareStats(a.stats, b.stats)).map((p, i) => ({ ...p, rank: i + 1 }));
    const me = ranked.find((p) => p.player.id === meId);
    if (!me) return;
    const others = ranked.filter((p) => p !== me);
    const n = players.length;
    const roomChip = `<div class="ov-room-chip">ONLINE · ROOM ${code} · ${n === 2 ? '1V1' : `${n} PLAYERS`}</div>`;
    const wrap = (p: Ranked, h: number, inner: string): string => `<div class="ov-opp" data-opp="${p.player.name}" style="height:${h}px">${inner}</div>`;
    let left = '';
    let right = roomChip;
    if (n === 2) right += wrap(others[0], 196, medium(others[0], me, true, beat));
    else {
      const [first, ...rest] = others;
      left = wrap(first, 196, medium(first, me, false, beat)) + `<div class="ov-you-chip">YOU · ${charName(me.player.character)} · RANK ${me.rank} OF ${n}</div>`;
      right += rest.map((p) => (n === 3 ? wrap(p, 196, medium(p, me, false, beat)) : wrap(p, 94, small(p, me, beat)))).join('');
    }
    const key = left + right;
    this.left.hidden = !left;
    this.right.hidden = false;
    this.place();
    this.tops = [this.left.hidden ? null : this.left.getBoundingClientRect().top, this.right.getBoundingClientRect().top];
    if (key === this.last) return;
    this.last = key;
    for (const [el, html] of [[this.left, left], [this.right, right]] as const) {
      // Reuse loaded sprite elements so an unchanged frame does not flash.
      const images = new Map([...el.querySelectorAll<HTMLImageElement>('img[data-src]')].map((i) => [i.dataset.src, i]));
      el.innerHTML = html;
      el.querySelectorAll<HTMLImageElement>('img[data-src]').forEach((next) => {
        const prev = images.get(next.dataset.src);
        if (prev) {
          prev.style.cssText = next.style.cssText;
          next.replaceWith(prev);
        } else next.src = next.dataset.src!;
      });
    }
  }
}
