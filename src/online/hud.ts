/** In-match opponent panels in the side gutters. Nothing is drawn over the cabinet. */
import { characterTierFrameSrcs, FRAME_TIERS } from '../dancers/characters';
import { visualTier } from '../rules/visual';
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
  /** Milliseconds since the lead between this player and me last changed hands, and since their last combo cheer. */
  steal: number;
  cheer: number;
  cheerAt: number;
}

const STEAL_MS = 700;
const CHEER_MS = 1600;
const CHEERS = [200, 150, 100, 50];
/** The panels are redrawn several times a second, so a running animation is picked up where it was. */
const runOn = (name: string, since: number): string => (since < STEAL_MS ? `class="${name}" style="animation-delay:-${Math.round(since)}ms"` : '');

/** Whose points weigh more, as in local versus: mine from the left. */
function meter(x: number, y: number, w: number, o: Ranked, me: Ranked): string {
  const total = me.stats.score + o.stats.score;
  const share = total ? me.stats.score / total : 0.5;
  const mine = COLORS[me.player.character];
  const theirs = o.player.character === me.player.character ? '#ffffff66' : COLORS[o.player.character];
  return box(x, y, w, 8, `border-radius:4px;overflow:hidden;background:linear-gradient(90deg,${mine} ${(share * 100).toFixed(1)}%,${theirs} 0)`, '', 'data-f="share"') + box(x + w / 2 - 1, y - 3, 2, 14, 'background:#fff');
}

const cheerHtml = (o: Ranked, x: number, y: number, w: number): string =>
  o.cheerAt < CHEER_MS ? `<div ${runOn('ov-cheer', o.cheerAt) || 'class="ov-cheer"'}><b style="${at(x, y, w, 20)}" data-f="cheer">${o.cheer} COMBO!</b></div>` : '';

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
  h += `<div ${runOn('ov-steal', o.steal)}>${chip(w - 118, 10, 106, 24, o, me, duel, 12)}${box(w - 118, 36, 106, 16, `${D}text-align:center;font-size:11px;color:#ffe56b;letter-spacing:.04em`, margin)}</div>`;
  h += box(8, 72, 118, 116, `border-radius:12px;background:radial-gradient(ellipse at 50% 90%, ${color}33, #ffffff05 70%)`);
  h += sprite(o, 67, 184, 0.27, beat);
  const sx = 134;
  h += box(sx, 74, 134, 14, `${D}font-size:10px;letter-spacing:.2em;color:#8f87ad`, 'SCORE');
  h += box(sx, 87, 134, 28, `${D}font-size:24px;font-weight:900`, num(o.stats.score), 'data-f="score"');
  h += box(sx, 120, 64, 13, `${D}font-size:10px;letter-spacing:.16em;color:#8f87ad`, 'COMBO') + box(sx + 68, 120, 66, 13, `${D}font-size:10px;letter-spacing:.16em;color:#8f87ad`, 'ACCURACY');
  h += box(sx, 133, 64, 24, `${D}font-size:20px;font-weight:800`, o.stats.combo, 'data-f="combo"') + box(sx + 68, 133, 66, 24, `${D}font-size:20px;font-weight:800`, acc(o.stats), 'data-f="acc"');
  h += meter(sx, 170, 132, o, me);
  return h + cheerHtml(o, 8, 166, 118);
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
  h += `<div ${runOn('ov-steal', o.steal)}>${chip(w - 88, 7, 78, 20, o, me, false, 10)}</div>`;
  const head = `${D}font-size:9px;letter-spacing:.14em;color:#8f87ad`;
  h += box(sx, 44, 90, 12, head, 'SCORE') + box(sx, 55, 96, 24, `${D}font-size:20px;font-weight:900`, num(o.stats.score), 'data-f="score"');
  h += box(sx + 92, 44, 44, 12, head, 'COMBO') + box(sx + 136, 44, 52, 12, head, 'ACC');
  h += box(sx + 92, 57, 44, 22, `${D}font-size:15px;font-weight:800`, o.stats.combo, 'data-f="combo"') + box(sx + 136, 57, 52, 22, `${D}font-size:15px;font-weight:800`, acc(o.stats), 'data-f="acc"');
  return h + cheerHtml(o, 6, 70, 70);
}

export class Hud {
  private left = document.createElement('div');
  private right = document.createElement('div');
  private strip = document.createElement('div');
  private last = '';
  /** Lights the stage of the player who takes the lead. */
  private flash = document.createElement('div');
  private leads = new Map<string, { mine: boolean; at: number }>();
  private cheers = new Map<string, { milestone: number; at: number }>();

  constructor() {
    this.left.className = 'ov-gutter ov-gutter-left';
    this.right.className = 'ov-gutter ov-gutter-right';
    this.left.hidden = this.right.hidden = true;
    this.strip.className = 'ph-hud';
    this.strip.hidden = true;
    document.getElementById('play-col')?.before(this.strip);
    this.flash.className = 'ov-flash';
    this.flash.hidden = true;
    document.body.append(this.left, this.right, this.flash);
  }

  /** Where the panels start, left and right, so the side dancers can stand on them. */
  tops: readonly [number | null, number | null] = [null, null];

  hide(): void {
    this.tops = [null, null];
    this.left.hidden = this.right.hidden = this.strip.hidden = this.flash.hidden = true;
    this.last = '';
    this.first = null;
    this.leads.clear();
    this.cheers.clear();
    this.sprites.clear();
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

  /** Notes a change of lead, and returns how long ago the last one was. The first lead of a match is no steal. */
  private leadChange(o: LivePlayer, me: LivePlayer, now: number): number {
    const { id } = o.player;
    const gap = me.stats.score - o.stats.score;
    const before = this.leads.get(id);
    if (gap && !o.gone && before?.mine !== gap > 0) this.leads.set(id, { mine: gap > 0, at: before ? now : -Infinity });
    return now - (this.leads.get(id)?.at ?? -Infinity);
  }

  private cheerOf(o: LivePlayer, now: number): { cheer: number; cheerAt: number } {
    const { id } = o.player;
    const before = this.cheers.get(id) ?? { milestone: 0, at: -Infinity };
    const milestone = CHEERS.find((m) => o.stats.combo >= m) ?? 0;
    if (milestone !== before.milestone) this.cheers.set(id, { milestone, at: milestone > before.milestone ? now : -Infinity });
    const { milestone: cheer, at } = this.cheers.get(id) ?? before;
    return { cheer, cheerAt: now - at };
  }

  /** My stage lights up in my dancer's color when I go to first place. */
  private light(me: Ranked): void {
    const stage = document.getElementById('stage')?.getBoundingClientRect();
    if (!stage) return;
    Object.assign(this.flash.style, { left: `${stage.left}px`, top: `${stage.top}px`, width: `${stage.width}px`, height: `${stage.height}px` });
    this.flash.style.setProperty('--c', COLORS[me.player.character]);
    this.flash.hidden = false;
    this.flash.classList.remove('on');
    void this.flash.offsetWidth;
    this.flash.classList.add('on');
  }

  private first: boolean | null = null;
  private sprites = new Map<string, HTMLImageElement>();

  update(players: LivePlayer[], meId: string, code: string, beat: number): void {
    const phone = phoneSized(window.innerWidth, window.innerHeight);
    if (this.strip.hidden === phone) {
      this.hide();
      this.strip.hidden = !phone;
    }
    const now = performance.now();
    const self = players.find((p) => p.player.id === meId);
    if (!self) return;
    // Someone who left can no longer win, so they rank last, as in the results.
    const ranked: Ranked[] = [...players]
      .sort((a, b) => Number(a.gone) - Number(b.gone) || compareStats(a.stats, b.stats))
      .map((p, i) => ({ ...p, rank: i + 1, steal: p === self ? Infinity : this.leadChange(p, self, now), ...this.cheerOf(p, now) }));
    const me = ranked.find((p) => p.player.id === meId)!;
    const rivals = players.filter((p) => p !== self && !p.gone);
    const best = Math.max(...rivals.map((p) => p.stats.score));
    if (rivals.length && self.stats.score !== best) {
      const first = self.stats.score > best;
      if (first && this.first === false) this.light(me);
      this.first = first;
    }
    if (phone) {
      const html = phoneStripHtml(ranked, meId);
      if (html !== this.last) this.strip.innerHTML = this.last = html;
      return;
    }
    const others = ranked.filter((p) => p !== me);
    const n = players.length;
    const roomChip = `<div class="ov-room-chip">ONLINE · ROOM ${code} · ${n === 2 ? '1V1' : `${n} PLAYERS`}</div>`;
    const wrap = (p: Ranked, h: number, inner: string): string => `<div class="ov-opp" data-opp="${p.player.name}" style="height:${h}px">${inner}${p.steal < STEAL_MS && me.stats.score < p.stats.score ? `<div ${runOn('ov-taken', p.steal).replace('style="', `style="--c:${COLORS[p.player.character]};`)}></div>` : ''}</div>`;
    let left = '';
    let right = roomChip;
    if (n === 2) right += wrap(others[0], 196, medium(others[0], me, true, beat));
    else {
      const [first, ...rest] = others;
      left = wrap(first, 196, medium(first, me, false, beat)) + `<div class="ov-you-chip">YOU · ${charName(me.player.character)} · RANK ${me.rank} OF ${n}</div>`;
      right += rest.map((p) => (n === 3 ? wrap(p, 196, medium(p, me, false, beat)) : wrap(p, 94, small(p, me, beat)))).join('');
    }
    if (!this.sprites.size) {
      for (const { player } of others) {
        for (const tier of FRAME_TIERS) {
          for (const src of characterTierFrameSrcs(player.character, tier).map(asset)) {
            const img = new Image();
            img.dataset.f = 'sprite';
            img.dataset.src = img.src = src;
            this.sprites.set(`${player.name}|${src}`, img);
          }
        }
      }
    }
    const key = left + right;
    this.left.hidden = !left;
    this.right.hidden = false;
    this.place();
    this.tops = [this.left.hidden ? null : this.left.getBoundingClientRect().top, this.right.getBoundingClientRect().top];
    if (key === this.last) return;
    this.last = key;
    for (const [el, html] of [[this.left, left], [this.right, right]] as const) {
      // Keep each rival's sprite elements: a new one shows nothing until its picture is decoded.
      el.innerHTML = html;
      el.querySelectorAll<HTMLImageElement>('img[data-src]').forEach((next) => {
        const key = `${next.closest<HTMLElement>('.ov-opp')!.dataset.opp}|${next.dataset.src}`;
        const kept = this.sprites.get(key);
        if (kept) {
          kept.style.cssText = next.style.cssText;
          next.replaceWith(kept);
        } else {
          next.src = next.dataset.src!;
          this.sprites.set(key, next);
        }
      });
    }
  }
}
