/**
 * Gameplay clip recording (review build).
 *
 * Off by default. Nothing here creates a MediaRecorder, calls captureStream, or adds audio nodes
 * until the player turns "Record Gameplay Clips" on AND presses the Record button.
 *
 * Picture: the page composites the visible game layers into an offscreen canvas while recording:
 * the #game stage canvas, the desktop side layer (#vf-side-layer), the combo cut-in canvas, and the
 * DOM text that sits over the stage (countdown, judgement, floating combo, timing tag, duo banner)
 * plus the score / combo / accuracy HUD. Touch pads, buttons, and menus are not drawn.
 * Sound: a copy of the engine master bus (built-in song, synth music, hitsounds) and of the voice bus
 * (countdown, name callouts, character lines). YouTube and SoundCloud play inside cross-origin
 * iframes, so their song audio cannot be read by the page.
 */
import type { SynthEngine } from '../sound/audio';
import type { VoiceBarks } from '../sound/barks';

export interface ClipRecorderDeps {
  engine: SynthEngine;
  barks: VoiceBarks;
  /** Current run status: idle | playing | paused | results. */
  status: () => string;
  /** Current song source: synth (built-in) | youtube | soundcloud. */
  mode: () => string;
}

export interface ClipSupport {
  mediaRecorder: boolean;
  canvasCapture: boolean;
  audioStreamDestination: boolean;
  mimeType: string | null;
}

export interface ClipResult {
  fileName: string;
  mimeType: string;
  bytes: number;
  durationMs: number;
  audioIncluded: boolean;
  audioNote: string;
  mode: string;
}

const MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
];

export function detectClipSupport(): ClipSupport {
  const mediaRecorder = typeof MediaRecorder !== 'undefined';
  const canvasCapture =
    typeof HTMLCanvasElement !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function';
  let audioStreamDestination = false;
  try {
    const Ctor =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    audioStreamDestination = Boolean(Ctor && Ctor.prototype && 'createMediaStreamDestination' in Ctor.prototype);
  } catch {
    audioStreamDestination = false;
  }
  let mimeType: string | null = null;
  if (mediaRecorder) {
    // iPhone Photos and most apps there cannot open WebM, which newer Safari also offers.
    const apple = /apple/i.test(navigator.vendor ?? '');
    const candidates = apple ? [...MIME_CANDIDATES].sort((a, b) => Number(b.includes('mp4')) - Number(a.includes('mp4'))) : MIME_CANDIDATES;
    for (const m of candidates) {
      try {
        if (MediaRecorder.isTypeSupported(m)) {
          mimeType = m;
          break;
        }
      } catch {
        /* ignore */
      }
    }
  }
  return { mediaRecorder, canvasCapture, audioStreamDestination, mimeType };
}

function extFor(mime: string): string {
  return /mp4/i.test(mime) ? 'mp4' : 'webm';
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

export class ClipRecorder {
  private enabled = false;
  private recording = false;
  private toggleBtn: HTMLButtonElement;
  private noteEl: HTMLElement;
  private recBtn: HTMLButtonElement;
  private statusEl: HTMLElement;
  private canvas: HTMLCanvasElement | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private raf = 0;
  private startedAt = 0;
  private recordMode = 'synth';
  private mix: MediaStreamAudioDestinationNode | null = null;
  private audioIncluded = false;
  private streams: MediaStream[] = [];
  private lastResult: ClipResult | null = null;
  private lastBlob: Blob | null = null;
  private counters = { recorders: 0, captures: 0, audioTaps: 0 };
  private poll = 0;
  private uiPoll = 0;

  constructor(private deps: ClipRecorderDeps) {
    this.toggleBtn = document.getElementById('vis-record-clips') as HTMLButtonElement;
    this.noteEl = document.getElementById('vis-record-note') as HTMLElement;
    this.recBtn = document.createElement('button');
    this.recBtn.id = 'clip-record-btn';
    this.recBtn.type = 'button';
    this.recBtn.className = 'clip-record-btn';
    this.recBtn.hidden = true;
    this.recBtn.textContent = '● Record';
    this.statusEl = document.createElement('div');
    this.statusEl.id = 'clip-record-status';
    this.statusEl.className = 'clip-record-status';
    this.statusEl.setAttribute('role', 'status');
    this.statusEl.hidden = true;
    document.body.appendChild(this.recBtn);
    document.body.appendChild(this.statusEl);

    this.toggleBtn?.addEventListener('click', () => this.setEnabled(!this.enabled));
    this.recBtn.addEventListener('click', () => {
      if (this.recording) this.stop('button');
      else this.start();
    });
    this.syncUi();
  }

  support(): ClipSupport {
    return detectClipSupport();
  }

  report() {
    return {
      enabled: this.enabled,
      recording: this.recording,
      support: this.support(),
      counters: { ...this.counters },
      lastResult: this.lastResult,
      buttonVisible: !this.recBtn.hidden,
      statusText: this.statusEl.hidden ? '' : this.statusEl.textContent,
    };
  }

  /** Test helper: the last exported clip. */
  lastClip(): Blob | null {
    return this.lastBlob;
  }

  setEnabled(on: boolean): void {
    if (!on && this.recording) this.stop('disabled');
    this.enabled = on;
    // The Record button follows the run status (shown only during play/pause), so poll cheaply while enabled.
    window.clearInterval(this.uiPoll);
    if (on) this.uiPoll = window.setInterval(() => this.syncUi(), 300);
    this.syncUi();
    if (on) {
      const s = this.support();
      if (!s.mediaRecorder || !s.canvasCapture) {
        this.noteEl.textContent = 'This browser cannot record clips (MediaRecorder or canvas capture is missing).';
      }
    }
  }

  private syncUi(): void {
    if (this.toggleBtn) {
      this.toggleBtn.setAttribute('aria-checked', String(this.enabled));
      this.toggleBtn.classList.toggle('on', this.enabled);
    }
    const inRun = ['playing', 'paused'].includes(this.deps.status());
    this.recBtn.hidden = !(this.enabled && (inRun || this.recording));
    this.recBtn.textContent = this.recording ? '■ Stop & Save' : '● Record';
    this.recBtn.classList.toggle('is-recording', this.recording);
    this.recBtn.setAttribute('aria-label', this.recording ? 'Stop recording and save clip' : 'Start recording a clip');
  }

  private say(text: string, ms = 6000): void {
    this.statusEl.textContent = text;
    this.statusEl.hidden = false;
    window.clearTimeout((this.statusEl as unknown as { _t?: number })._t);
    (this.statusEl as unknown as { _t?: number })._t = window.setTimeout(() => {
      this.statusEl.hidden = true;
    }, ms);
  }

  start(): boolean {
    if (!this.enabled || this.recording) return false;
    const s = this.support();
    if (!s.mediaRecorder || !s.canvasCapture) {
      this.say('Recording is not supported in this browser.');
      return false;
    }
    try {
      const canvas = document.createElement('canvas');
      this.canvas = canvas;
      this.ctx2d = canvas.getContext('2d');
      this.fitCanvas();
      this.drawFrame();
      const videoStream = canvas.captureStream(30);
      this.counters.captures += 1;
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      this.streams = [videoStream];

      // Audio: only built here, while recording.
      this.audioIncluded = false;
      const engineCtx = this.deps.engine.clipContext();
      if (engineCtx && typeof engineCtx.createMediaStreamDestination === 'function') {
        try {
          const mix = engineCtx.createMediaStreamDestination();
          this.mix = mix;
          this.deps.engine.attachClipTap(mix);
          this.deps.barks.attachClipTap(engineCtx, mix);
          this.counters.audioTaps += 1;
          for (const t of mix.stream.getAudioTracks()) tracks.push(t);
          this.streams.push(mix.stream);
          this.audioIncluded = tracks.length > videoStream.getVideoTracks().length;
        } catch {
          this.mix = null;
        }
      }
      this.recordMode = this.deps.mode();
      const out = new MediaStream(tracks);
      const recorder = s.mimeType ? new MediaRecorder(out, { mimeType: s.mimeType, videoBitsPerSecond: 6_000_000 }) : new MediaRecorder(out);
      this.counters.recorders += 1;
      this.chunks = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this.chunks.push(e.data);
      };
      recorder.onstop = () => this.finish(recorder);
      recorder.start(1000);
      this.recorder = recorder;
      this.recording = true;
      this.startedAt = performance.now();
      const loop = () => {
        if (!this.recording) return;
        this.drawFrame();
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
      this.poll = window.setInterval(() => {
        if (!this.recording) return;
        this.deps.engine.refreshClipTap();
        const engineCtx2 = this.deps.engine.clipContext();
        if (this.mix && engineCtx2 && !this.deps.barks.clipTapActive()) this.deps.barks.attachClipTap(engineCtx2, this.mix);
        const st = this.deps.status();
        if (st === 'results' || st === 'idle') this.stop('song-ended');
        else this.syncUi();
      }, 250);
      this.syncUi();
      this.say('Recording clip…', 2500);
      return true;
    } catch (err) {
      this.cleanup();
      this.say('Could not start recording: ' + String((err as Error)?.message || err));
      return false;
    }
  }

  stop(_reason: string): void {
    if (!this.recording || !this.recorder) return;
    this.recording = false;
    cancelAnimationFrame(this.raf);
    window.clearInterval(this.poll);
    this.deps.engine.detachClipTap();
    this.deps.barks.detachClipTap();
    try {
      if (this.recorder.state !== 'inactive') this.recorder.stop();
    } catch {
      this.finish(this.recorder);
    }
    this.syncUi();
  }

  private finish(recorder: MediaRecorder): void {
    const durationMs = Math.round(performance.now() - this.startedAt);
    const mimeType = recorder.mimeType || this.chunks[0]?.type || 'video/webm';
    const blob = new Blob(this.chunks, { type: mimeType });
    this.chunks = [];
    const fileName = `fourbeat-clip-${stamp()}.${extFor(mimeType)}`;
    this.lastBlob = blob;
    const mode = this.recordMode;
    const audioNote =
      mode === 'synth'
        ? 'Built-in song, hitsounds, and voices where the browser allows.'
        : `${mode === 'youtube' ? 'YouTube' : 'SoundCloud'} song audio plays in a cross-origin iframe and is not in the clip; hitsounds and voices are.`;
    this.lastResult = { fileName, mimeType, bytes: blob.size, durationMs, audioIncluded: this.audioIncluded, audioNote, mode };
    if (blob.size > 0) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      this.say(`Clip saved: ${fileName} (${(blob.size / 1048576).toFixed(1)} MB)`, 8000);
    } else {
      this.say('Recording stopped, but the clip was empty.');
    }
    this.cleanup();
    this.recorder = null;
    this.syncUi();
  }

  private cleanup(): void {
    this.recording = false;
    cancelAnimationFrame(this.raf);
    window.clearInterval(this.poll);
    for (const s of this.streams) for (const t of s.getTracks()) t.stop();
    this.streams = [];
    this.mix = null;
    this.canvas = null;
    this.ctx2d = null;
  }

  private fitCanvas(): void {
    const canvas = this.canvas;
    if (!canvas) return;
    const scale = Math.min(1, 1280 / Math.max(1, window.innerWidth));
    const w = Math.max(2, Math.round(window.innerWidth * scale)) & ~1;
    const h = Math.max(2, Math.round(window.innerHeight * scale)) & ~1;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  private drawFrame(): void {
    const canvas = this.canvas;
    const g = this.ctx2d;
    if (!canvas || !g) return;
    this.fitCanvas();
    const k = canvas.width / Math.max(1, window.innerWidth);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = '#07050d';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.setTransform(k, 0, 0, k, 0, 0);

    const drawCanvas = (el: HTMLCanvasElement | null) => {
      if (!el || !el.width || !el.height) return;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') return;
      const op = Number(cs.opacity);
      if (!(op > 0)) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      g.globalAlpha = op;
      try {
        g.drawImage(el, r.left, r.top, r.width, r.height);
      } catch {
        /* ignore */
      }
      g.globalAlpha = 1;
    };
    drawCanvas(document.getElementById('game') as HTMLCanvasElement | null);
    drawCanvas(document.getElementById('vf-side-layer') as HTMLCanvasElement | null);
    drawCanvas(document.getElementById('combo-cutin-canvas') as HTMLCanvasElement | null);

    // DOM text over the stage and the HUD.
    for (const id of ['float-combo', 'count', 'judge', 'timing-tag']) this.drawText(g, document.getElementById(id));
    const banner = document.getElementById('duo-link-banner');
    if (banner && !banner.hidden) for (const child of Array.from(banner.children)) this.drawText(g, child as HTMLElement);
    const hud = document.getElementById('hud');
    if (hud && getComputedStyle(hud).display !== 'none') {
      for (const b of Array.from(hud.querySelectorAll<HTMLElement>('b, span'))) {
        if (b.closest('[hidden]')) continue;
        this.drawText(g, b);
      }
    }
  }

  private drawText(g: CanvasRenderingContext2D, el: HTMLElement | null): void {
    if (!el || el.hidden) return;
    const text = (el.textContent || '').trim();
    if (!text) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    let op = Number(cs.opacity);
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) op *= Number(getComputedStyle(p).opacity);
    if (!(op > 0.01)) return;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const size = parseFloat(cs.fontSize) || 16;
    g.save();
    g.globalAlpha = op;
    g.font = `${cs.fontStyle} ${cs.fontWeight} ${size}px ${cs.fontFamily}`;
    g.fillStyle = cs.color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const upper = cs.textTransform === 'uppercase' ? text.toUpperCase() : text;
    g.fillText(upper, r.left + r.width / 2, r.top + r.height / 2);
    g.restore();
  }
}
