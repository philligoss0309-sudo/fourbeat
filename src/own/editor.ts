/**
 * The chart editor. Notes sit on a scrolling board that reads like the game: the line near the bottom is now, and later
 * notes are higher up. Pick a tool, then tap a lane to place its note, or let the song run and play the notes in with the
 * pads. A tool may also use a drag: up stretches a hold, and sideways aims a swipe or a glide. Any other drag scrolls.
 * Played in, a pad kept down for a beat or more makes a hold, and a flick across a pad aims a swipe.
 */
import { FLICK_VECTOR, SwipeTracker } from '../rules/swipes';
import { DIFFICULTY_NAME, type Difficulty, type Flick } from '../rules/types';
import { beads, countNotes, freshNote, glideStep, isFlick, isGlide, lastTick, LEVELS, noteAt, placeNote, repeatBar, setHold, snapTo, tapTool, tickTime, timeTick, TICKS, TOOLS, type DrawnNote, type Tool } from './chart';
import { madeChart, type OwnSong } from './songs';

export interface EditorDeps {
  play: (from: number, rate: number) => void;
  stop: () => void;
  songTime: () => number;
  tick: (lane: number) => void;
  flick: (flick: Flick) => void;
  unlock: () => void;
  lanes: () => readonly [string, string, string, string];
  keys: () => readonly [string, string, string, string];
  /** The player's own timing setting, in seconds, so notes played in land where they meant them. */
  late: () => number;
  save: (level: Difficulty, chart: DrawnNote[] | null) => void;
  test: (level: Difficulty, from: number) => void;
  share: () => void;
  back: () => void;
}

/** Notes per beat a tap snaps to. */
const SNAPS: Array<[number, string]> = [[1, 'Whole beats'], [2, 'Half beats'], [3, 'Thirds'], [4, 'Quarters'], [6, 'Sixths'], [8, 'Eighths']];
const SPEEDS = [1, 0.75, 0.5];
const MARKS = [['kick', '#ff8a3d'], ['snare', '#f4f1ff'], ['hat', '#7fd8ff']] as const;
const TOOL_NAME: Record<Tool, string> = { tap: 'Tap', hold: 'Hold', swipe: 'Swipe', slam: 'Slam', glide: 'Glide' };
/** Shown over the board when a tool is picked. */
const TOOL_HINT: Record<Tool, string> = {
  tap: 'Tap a lane to place a note. Tap any note to remove it.',
  hold: 'Drag up from a note to stretch it into a hold.',
  swipe: 'Tap a lane to place a swipe. Tap it again to turn it, or drag it sideways.',
  slam: 'Tap a line to place a slam across all four lanes. Tap it again to remove it.',
  glide: 'Drag sideways from the first lane to the last. A smaller snap makes a quicker glide.',
};
const TAP_PX = 9;
const MAP_W = 26;

export class ChartEditor {
  level: Difficulty;
  private chart: DrawnNote[] = [];
  /** True once the player has changed this level. Until then it shows the notes Fourbeat made. */
  private own = false;
  private undo: DrawnNote[][] = [];
  private redo: DrawnNote[][] = [];
  private at: number;
  private snap = 4;
  private speed = 1;
  private zoom = 1;
  private playing = false;
  private raf = 0;
  private lastTick = 0;
  private flash = [0, 0, 0, 0];
  private glide = 0;
  private hover: [number, number] | null = null;
  private sure = false;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private watcher: ResizeObserver;
  private tool: Tool = 'tap';
  private hint = 0;
  /** The path of each finger on a pad, to tell which way it flicks. */
  private flicks = new Map<number, { track: SwipeTracker; lane: number; tick: number | null }>();
  /** Notes being played in right now, by lane: where they start. */
  private down4: Array<number | null> = [null, null, null, null];
  private pull: { tick: number; lane: number; before: DrawnNote[] } | null = null;
  private touch: { id: number; x: number; y: number; at: number; moved: boolean; map: boolean; lastY: number; lastT: number } | null = null;

  constructor(private root: HTMLElement, private song: OwnSong, private deps: EditorDeps, level: Difficulty, from: number) {
    this.level = level;
    this.at = Math.max(song.offset, Math.min(song.duration, from));
    root.innerHTML = this.html();
    this.canvas = root.querySelector('canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    root.querySelector('.ed')!.addEventListener('click', this.onClick);
    root.querySelector('.ed')!.addEventListener('change', this.onChange);
    for (const pad of root.querySelectorAll<HTMLElement>('.ed-pads button')) {
      const lane = Number(pad.dataset.lane);
      pad.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        pad.setPointerCapture(event.pointerId); // a flick may leave the pad
        this.flicks.set(event.pointerId, { track: new SwipeTracker(event.timeStamp, event.clientX, event.clientY), lane, tick: this.hit(lane) });
      });
      pad.addEventListener('pointermove', (event) => this.aimPad(event));
      for (const up of ['pointerup', 'pointercancel'] as const) pad.addEventListener(up, (event) => { this.flicks.delete(event.pointerId); this.lift(lane); });
    }
    this.canvas.addEventListener('pointerdown', this.down);
    this.canvas.addEventListener('pointermove', this.move);
    this.canvas.addEventListener('pointerup', this.up);
    this.canvas.addEventListener('pointercancel', () => { this.touch = null; this.endPull(); });
    this.canvas.addEventListener('pointerleave', () => { this.hover = null; this.queue(); });
    this.canvas.addEventListener('wheel', this.wheel, { passive: false });
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKeyUp);
    this.watcher = new ResizeObserver(() => this.fit());
    this.watcher.observe(this.canvas);
    this.load(level);
  }

  destroy(): void {
    this.stop();
    clearTimeout(this.hint);
    cancelAnimationFrame(this.raf);
    this.watcher.disconnect();
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKeyUp);
  }

  get position(): number {
    return this.at;
  }

  private html(): string {
    return `<div class="ed" aria-label="Chart editor">
      <header>
        <button type="button" class="own-quiet" data-ed="back">Done</button>
        <div class="ed-levels" role="group" aria-label="Difficulty">${LEVELS.map((l) => `<button type="button" data-ed="level" data-level="${l}">${DIFFICULTY_NAME[l]}</button>`).join('')}</div>
        <button type="button" class="own-quiet ed-test" data-ed="test">Test</button>
      </header>
      <p class="ed-info"><span id="ed-time"></span><span id="ed-count"></span></p>
      <div class="ed-board"><canvas aria-label="Notes over time"></canvas>
        <p class="ed-hint" id="ed-hint" role="status" hidden></p>
        <div class="ed-more" id="ed-more" hidden>
          <button type="button" data-ed="repeat">Repeat the last bar</button>
          <button type="button" data-ed="closer">Zoom in</button>
          <button type="button" data-ed="wider">Zoom out</button>
          <label>Copy from<select id="ed-copy"></select></label>
          <button type="button" data-ed="auto">Use Fourbeat’s notes</button>
          <button type="button" data-ed="clear">Clear this level</button>
          <button type="button" data-ed="share">Share the chart</button>
          <p>While the song plays, keep a pad down to play in a hold. With Swipe picked, flick across a pad to aim it.</p>
          <p class="ed-keys">Space plays and stops. The arrow keys step through the song. Ctrl Z undoes. 1 to 5 pick a tool.</p>
        </div>
      </div>
      <div class="ed-kinds" role="group" aria-label="Note to place">${TOOLS.map((t) => `<button type="button" data-ed="tool" data-tool="${t}">${TOOL_NAME[t]}</button>`).join('')}</div>
      <div class="ed-tools">
        <button type="button" class="ed-play" data-ed="play">Play</button>
        <button type="button" data-ed="undo">Undo</button>
        <button type="button" data-ed="redo">Redo</button>
        <button type="button" data-ed="speed" aria-label="Playback speed">1×</button>
        <label><select id="ed-snap" aria-label="Notes snap to">${SNAPS.map(([n, name]) => `<option value="${n}"${n === this.snap ? ' selected' : ''}>${name}</option>`).join('')}</select></label>
        <button type="button" data-ed="more" aria-expanded="false" aria-controls="ed-more">More</button>
      </div>
      <div class="ed-pads">${['←', '↓', '↑', '→'].map((a, i) => `<button type="button" data-lane="${i}" aria-label="Lane ${i + 1}"><span>${a}</span><small></small></button>`).join('')}</div>
    </div>`;
  }

  // ---- notes -------------------------------------------------------------------------------

  private made(level: Difficulty): DrawnNote[] {
    return madeChart(this.song, level);
  }

  private load(level: Difficulty): void {
    this.level = level;
    const drawn = this.song.charts?.[level];
    this.own = Boolean(drawn);
    this.chart = drawn ?? this.made(level);
    this.undo = [];
    this.redo = [];
    this.sync();
  }

  private change(chart: DrawnNote[]): void {
    if (chart === this.chart) return;
    this.undo.push(this.chart);
    if (this.undo.length > 200) this.undo.shift();
    this.redo = [];
    this.put(chart);
  }

  private put(chart: DrawnNote[], own = true): void {
    this.chart = chart;
    this.own = own;
    this.song = { ...this.song, charts: { ...this.song.charts, [this.level]: own ? chart : undefined } };
    this.deps.save(this.level, own ? chart : null);
    this.sync();
  }

  private step(back: DrawnNote[][], ahead: DrawnNote[][]): void {
    const chart = back.pop();
    if (!chart) return;
    ahead.push(this.chart);
    this.put(chart);
  }

  private get grid(): number {
    return TICKS / this.snap;
  }

  private legal(tick: number): boolean {
    const t = tickTime(this.song, tick);
    return t >= 0 && t < this.song.duration - 0.3;
  }

  private get runStep(): number {
    return glideStep(this.song.bpm, this.grid);
  }

  private fits(note: DrawnNote): boolean {
    return this.legal(note[0]) && this.legal(lastTick(note));
  }

  /** One tap with the tool in hand. */
  private use(tick: number, lane: number): void {
    const chart = tapTool(this.chart, this.tool, tick, lane, this.runStep);
    const note = noteAt(chart, tick, lane);
    this.flash[lane] = performance.now();
    this.queue();
    if (!this.legal(tick) || (note && !this.fits(note))) return;
    this.change(chart);
    if (note) this.sound(note);
  }

  private sound(note: DrawnNote): void {
    this.deps.tick(note[1]);
    if (isFlick(note[2])) this.deps.flick(note[2]);
  }

  /** A pad: while the song runs it plays a note in, otherwise it works on the line like a tap. Returns the place it worked on. */
  private hit(lane: number): number | null {
    this.deps.unlock();
    this.flash[lane] = performance.now();
    if (!this.playing) {
      const tick = snapTo(Math.round(timeTick(this.song, this.at)), this.grid);
      this.use(tick, lane);
      return tick;
    }
    const tick = snapTo(timeTick(this.song, this.deps.songTime() + this.deps.late()), this.grid);
    const note = freshNote(this.tool, tick, lane, this.runStep);
    const plain = this.tool === 'tap' || this.tool === 'hold';
    this.queue();
    // Playing in never takes the place of a slam or a glide, or of a note that is already there.
    const taken = this.chart.some((n) => n[0] <= lastTick(note) && lastTick(n) >= tick && (n[2] === 'slam' || isGlide(n[2]) || (plain && n[0] === tick && n[1] === lane)));
    if (taken || !this.fits(note)) return null;
    this.change(placeNote(this.chart, note));
    this.sound(note);
    if (plain) this.down4[lane] = tick;
    return tick;
  }

  /** A flick across a pad turns the swipe it just placed. Together they are one step to undo. */
  private aimPad(event: PointerEvent): void {
    const pad = this.flicks.get(event.pointerId);
    if (!pad || this.tool !== 'swipe') return;
    const dir = pad.track.move(event.timeStamp, event.clientX, event.clientY);
    if (!dir || pad.tick === null || !this.legal(pad.tick)) return;
    this.put(placeNote(this.chart, freshNote('swipe', pad.tick, pad.lane, 0, dir)));
  }

  /** A pad let go. Kept down for a beat or more, the note it played in becomes a hold. */
  private lift(lane: number): void {
    const from = this.down4[lane];
    this.down4[lane] = null;
    if (from === null || from === undefined || !this.playing) return;
    const hold = snapTo(timeTick(this.song, this.deps.songTime() + this.deps.late()), this.grid) - from;
    if (hold >= TICKS) this.put(setHold(this.chart, from, lane, hold));
  }

  /** Ends a stretch, as one step to undo. */
  private endPull(): void {
    const pull = this.pull;
    this.pull = null;
    if (!pull || pull.before === this.chart) return;
    const after = this.chart;
    this.chart = pull.before;
    this.change(after);
  }

  // ---- playing -----------------------------------------------------------------------------

  private start(): void {
    this.deps.unlock();
    if (this.at > this.song.duration - 1) this.at = 0;
    this.playing = true;
    this.glide = 0;
    this.lastTick = timeTick(this.song, this.at) - 0.01;
    this.deps.play(this.at, this.speed);
    this.sync();
  }

  private stop(): void {
    if (!this.playing) return;
    this.down4.fill(null);
    this.playing = false;
    this.at = Math.min(this.song.duration, this.deps.songTime());
    this.deps.stop();
    this.at = Math.max(0, tickTime(this.song, snapTo(timeTick(this.song, this.at), this.grid)));
    this.sync();
  }

  private seek(time: number): void {
    const at = Math.max(0, Math.min(this.song.duration - 0.05, time));
    if (this.playing) {
      this.at = at;
      this.lastTick = timeTick(this.song, at) - 0.01;
      this.deps.play(at, this.speed);
    } else this.at = at;
    this.queue();
  }

  // ---- drawing -----------------------------------------------------------------------------

  private get perSec(): number {
    // About two bars on screen, whatever the tempo.
    return ((this.h * this.song.bpm) / 60 / 7.5) * this.zoom;
  }
  private get line(): number {
    return this.h - 46;
  }
  private get laneW(): number {
    return (this.w - MAP_W - 34) / 4;
  }
  private y(tick: number): number {
    return this.line - (tickTime(this.song, tick) - this.at) * this.perSec;
  }

  private fit(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = this.canvas.clientWidth;
    this.h = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  private queue(): void {
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  }

  private frame = (): void => {
    this.raf = 0;
    if (this.playing) {
      this.at = this.deps.songTime();
      const tick = timeTick(this.song, this.at);
      // Each note clicks as it crosses the line. A jump back or a long pause never fires a burst.
      if (tick - this.lastTick < TICKS && tick > this.lastTick) {
        for (const note of this.chart) {
          if (note[0] > tick) break;
          for (const [t, lane] of beads(note)) {
            if (t > tick || t <= this.lastTick) continue;
            this.sound([t, lane, isFlick(note[2]) ? note[2] : undefined]);
            for (const l of note[2] === 'slam' ? [0, 1, 2, 3] : [lane]) this.flash[l] = performance.now();
          }
        }
      }
      this.lastTick = tick;
      if (this.at >= this.song.duration - 0.1) this.stop();
    } else if (Math.abs(this.glide) > 0.02) {
      this.at = Math.max(0, Math.min(this.song.duration, this.at + this.glide / 60));
      this.glide *= 0.93;
    }
    this.draw();
    const now = performance.now();
    if (this.playing || Math.abs(this.glide) > 0.02 || this.flash.some((f) => now - f < 220)) this.queue();
  };

  private draw(): void {
    const { ctx, w, h, song } = this;
    if (!w || !h) return;
    const colors = this.deps.lanes();
    const x0 = 34;
    const lw = this.laneW;
    const right = x0 + lw * 4;
    ctx.fillStyle = '#0a0716';
    ctx.fillRect(0, 0, w, h);
    colors.forEach((c, i) => {
      ctx.globalAlpha = i % 2 ? 0.05 : 0.09;
      ctx.fillStyle = c;
      ctx.fillRect(x0 + i * lw, 0, lw, h);
    });
    ctx.globalAlpha = 1;

    const top = timeTick(song, this.at + this.line / this.perSec);
    const bottom = timeTick(song, this.at - (h - this.line) / this.perSec);
    ctx.font = '600 11px Inter, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    const rows = this.grid;
    for (let t = Math.ceil(bottom / rows) * rows; t <= top; t += rows) {
      const time = tickTime(song, t);
      if (time < 0 || time > song.duration) continue;
      const y = Math.round(this.y(t)) + 0.5;
      const bar = t % (TICKS * 4) === 0;
      const beat = t % TICKS === 0;
      ctx.strokeStyle = bar ? '#ffffffb8' : beat ? '#ffffff52' : '#ffffff1c';
      ctx.lineWidth = bar ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(right, y);
      ctx.stroke();
      if (bar) {
        ctx.fillStyle = '#e6e0f5';
        ctx.fillText(String(Math.round(t / (TICKS * 4)) + 1), x0 - 13, y);
      }
    }

    // What the music does: kick, snare and hat found in the song, as marks beside the lanes.
    const from = tickTime(song, bottom);
    const to = tickTime(song, top);
    for (const [time, kind, strong] of song.hits) {
      if (time < from) continue;
      if (time > to) break;
      const mark = MARKS[kind];
      if (!mark) continue;
      ctx.fillStyle = mark[1];
      ctx.globalAlpha = strong ? 1 : 0.45;
      const y = this.line - (time - this.at) * this.perSec;
      ctx.fillRect(x0 - 11 + kind * 3.5, y - (strong ? 4 : 2), 3.5, strong ? 8 : 4);
    }
    ctx.globalAlpha = 1;

    const nh = Math.max(9, Math.min(24, (this.perSec * 60) / song.bpm / Math.max(2, this.snap) - 3));
    const now = performance.now();
    if (this.hover && !this.playing) {
      const [tick, lane] = this.hover;
      ctx.globalAlpha = 0.35;
      this.note(noteAt(this.chart, tick, lane) ?? freshNote(this.tool, tick, lane, this.runStep), x0, lw, nh, colors);
      ctx.globalAlpha = 1;
    }
    for (const [tick, lane, hold] of this.chart) {
      if (typeof hold !== 'number' || tick + hold < bottom) continue;
      if (tick > top) break;
      const y = this.y(tick + hold);
      const x = x0 + lane * lw + lw * 0.3;
      ctx.fillStyle = colors[lane];
      ctx.globalAlpha = 0.5;
      ctx.fillRect(x, y, lw * 0.4, this.y(tick) - y);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff';
      ctx.fillRect(x0 + lane * lw + lw * 0.18, y - 2, lw * 0.64, 4);
    }
    for (const note of this.chart) {
      if (lastTick(note) < bottom - TICKS) continue;
      if (note[0] > top + TICKS) break;
      this.note(note, x0, lw, nh, colors);
    }

    for (let i = 0; i < 4; i++) {
      const lit = Math.max(0, 1 - (now - this.flash[i]) / 220);
      if (!lit) continue;
      ctx.globalAlpha = lit * 0.45;
      ctx.fillStyle = colors[i];
      ctx.fillRect(x0 + i * lw, this.line - 26, lw, 52);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffe56b';
    ctx.fillRect(x0 - 6, this.line - 1.5, right - x0 + 12, 3);

    // The whole song on the right: how busy each moment is, and where the board is looking.
    const mx = w - MAP_W + 6;
    const mw = MAP_W - 8;
    ctx.fillStyle = '#ffffff12';
    ctx.fillRect(mx, 0, mw, h);
    const cells = Math.max(20, Math.floor(h / 4));
    const busy = new Uint16Array(cells);
    for (const note of this.chart) for (const [tick] of beads(note)) busy[Math.max(0, Math.min(cells - 1, Math.floor((tickTime(song, tick) / song.duration) * cells)))] += 1;
    const most = Math.max(4, ...busy);
    ctx.fillStyle = '#2ee9ff';
    busy.forEach((n, i) => { if (n) ctx.fillRect(mx, h - ((i + 1) / cells) * h, (mw * n) / most, h / cells - 1); });
    ctx.fillStyle = '#ffe56b';
    ctx.fillRect(mx - 4, h - (this.at / song.duration) * h - 1.5, mw + 6, 3);

    this.root.querySelector('#ed-time')!.textContent = `${Math.floor(this.at / 60)}:${(this.at % 60).toFixed(1).padStart(4, '0')}, bar ${Math.max(1, Math.floor(timeTick(song, this.at) / (TICKS * 4) + 0.001) + 1)}`;
  }

  /** A note, with arrows on the moves that show the way to go. */
  private note(note: DrawnNote, x0: number, lw: number, h: number, colors: readonly string[]): void {
    const { ctx } = this;
    const [tick, lane, extra] = note;
    const mid = (l: number): number => x0 + (l + 0.5) * lw;
    const y = this.y(tick);
    if (extra === 'slam') {
      const fill = ctx.createLinearGradient(mid(0), 0, mid(3), 0);
      colors.forEach((c, i) => fill.addColorStop(i / 3, c));
      this.bar(x0, y, lw * 4, h, fill);
      for (let l = 0; l < 4; l++) this.arrow(mid(l), y, 'slam', lw);
      return;
    }
    if (isGlide(extra)) {
      const run = beads(note);
      const [endTick, endLane] = run[run.length - 1]!;
      const fill = ctx.createLinearGradient(mid(lane), 0, mid(endLane), 0);
      run.forEach(([, l], i) => fill.addColorStop(i / (run.length - 1), colors[l]));
      ctx.lineCap = 'round';
      for (const [width, style] of [[h * 0.5 + 5, '#ffffff'], [h * 0.5 + 1, fill]] as const) {
        ctx.strokeStyle = style;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(mid(lane), y);
        ctx.lineTo(mid(endLane), this.y(endTick));
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
      run.forEach(([t, l], i) => {
        const w = i ? lw * 0.5 : lw * 0.8;
        this.bar(mid(l) - w / 2, this.y(t), w, h, colors[l]);
        this.arrow(mid(l), this.y(t), extra.to > lane ? 'right' : 'left', lw * (i ? 0.7 : 1));
      });
      return;
    }
    this.bar(x0 + lane * lw, y, lw, h, colors[lane]);
    if (isFlick(extra)) this.arrow(mid(lane), y, extra, lw);
    else {
      ctx.fillStyle = '#ffffffb0';
      ctx.fillRect(x0 + lane * lw + 12, y - 1, lw - 24, 2);
    }
  }

  private bar(x: number, y: number, w: number, h: number, fill: string | CanvasGradient): void {
    const { ctx } = this;
    ctx.beginPath();
    ctx.roundRect(x + 4, y - h / 2, w - 8, h, Math.min(8, h / 2));
    ctx.fillStyle = fill;
    ctx.fill();
  }

  /** Two arrowheads, dark under white so they read on every lane colour and past the note's edge. */
  private arrow(x: number, y: number, flick: Flick, lw: number): void {
    const { ctx } = this;
    const [dx, dy] = FLICK_VECTOR[flick];
    const size = Math.min(9, lw * 0.14);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const at of [-size * 0.1, size]) {
      const tx = x + dx * at;
      const ty = y + dy * at;
      ctx.moveTo(tx - dx * size - dy * size, ty - dy * size + dx * size);
      ctx.lineTo(tx, ty);
      ctx.lineTo(tx - dx * size + dy * size, ty - dy * size - dx * size);
    }
    for (const [width, style] of [[6, '#120c24'], [2.6, '#ffffff']] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = style;
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
  }

  /** Buttons and labels. */
  private sync(): void {
    const set = (sel: string, run: (el: HTMLButtonElement) => void): void => this.root.querySelectorAll<HTMLButtonElement>(sel).forEach(run);
    set('[data-ed="level"]', (el) => el.setAttribute('aria-pressed', String(el.dataset.level === this.level)));
    set('[data-ed="play"]', (el) => { el.textContent = this.playing ? 'Stop' : 'Play'; });
    set('[data-ed="tool"]', (el) => el.setAttribute('aria-pressed', String(el.dataset.tool === this.tool)));
    set('[data-ed="undo"]', (el) => { el.disabled = !this.undo.length; });
    set('[data-ed="redo"]', (el) => { el.disabled = !this.redo.length; });
    set('[data-ed="speed"]', (el) => { el.textContent = `${this.speed}×`; });
    set('[data-ed="clear"]', (el) => { el.textContent = 'Clear this level'; });
    set('[data-ed="auto"]', (el) => { el.disabled = !this.own; });
    this.sure = false;
    this.root.querySelector('#ed-count')!.textContent = `${countNotes(this.chart)} notes${this.own ? '' : ', made by Fourbeat'}`;
    this.root.querySelector('#ed-copy')!.innerHTML = `<option value="">Choose</option>${LEVELS.filter((l) => l !== this.level).map((l) => `<option value="${l}">${DIFFICULTY_NAME[l]}</option>`).join('')}`;
    const keys = this.deps.keys();
    const colors = this.deps.lanes();
    this.root.querySelectorAll<HTMLElement>('.ed-pads button').forEach((el, i) => {
      el.style.setProperty('--c', colors[i]);
      el.querySelector('small')!.textContent = keys[i].toUpperCase();
    });
    this.queue();
  }

  // ---- input -------------------------------------------------------------------------------

  private spot(event: PointerEvent): [number, number] | null {
    const r = this.canvas.getBoundingClientRect();
    const lane = Math.floor((event.clientX - r.left - 34) / this.laneW);
    if (lane < 0 || lane > 3) return null;
    const tick = timeTick(this.song, this.at + (this.line - (event.clientY - r.top)) / this.perSec);
    // A tap on a note picks that note, even one that sits between the lines of the current snap.
    const reach = Math.max(this.grid / 2, (12 / this.perSec) * (this.song.bpm / 60) * TICKS);
    let near: number | null = null;
    for (const n of this.chart) for (const [t, l] of beads(n)) {
      if ((l === lane || n[2] === 'slam') && Math.abs(t - tick) <= reach && (near === null || Math.abs(t - tick) < Math.abs(near - tick))) near = t;
    }
    const snapped = snapTo(tick, this.grid);
    if (near !== null && Math.abs(near - tick) <= Math.abs(snapped - tick) + 0.5) return [near, lane];
    return [snapped, lane];
  }

  /** What a sideways drag from the note at `pull` makes of it, with the finger at `x`. */
  private aimed({ tick, lane, before }: NonNullable<ChartEditor['pull']>, x: number, dx: number): DrawnNote[] {
    const on = noteAt(before, tick, lane);
    const [at, from] = on && on[2] !== 'slam' ? on : [tick, lane];
    let aim: Flick | number = dx < 0 ? 'left' : 'right';
    if (this.tool === 'glide') {
      const r = this.canvas.getBoundingClientRect();
      aim = Math.max(0, Math.min(3, Math.floor((x - r.left - 34) / this.laneW)));
      if (aim === from) aim = from + (dx < 0 ? -1 : 1);
      if (aim < 0 || aim > 3) return before;
    }
    const note = freshNote(this.tool, at, from, this.runStep, aim);
    return this.fits(note) ? placeNote(on ? before.filter((n) => n !== on) : before, note) : before;
  }

  private mapSeek(event: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect();
    this.seek((1 - (event.clientY - r.top) / r.height) * this.song.duration);
  }

  private down = (event: PointerEvent): void => {
    if (event.button > 0 || this.touch) return;
    this.closeMore();
    this.say('');
    const r = this.canvas.getBoundingClientRect();
    const map = event.clientX - r.left > this.w - MAP_W - 2;
    this.canvas.setPointerCapture(event.pointerId);
    this.touch = { id: event.pointerId, x: event.clientX, y: event.clientY, at: this.at, moved: map, map, lastY: event.clientY, lastT: performance.now() };
    this.glide = 0;
    if (map) this.mapSeek(event);
    else if (this.tool !== 'tap' && this.tool !== 'slam' && !this.playing) {
      const spot = this.spot(event);
      if (spot) this.pull = { tick: spot[0], lane: spot[1], before: this.chart };
    }
  };

  private move = (event: PointerEvent): void => {
    const t = this.touch;
    if (!t) {
      if (event.pointerType === 'mouse') {
        const spot = this.spot(event);
        if (spot?.[0] !== this.hover?.[0] || spot?.[1] !== this.hover?.[1]) { this.hover = spot; this.queue(); }
      }
      return;
    }
    if (event.pointerId !== t.id) return;
    if (t.map) { this.mapSeek(event); return; }
    const dy = event.clientY - t.y;
    const dx = event.clientX - t.x;
    if (this.pull && this.tool !== 'hold') {
      if (!t.moved && Math.hypot(dx, dy) < TAP_PX) return;
      if (t.moved || Math.abs(dx) > Math.abs(dy)) {
        t.moved = true;
        this.chart = this.aimed(this.pull, event.clientX, dx);
        this.queue();
        return;
      }
      this.pull = null; // up or down scrolls
    }
    if (this.pull) {
      if (!t.moved && Math.abs(dy) < TAP_PX) return;
      t.moved = true;
      const { before } = this.pull;
      const on = noteAt(before, this.pull.tick, this.pull.lane);
      const [tick, lane] = on ?? [this.pull.tick, this.pull.lane];
      if (!this.legal(tick)) return;
      const r = this.canvas.getBoundingClientRect();
      const end = snapTo(timeTick(this.song, this.at + (this.line - (event.clientY - r.top)) / this.perSec), this.grid);
      const base = on ? before : placeNote(before, [tick, lane]);
      this.chart = setHold(base, tick, lane, this.legal(end) ? end - tick : 0);
      this.queue();
      return;
    }
    if (!t.moved && Math.hypot(dy, dx) < TAP_PX) return;
    if (!t.moved) { t.moved = true; this.stop(); t.at = this.at; t.y = event.clientY; return; }
    const now = performance.now();
    this.glide = ((event.clientY - t.lastY) / this.perSec / Math.max(4, now - t.lastT)) * 1000;
    t.lastY = event.clientY;
    t.lastT = now;
    this.at = Math.max(0, Math.min(this.song.duration, t.at + dy / this.perSec));
    this.draw();
  };

  private up = (event: PointerEvent): void => {
    const t = this.touch;
    if (!t || event.pointerId !== t.id) return;
    this.touch = null;
    if (this.pull && t.moved) { this.endPull(); return; }
    this.pull = null;
    if (!t.moved) {
      this.glide = 0;
      this.deps.unlock();
      const spot = this.spot(event);
      if (spot) this.use(spot[0], spot[1]);
      return;
    }
    if (performance.now() - t.lastT > 80) this.glide = 0;
    this.queue();
  };

  private wheel = (event: WheelEvent): void => {
    event.preventDefault();
    if (event.ctrlKey) { this.scale(event.deltaY < 0 ? 1.12 : 0.89); return; }
    const px = event.deltaMode === 1 ? event.deltaY * 30 : event.deltaY;
    this.seek((this.playing ? this.deps.songTime() : this.at) - px / this.perSec);
  };

  private scale(by: number): void {
    this.zoom = Math.max(0.4, Math.min(4, this.zoom * by));
    this.queue();
  }

  private pick(tool: Tool): void {
    this.endPull();
    this.tool = tool;
    this.say(TOOL_HINT[tool]);
    this.sync();
  }

  /** A line of help over the board, until the board is touched or it has had time to be read. */
  private say(text: string): void {
    const el = this.root.querySelector<HTMLElement>('#ed-hint')!;
    clearTimeout(this.hint);
    el.textContent = text;
    el.hidden = !text;
    if (text) this.hint = window.setTimeout(() => this.say(''), 7000);
  }

  private closeMore(): boolean {
    const more = this.root.querySelector<HTMLElement>('#ed-more')!;
    if (more.hidden) return false;
    more.hidden = true;
    this.root.querySelector('[data-ed="more"]')!.setAttribute('aria-expanded', 'false');
    return true;
  }

  private onChange = (event: Event): void => {
    const el = event.target as HTMLSelectElement;
    if (el.id === 'ed-snap') { this.snap = Number(el.value); this.queue(); }
    if (el.id === 'ed-copy' && el.value) {
      const from = el.value as Difficulty;
      this.change([...(this.song.charts?.[from] ?? this.made(from))]);
      this.closeMore();
    }
    el.blur();
  };

  private onClick = (event: Event): void => {
    const btn = (event.target as Element).closest<HTMLButtonElement>('[data-ed]');
    if (!btn) return;
    btn.blur();
    switch (btn.dataset.ed) {
      case 'back': this.deps.back(); return;
      case 'level': this.stop(); this.load(btn.dataset.level as Difficulty); return;
      case 'test': { this.stop(); this.deps.test(this.level, this.at); return; }
      case 'play': if (this.playing) this.stop(); else this.start(); return;
      case 'undo': this.step(this.undo, this.redo); return;
      case 'redo': this.step(this.redo, this.undo); return;
      case 'speed':
        this.speed = SPEEDS[(SPEEDS.indexOf(this.speed) + 1) % SPEEDS.length];
        if (this.playing) this.seek(this.deps.songTime());
        this.sync();
        return;
      case 'tool': this.pick(btn.dataset.tool as Tool); return;
      case 'more': {
        if (this.closeMore()) return;
        this.root.querySelector<HTMLElement>('#ed-more')!.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        return;
      }
      case 'closer': this.scale(1.35); return;
      case 'wider': this.scale(1 / 1.35); return;
      case 'repeat': {
        // Fills the bar on the line from the one before it, then moves on, so tapping again keeps the pattern going.
        const bar = Math.floor(timeTick(this.song, this.at) / (TICKS * 4) + 0.001);
        if (bar < 1) return;
        this.change(repeatBar(this.chart, bar));
        this.seek(tickTime(this.song, (bar + 1) * TICKS * 4));
        return;
      }
      case 'clear':
        if (!this.sure) { btn.textContent = 'Tap again to clear it'; this.sure = true; return; }
        this.change([]);
        this.closeMore();
        return;
      case 'auto':
        this.undo.push(this.chart);
        this.redo = [];
        this.put(this.made(this.level), false);
        this.closeMore();
        return;
      case 'share': this.closeMore(); this.deps.share(); return;
    }
  };

  private onKey = (event: KeyboardEvent): void => {
    if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement) return;
    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey) {
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      if (key === 'y' || event.shiftKey) this.step(this.redo, this.undo);
      else this.step(this.undo, this.redo);
      return;
    }
    const lane = this.deps.keys().findIndex((k) => k.toLowerCase() === key);
    const step = (60 / this.song.bpm) * (key === 'pageup' || key === 'pagedown' ? 4 : 1 / this.snap);
    if (lane >= 0) { if (!event.repeat) this.hit(lane); }
    else if (TOOLS[Number(key) - 1]) this.pick(TOOLS[Number(key) - 1]!);
    else if (key === ' ') { if (!event.repeat) { if (this.playing) this.stop(); else this.start(); } }
    else if (key === 'arrowup' || key === 'arrowright' || key === 'pageup') this.seek(this.near() + step);
    else if (key === 'arrowdown' || key === 'arrowleft' || key === 'pagedown') this.seek(this.near() - step);
    else if (key === 'home') this.seek(0);
    else return;
    event.preventDefault();
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    const lane = this.deps.keys().findIndex((k) => k.toLowerCase() === event.key.toLowerCase());
    if (lane >= 0) this.lift(lane);
  };

  private near(): number {
    return this.playing ? this.deps.songTime() : tickTime(this.song, snapTo(timeTick(this.song, this.at), this.grid));
  }

  /** Escape closes the extra panel first. */
  escape(): boolean {
    return this.closeMore();
  }
}
