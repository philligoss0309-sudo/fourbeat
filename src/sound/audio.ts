import { hasFullKit } from '../dancers/characters';
import type { CharacterId } from '../dancers/characters';
import { EffectSounds, TIMED_SOUNDS, type EffectSound } from '../effects/sounds';
import type { Flick, MusicEvent } from '../rules/types';
import { SpectrumReader } from './spectrum';
import type { FeelId } from '../stage/feel';
import { HITSOUND_PRESETS, clampVolume, type ChorusPreviewWindow, type HitsoundPreset } from '../versions/v11';
import { CHARACTER_STINGS, clampPracticeRate, type PracticeRate } from '../versions/v12';

/** Semitones a run of swipes climbs through. */
const SWIPE_SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];

function envGain(gain: AudioParam, time: number, peak: number, attack: number, duration: number): void {
  const safePeak = Math.max(0.0002, peak);
  const end = time + Math.max(attack + 0.02, duration);
  gain.setValueAtTime(0.0001, time);
  gain.exponentialRampToValueAtTime(safePeak, time + attack);
  gain.exponentialRampToValueAtTime(0.0001, end);
}

export const MAX_DECODED_SONGS = 2;

/**
 * Procedural drum kit, bass, and lead. Playback is scheduled against
 * AudioContext.currentTime so the note highway can read the same clock.
 */
export class SynthEngine {
  tickEnabled = true;
  bluetoothMute = false;
  hitsoundPreset: HitsoundPreset = 'arcade';
  /** Adds its own layer to hits and misses. 'classic' adds none. */
  feel: FeelId = 'classic';
  /** Muffles the song for a moment. Flat, so silent in the signal, until Heavy uses it. */
  private muffler: BiquadFilterNode | null = null;
  private musicVolume = 85;
  private hitsoundVolume = 80;
  private fileGain: GainNode | null = null;
  private wind: BiquadFilterNode | null = null;
  /** The song the wind-up filter is wired to. */
  private windFor: GainNode | null = null;
  private windAt = 0;
  private previewAudio: HTMLAudioElement | null = null;
  private previewTimer = 0;
  private previewWindow: ChorusPreviewWindow | null = null;
  private previewBuffer: AudioBuffer | null = null;
  ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** Staged visual-feedback: read-only analyser tap on the master bus (never connected onward). */
  private visualTap: AnalyserNode | null = null;
  private drums: GainNode | null = null;
  private music: GainNode | null = null;
  private ticks: GainNode | null = null;
  /** The song passes through here, so a big effect can lean on it for a moment. */
  private song: GainNode | null = null;
  private effects: EffectSounds | null = null;
  private noise: AudioBuffer | null = null;
  private sources = new Set<AudioScheduledSourceNode>();
  private events: MusicEvent[] = [];
  private cursor = 0;
  private startAt = 0;
  private timer = 0;
  private generation = 0;
  private running = false;
  private latched = false;
  private latchTime = 0;
  private gestureUnlocked = false;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private fileSource: AudioBufferSourceNode | null = null;
  private fallback: HTMLAudioElement | null = null;
  /** Between the song and its volume: a low-pass filter and a level, used by pause and resume. */
  private tone: { filter: BiquadFilterNode; level: GainNode } | null = null;
  /** Paused with the song clock held in place, whether the song still sounds or not. */
  private held = false;
  /** Menu music that keeps playing into the countdown. */
  private bed: { source: AudioBufferSourceNode; gain: GainNode } | HTMLAudioElement | null = null;
  private bedTimer = 0;
  /** The bars looping behind a pause, for the lights that follow them. */
  private looping: { at: number; since: number; start: number; end: number } | null = null;
  /** The filter each preview runs through once a screen asks for one. Element sources can't be undone. */
  private readonly rooms = new Map<HTMLAudioElement, BiquadFilterNode>();
  private previewLevel = 1;
  private previewTarget = 1;
  private fileState: 'idle' | 'loading' | 'buffer' | 'element' | 'silent' = 'idle';
  private playbackRate: PracticeRate = 1.0;
  private startOffset = 0;
  private currentFileUrl = '';

  /**
   * Create the context and call resume() in the same turn as a tap.
   * iOS Safari only leaves the suspended state when this runs inside the
   * pointerdown handler, before any await.
   */
  unlock(): void {
    let ctx: AudioContext;
    try {
      ctx = this.ensure();
    } catch {
      return;
    }
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {
        this.gestureUnlocked = false;
      });
    }
    if (this.gestureUnlocked) return;
    this.gestureUnlocked = true;
    try {
      const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      this.gestureUnlocked = false;
    }
  }

  setMusicVolume(pct: number): void {
    this.musicVolume = clampVolume(pct);
    const ratio = this.musicVolume / 100;
    const now = this.ctx?.currentTime ?? 0;
    if (this.music) this.music.gain.setValueAtTime(0.8 * ratio, now);
    if (this.drums) this.drums.gain.setValueAtTime(0.9 * ratio, now);
    if (this.fileGain) this.fileGain.gain.setValueAtTime(0.9 * ratio, now);
    if (this.fallback) this.fallback.volume = ratio;
    if (this.previewAudio && this.previewWindow) {
      this.previewAudio.volume = Math.min(ratio, this.previewAudio.volume);
    }
  }

  setHitsoundVolume(pct: number): void {
    this.hitsoundVolume = clampVolume(pct);
    const ratio = this.hitsoundVolume / 100;
    const now = this.ctx?.currentTime ?? 0;
    if (this.ticks) this.ticks.gain.setValueAtTime(0.95 * ratio, now);
  }

  setBluetoothMute(muted: boolean): void {
    this.bluetoothMute = muted;
  }

  setHitsoundPreset(preset: HitsoundPreset): void {
    this.hitsoundPreset = preset;
  }

  setPlaybackRate(rate: PracticeRate): void {
    const next = clampPracticeRate(rate);
    const prev = this.playbackRate;
    if (next === prev) return;
    const cur = this.running ? this.songTime() : 0;
    this.playbackRate = next;
    if (this.held) return; // paused: the resume starts the song again at the new rate
    if (this.running && this.currentFileUrl) {
      if (this.fileState === 'element' && this.fallback) {
        this.applyElementPitchRate(this.fallback, next);
        if (this.ctx) {
          this.startOffset = cur;
          this.startAt = this.ctx.currentTime;
        }
      } else if (next !== 1.0) {
        // AudioBufferSourceNode shifts pitch; switch to pitch-preserved HTMLAudioElement for Practice Rate.
        this.playFile(this.currentFileUrl, cur);
      }
    }
  }

  private applyElementPitchRate(audio: HTMLAudioElement, rate: number): void {
    const anyAudio = audio as HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean; mozPreservesPitch?: boolean };
    try {
      anyAudio.preservesPitch = true;
      anyAudio.webkitPreservesPitch = true;
      anyAudio.mozPreservesPitch = true;
      audio.playbackRate = rate;
    } catch {
      /* ignore unsupported rate */
    }
  }

  /** A metronome click at a moment of the playing song, for checking that its beat is set right. */
  clickAt(songSec: number, strong: boolean): void {
    if (!this.ctx || !this.running) return;
    this.metronomeAt(Math.max(this.ctx.currentTime, this.ctx.currentTime + songSec - this.songTime()), strong);
  }

  /** Crisp metronome beat for the Guided Offset Wizard (audible even if hitsounds are muted). */
  playMetronomeBeat(downbeat: boolean): void {
    this.metronomeAt(0, downbeat);
  }

  private metronomeAt(at: number, downbeat: boolean): void {
    try {
      const ctx = this.ensure();
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
      const time = Math.max(at, ctx.currentTime);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const hpf = ctx.createBiquadFilter();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(downbeat ? 1320 : 880, time);
      hpf.type = 'highpass';
      hpf.frequency.value = 400;
      const peak = Math.max(0.08, (this.musicVolume / 100) * (downbeat ? 0.28 : 0.18));
      envGain(gain.gain, time, peak, 0.002, 0.045);
      osc.connect(hpf);
      hpf.connect(gain);
      gain.connect(this.master ?? ctx.destination);
      osc.start(time);
      osc.stop(time + 0.06);
    } catch {
      /* ignore in headless contexts */
    }
  }

  /** Song-Select 8-bar Chorus Preview with 0.35s fade-in/out respecting musicVolume. Never throws. */
  startChorusPreview(url: string, win: ChorusPreviewWindow, level = 1, slowIn = false): void {
    this.stopChorusPreview();
    this.previewTarget = level;
    this.previewLevel = slowIn ? 0 : level;
    if (this.musicVolume <= 0) return;
    try {
      const audio = new Audio();
      this.preloadFile(url); // decoded, it can be placed against the count exactly
      void this.buffers.get(url)?.then((buffer) => {
        if (this.previewAudio === audio) this.previewBuffer = buffer;
      });
      audio.preload = 'auto';
      audio.src = url;
      audio.volume = this.musicVolume / 100;
      audio.volume = 0;
      this.previewAudio = audio;
      this.previewWindow = win;

      const seekToStart = () => {
        if (this.previewAudio !== audio) return;
        try {
          audio.currentTime = win.startSec;
        } catch {
          /* ignore if not seekable yet */
        }
      };
      audio.addEventListener('loadedmetadata', seekToStart, { once: true });
      seekToStart();

      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        void p.catch(() => {
          if (this.previewAudio === audio) this.stopChorusPreview();
        });
      }

      const tickFade = () => {
        if (this.previewAudio !== audio || !this.previewWindow) return;
        this.previewLevel += Math.max(-0.03, Math.min(0.03, this.previewTarget - this.previewLevel));
        const maxVol = (this.musicVolume / 100) * this.previewLevel;
        const t = audio.currentTime;
        const { startSec, endSec, fadeSec } = this.previewWindow;
        if (t >= endSec) {
          try {
            audio.currentTime = startSec;
          } catch {
            /* ignore */
          }
          audio.volume = 0;
          return;
        }
        const elapsed = Math.max(0, t - startSec);
        const remaining = Math.max(0, endSec - t);
        let env = 1;
        if (elapsed < fadeSec) env = elapsed / fadeSec;
        else if (remaining < fadeSec) env = remaining / fadeSec;
        audio.volume = Math.max(0, Math.min(1, maxVol * env));
      };
      this.previewTimer = window.setInterval(tickFade, 40);
    } catch {
      this.stopChorusPreview();
    }
  }

  /** Position in the song the chorus preview is playing, or null when nothing is audible yet. */
  previewTime(): number | null {
    const audio = this.previewAudio;
    return audio && !audio.paused && audio.readyState > 2 ? audio.currentTime : null;
  }

  /** Glide the menu music to a new level, such as from under the results to full on the menu. */
  setPreviewLevel(level: number): void {
    this.previewTarget = level;
  }

  /**
   * Hear the preview through a wall: lower Hz, thicker wall. The menu music stays a plain audio
   * element until the first time a screen asks. Without a running audio clock it stays unfiltered.
   */
  setPreviewTone(hz: number): void {
    const audio = this.previewAudio;
    const ctx = this.ctx;
    if (!audio || !ctx || ctx.state !== 'running') return;
    try {
      let filter = this.rooms.get(audio);
      if (!filter) {
        if (hz >= 18000) return;
        filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.Q.value = 0.6;
        filter.frequency.value = 18000;
        ctx.createMediaElementSource(audio).connect(filter);
        filter.connect(ctx.destination);
        this.rooms.set(audio, filter);
      }
      filter.frequency.setTargetAtTime(hz, ctx.currentTime, 0.18);
    } catch {
      /* the plain element keeps playing */
    }
  }

  private discard(audio: HTMLAudioElement): void {
    audio.pause();
    audio.src = '';
    this.rooms.get(audio)?.disconnect();
    this.rooms.delete(audio);
  }

  /** Let the preview fade out by itself while the next sound starts. */
  fadeOutPreview(fade: number): void {
    const audio = this.previewAudio;
    window.clearInterval(this.previewTimer);
    this.previewTimer = 0;
    this.previewAudio = null;
    this.previewWindow = null;
    this.previewBuffer = null;
    if (audio) this.fadeElement(audio, fade);
  }

  /**
   * Hand the menu music to the countdown. It stops looping and, when the song is decoded, moves onto
   * the audio clock so the count and the next song can be placed against it exactly.
   * Returns the position being heard now, or null when nothing is playing.
   */
  carryPreview(): number | null {
    const audio = this.previewAudio;
    const position = this.previewTime();
    const ctx = this.ctx;
    if (!audio || position === null || !ctx || ctx.state !== 'running') return null;
    const buffer = this.previewBuffer;
    const from = this.previewLevel * (this.musicVolume / 100);
    this.endBed(0);
    window.clearInterval(this.previewTimer);
    this.previewTimer = 0;
    this.previewAudio = null;
    this.previewWindow = null;
    this.previewBuffer = null;
    if (!buffer || !this.master) {
      this.bed = audio;
      audio.volume = Math.max(0, Math.min(1, from));
      return position;
    }
    const at = ctx.currentTime + 0.02;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.9 * from, at + 0.05);
    gain.gain.linearRampToValueAtTime(0.9 * (this.musicVolume / 100), at + 0.4);
    source.connect(gain);
    gain.connect(this.master);
    this.master.gain.setValueAtTime(0.85, ctx.currentTime);
    source.start(at, position + 0.02);
    this.bed = { source, gain };
    this.fadeElement(audio, 0.07);
    return position;
  }

  /** The audio clock. Read it once and place everything against that reading. */
  clock(): number {
    return this.ensure().currentTime;
  }

  /** Fade the carried menu music out over `fade` seconds, now or at a moment on clock(). */
  endBed(fade: number, at = 0): void {
    const after = at > 0 ? Math.max(0.001, at - (this.ctx?.currentTime ?? 0)) : 0;
    const bed = this.bed;
    window.clearTimeout(this.bedTimer);
    if (!bed) return;
    if (bed instanceof HTMLAudioElement) {
      const end = () => {
        if (this.bed === bed) this.bed = null;
        this.fadeElement(bed, fade);
      };
      if (after > 0) this.bedTimer = window.setTimeout(end, after * 1000);
      else end();
      return;
    }
    const now = this.ctx?.currentTime ?? 0;
    if (after > 0) {
      bed.gain.gain.setTargetAtTime(0, now + after, Math.max(0.01, fade / 4));
    } else {
      bed.gain.gain.cancelScheduledValues(now);
      bed.gain.gain.setTargetAtTime(0, now, Math.max(0.005, fade / 4));
    }
    try {
      bed.source.stop(now + after + fade + 0.05);
    } catch {
      /* already stopped */
    }
    if (after <= 0) this.bed = null;
  }

  private fadeElement(audio: HTMLAudioElement, fade: number): void {
    const from = audio.volume;
    const began = performance.now();
    const done = () => {
      window.clearInterval(timer);
      this.discard(audio);
    };
    const timer = window.setInterval(() => {
      const left = fade > 0 ? 1 - (performance.now() - began) / (fade * 1000) : 0;
      if (left > 0) audio.volume = from * left;
      else done();
    }, 15);
  }

  /** Resolves once the audio clock is moving again. */
  async wake(): Promise<void> {
    const ctx = this.ensure();
    if (ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), new Promise((done) => setTimeout(done, 400))]);
  }

  /**
   * Pause without silence: the song clock stops, while the last bars keep looping behind a low-pass
   * filter. False when the song is not on the audio graph (practice speeds), so it can only stop.
   */
  muffle(at: number, loop: { start: number; end: number }): boolean {
    const ctx = this.ctx;
    const source = this.fileSource;
    if (!ctx || !source || !source.buffer || !this.fileGain || this.fileState !== 'buffer') return false;
    this.hold(at);
    this.looping = { at, since: ctx.currentTime, start: loop.start, end: Math.min(loop.end, source.buffer.duration) };
    source.loopStart = loop.start;
    source.loopEnd = Math.min(loop.end, source.buffer.duration);
    source.loop = true;
    const tone = this.tone ?? this.insertTone(source, 18000);
    const now = ctx.currentTime;
    tone.filter.frequency.cancelScheduledValues(now);
    tone.filter.frequency.setTargetAtTime(420, now, 0.09);
    tone.level.gain.cancelScheduledValues(now);
    tone.level.gain.setTargetAtTime(0.5, now, 0.12);
    return true;
  }

  /** Hold the song clock where it is, without touching the sound. The next playFile() releases it. */
  hold(at: number): void {
    this.latchTime = at;
    this.latched = true;
    this.held = true;
  }

  private insertTone(source: AudioBufferSourceNode, hz: number): { filter: BiquadFilterNode; level: GainNode } {
    const ctx = this.ctx!;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = hz;
    filter.Q.value = 0.6;
    const level = ctx.createGain();
    try {
      source.disconnect();
    } catch {
      /* not connected yet */
    }
    source.connect(filter);
    filter.connect(level);
    level.connect(this.fileGain!);
    return (this.tone = { filter, level });
  }

  /** Let the song that is playing fade away by itself, whatever starts next. */
  fadeOutFile(fade: number): void {
    if (this.fallback && this.fileState === 'element') {
      this.fadeElement(this.fallback, fade);
      this.fallback = null;
      return;
    }
    const ctx = this.ctx;
    const source = this.fileSource;
    const gain = this.fileGain;
    if (!ctx || !source || !gain || this.fileState !== 'buffer') return;
    const now = ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, Math.max(0.01, fade / 4));
    try {
      source.stop(now + fade);
    } catch {
      /* already stopped */
    }
    this.sources.delete(source);
    this.fileSource = null;
    this.fileGain = null;
    this.tone = null;
  }

  /** A one-off sound file at the effects volume, such as a rewind. */
  playCue(url: string): void {
    try {
      const audio = new Audio(url);
      audio.volume = this.hitsoundVolume / 100;
      void audio.play().catch(() => {});
    } catch {
      /* no audio here */
    }
  }

  private spectrum = new SpectrumReader();

  /**
   * Levels for the menu equalizer, read from the decoded song at the preview's position. Reading
   * the samples keeps the preview a plain audio element, so nothing in its playback path changes.
   */
  previewLevels(bars: number): Float32Array | null {
    const time = this.previewTime();
    if (time === null || !this.previewBuffer || !this.previewAudio) return null;
    return this.spectrum.read(this.previewBuffer, time, bars);
  }

  /** Position of the bars looping behind a pause, or null when the pause is silent. */
  loopTime(): number | null {
    const loop = this.looping;
    if (!loop || !this.ctx || !this.held || !this.fileSource?.loop) return null;
    const t = loop.at + this.ctx.currentTime - loop.since;
    const length = loop.end - loop.start;
    return t <= loop.end || length <= 0 ? t : loop.start + ((t - loop.start) % length);
  }

  loopLevels(bars: number): Float32Array | null {
    const time = this.loopTime();
    const buffer = this.fileSource?.buffer;
    return time === null || !buffer ? null : this.spectrum.read(buffer, time, bars);
  }

  stopChorusPreview(): void {
    this.previewBuffer = null;
    if (this.previewTimer) {
      window.clearInterval(this.previewTimer);
      this.previewTimer = 0;
    }
    this.previewWindow = null;
    if (this.previewAudio) {
      try {
        this.discard(this.previewAudio);
      } catch {
        /* ignore */
      }
      this.previewAudio = null;
    }
  }

  resume(): void {
    this.unlock();
  }

  songTime(): number {
    if (this.latched) return this.latchTime;
    if (!this.running || !this.ctx) return 0;
    if (this.fallback && this.fileState === 'element' && !this.fallback.paused) {
      // Element fallback / pitch-preserved Practice mode: follow media clock once moving.
      const media = this.fallback.currentTime;
      if (media > 0) return media;
    }
    return Math.max(0, this.startOffset + (this.ctx.currentTime - this.startAt) * this.playbackRate);
  }

  /**
   * Staged visual-feedback plumbing: returns a read-only analyser tapped off the master bus,
   * plus which path the music currently uses. Connecting an analyser with no output does not
   * change the sound. Returns analyser=null when the music is not in the Web Audio graph
   * (HTMLAudioElement fallback), so callers use the groove-clock fallback instead.
   */
  visualizerTap(): { analyser: AnalyserNode | null; sampleRate: number; path: 'buffer' | 'synth' | 'element' | 'none' } {
    const ctx = this.ctx;
    if (!ctx || !this.master) return { analyser: null, sampleRate: 48000, path: 'none' };
    if (this.fallback && this.fileState === 'element') return { analyser: null, sampleRate: ctx.sampleRate, path: 'element' };
    if (!this.visualTap) {
      try {
        const a = ctx.createAnalyser();
        a.fftSize = 1024;
        a.smoothingTimeConstant = 0.6;
        this.master.connect(a);
        this.visualTap = a;
      } catch {
        return { analyser: null, sampleRate: ctx.sampleRate, path: 'none' };
      }
    }
    return { analyser: this.visualTap, sampleRate: ctx.sampleRate, path: this.fileState === 'buffer' ? 'buffer' : 'synth' };
  }

  // Clip recording (review build): taps exist only while a clip is recording.
  private clipDest: AudioNode | null = null;
  private clipFallbackSource: MediaElementAudioSourceNode | null = null;
  private clipFallbackRouted = false;

  /** The engine AudioContext, or null before the first unlock. Does not create one. */
  clipContext(): AudioContext | null {
    return this.ctx;
  }

  /**
   * Send a copy of the master bus (song buffer, synth music, hitsounds, metronome) to a clip tap.
   * The speakers keep playing because master stays connected to ctx.destination.
   * Also routes the HTMLAudioElement song fallback into the graph, which is only done while recording.
   */
  attachClipTap(dest: AudioNode): void {
    this.clipDest = dest;
    try {
      this.master?.connect(dest);
    } catch {
      /* already connected */
    }
    this.refreshClipTap();
  }

  /** Pick up a fallback <audio> song element that started after recording began. No-op otherwise. */
  refreshClipTap(): void {
    const dest = this.clipDest;
    const ctx = this.ctx;
    if (!dest || !ctx || !this.fallback) return;
    if (!this.clipFallbackSource) {
      if (this.fileState !== 'element') return;
      try {
        // Reroutes the element through Web Audio; it must be connected onward or the song goes silent.
        this.clipFallbackSource = ctx.createMediaElementSource(this.fallback);
        this.clipFallbackSource.connect(ctx.destination);
      } catch {
        this.clipFallbackSource = null;
        return;
      }
    }
    if (!this.clipFallbackRouted) {
      try {
        this.clipFallbackSource.connect(dest);
        this.clipFallbackRouted = true;
      } catch {
        /* ignore */
      }
    }
  }

  /** True when the fallback song element is routed into the recording tap. */
  clipFallbackTapped(): boolean {
    return this.clipFallbackRouted;
  }

  detachClipTap(): void {
    const dest = this.clipDest;
    this.clipDest = null;
    if (!dest) return;
    try {
      this.master?.disconnect(dest);
    } catch {
      /* ignore */
    }
    if (this.clipFallbackSource && this.clipFallbackRouted) {
      try {
        this.clipFallbackSource.disconnect(dest);
      } catch {
        /* ignore */
      }
      // Stays connected to ctx.destination so the fallback song keeps playing through the speakers.
    }
    this.clipFallbackRouted = false;
  }

  /** How the current file-backed song is playing (debug/tests). */
  filePlayback(): string {
    return this.fileState;
  }

  fileDuration(): number {
    return this.fallback?.duration || 0;
  }

  /** Resolves true once the song is decoded and ready to start on time. */
  whenReady(url: string): Promise<boolean> {
    this.preloadFile(url);
    return this.buffers.get(url)?.then((buffer) => Boolean(buffer)) ?? Promise.resolve(false);
  }

  /** Fetch + decode a song ahead of time so Play starts instantly. Safe to call repeatedly. */
  preloadFile(url: string): void {
    const held = this.buffers.get(url);
    if (held) {
      // Refresh its place so the least recently used song is the one evicted.
      this.buffers.delete(url);
      this.buffers.set(url, held);
      return;
    }
    let ctx: AudioContext;
    try {
      ctx = this.ensure();
    } catch {
      return;
    }
    const job = fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.arrayBuffer();
      })
      .then(
        (bytes) =>
          new Promise<AudioBuffer | null>((resolve) => {
            // Callback form works on older iOS Safari too.
            const maybe = ctx.decodeAudioData(
              bytes,
              (buffer) => resolve(buffer),
              () => resolve(null),
            ) as unknown as Promise<AudioBuffer> | undefined;
            if (maybe && typeof maybe.then === 'function') maybe.then((buffer) => resolve(buffer), () => resolve(null));
          }),
      )
      .catch(() => null);
    this.buffers.set(url, job);
    // Decoded songs are tens of MB each, so only keep a couple. The playing song is never dropped.
    for (const key of this.buffers.keys()) {
      if (this.buffers.size <= MAX_DECODED_SONGS) break;
      if (key !== url && !(this.running && key === this.currentFileUrl)) this.buffers.delete(key);
    }
    // A failed load must not stay cached, or the song could never be retried.
    void job.then((buffer) => {
      if (!buffer && this.buffers.get(url) === job) this.buffers.delete(url);
    });
  }

  /**
   * Play a mastered song file. The song clock starts on AudioContext time at
   * startAt, and the decoded buffer is scheduled for exactly that moment, so
   * chart time 0 is the first sample of the file. If decoding is still running,
   * the buffer joins late at the matching offset so notes stay on the music.
   * If decoding fails, an HTMLAudioElement plays the file instead.
   * `plan.startAt` sets the moment on clock(); `plan.openAt` starts it muffled and has it fully
   * open by then.
   */
  playFile(url: string, startOffsetSec = 0, plan: { startAt?: number; openAt?: number } = {}): void {
    const ctx = this.ensure();
    this.haltSound();
    this.latched = false;
    this.events = [];
    this.cursor = 0;
    this.currentFileUrl = url;
    this.startOffset = Math.max(0, startOffsetSec);
    this.startAt = plan.startAt ?? ctx.currentTime + 0.06;
    this.running = true;
    this.generation += 1;
    const generation = this.generation;
    this.fileState = 'loading';
    const openAt = plan.openAt ?? 0;
    // An <audio> element cannot be scheduled, so a planned start waits for its moment.
    const playElement = () => {
      const wait = plan.startAt === undefined ? 0 : this.startAt - ctx.currentTime;
      if (wait <= 0.02) this.startElement(url, this.startOffset);
      else {
        window.setTimeout(() => {
          if (generation === this.generation && this.running) this.startElement(url, this.startOffset);
        }, wait * 1000);
      }
    };
    if (this.master) this.master.gain.setValueAtTime(0.85, ctx.currentTime);
    // Practice rate !== 1.0 uses HTMLAudioElement with preservesPitch=true (STUDIO_BIBLE §3.11).
    if (this.playbackRate !== 1.0) {
      playElement();
      return;
    }
    this.preloadFile(url);
    const job = this.buffers.get(url) ?? Promise.resolve(null);
    void job.then((buffer) => {
      if (generation !== this.generation || !this.running) return;
      if (buffer) this.startBuffer(buffer, generation, this.startOffset, openAt);
      else playElement();
    });
  }

  seekTo(timeSec: number): void {
    const safe = Math.max(0, Number.isFinite(timeSec) ? timeSec : 0);
    if (!this.currentFileUrl) return;
    if (this.held) {
      this.latchTime = safe; // paused: only the place to resume from moves
      return;
    }
    if (this.fileState === 'element' && this.fallback) {
      try {
        this.fallback.currentTime = safe;
        if (this.ctx) {
          this.startOffset = safe;
          this.startAt = this.ctx.currentTime;
        }
        if (this.running && this.fallback.paused) void this.fallback.play().catch(() => {});
        return;
      } catch {
        /* fall through to playFile */
      }
    }
    this.playFile(this.currentFileUrl, safe);
  }

  private startBuffer(buffer: AudioBuffer, generation: number, offsetSec = 0, openAt = 0): void {
    const ctx = this.ctx;
    if (!ctx || generation !== this.generation) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = 0.9 * (this.musicVolume / 100);
    this.fileGain = gain;
    const muffler = ctx.createBiquadFilter();
    muffler.type = 'highshelf';
    muffler.frequency.value = 450;
    muffler.gain.value = 0; // a flat shelf passes the song untouched
    this.muffler = muffler;
    source.connect(gain);
    gain.connect(muffler);
    muffler.connect(this.song ?? this.master ?? ctx.destination);
    if (openAt > ctx.currentTime) {
      const { filter } = this.insertTone(source, 700);
      const begin = Math.max(ctx.currentTime, this.startAt);
      filter.frequency.setValueAtTime(700, begin);
      filter.frequency.exponentialRampToValueAtTime(ctx.sampleRate / 2, openAt); // fully open passes untouched
    }
    const late = ctx.currentTime - this.startAt;
    const sampleOffset = Math.max(0, offsetSec + Math.max(0, late));
    if (late <= 0) source.start(this.startAt, offsetSec);
    else if (sampleOffset < buffer.duration) source.start(0, sampleOffset);
    this.fileSource = source;
    this.fileState = 'buffer';
    this.track(source);
  }

  private startElement(url: string, offsetSec = 0): void {
    try {
      const audio = this.fallback ?? new Audio();
      this.fallback = audio;
      audio.preload = 'auto';
      audio.volume = this.musicVolume / 100;
      this.applyElementPitchRate(audio, this.playbackRate);
      if (audio.src !== new URL(url, window.location.href).href) audio.src = url;
      const late = this.ctx ? Math.max(0, this.ctx.currentTime - this.startAt) : 0;
      const targetTime = Math.max(0, offsetSec + late * this.playbackRate);
      try {
        audio.currentTime = targetTime;
      } catch {
        const onReady = () => {
          try {
            audio.currentTime = targetTime;
          } catch {
            /* ignore */
          }
        };
        audio.addEventListener('loadedmetadata', onReady, { once: true });
      }
      this.fileState = 'element';
      void audio.play().catch(() => {
        this.fileState = 'silent';
      });
    } catch {
      this.fileState = 'silent';
    }
  }

  isAudible(): boolean {
    return this.running && this.ctx?.state === 'running';
  }

  play(events: MusicEvent[]): void {
    const ctx = this.ensure();
    this.haltSound();
    this.latched = false;
    this.events = events;
    this.cursor = 0;
    this.startAt = ctx.currentTime + 0.06;
    this.running = true;
    this.generation += 1;
    const generation = this.generation;
    if (this.master) this.master.gain.setValueAtTime(0.85, ctx.currentTime);
    this.pump(generation);
  }

  pause(): void {
    if (this.fallback && this.fileState === 'element') this.fallback.pause();
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => {});
  }

  resumePlayback(): void {
    // Safari also reports 'interrupted' after a call or an app switch.
    if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    if (this.fallback && this.fileState === 'element' && this.fallback.paused) {
      void this.fallback.play().catch(() => {});
    }
  }

  latch(): void {
    if (this.running && this.ctx) this.latchTime = this.ctx.currentTime - this.startAt;
    this.latched = true;
    this.haltSound();
  }

  stop(): void {
    this.endBed(0.2);
    this.latched = false;
    this.latchTime = 0;
    this.haltSound();
  }

  /** A note crossing the line in the chart editor. Heard even when hit sounds are switched off. */
  editTick(lane: number): void {
    const on = this.tickEnabled;
    const feel = this.feel;
    this.tickEnabled = true;
    this.feel = 'classic';
    this.accent('good', lane, false);
    this.tickEnabled = on;
    this.feel = feel;
  }

  tick(lane: number): void {
    this.accent('good', lane, false);
  }

  /**
   * Hit accents stay behind the tick toggle and sit on the dry tick bus so
   * they stay crisp over YouTube. Miss thuds always play, a bit louder, so a
   * drop still stings when hit ticks are off.
   */
  accent(kind: 'perfect' | 'great' | 'good' | 'miss', lane: number, empty: boolean, hit: { center?: boolean; chord?: boolean; broken?: boolean } = {}): void {
    if (kind !== 'miss' && (!this.tickEnabled || this.bluetoothMute)) return;
    if (this.hitsoundVolume <= 0) return;
    if (!this.ctx || !this.ticks || !this.noise) return;
    const ctx = this.ctx;
    const time = ctx.currentTime;
    const pitch = [740, 880, 1046, 1244][lane] ?? 880;
    if (kind === 'miss') {
      if (this.bluetoothMute) return;
      if (this.feel === 'snappy') this.softMiss(time, empty, Boolean(hit.broken));
      else this.missThud(time, empty);
      if (this.feel === 'heavy' && !empty) this.puff(time, 'bandpass', 380, 0.8, hit.broken ? 0.9 : 0.6, hit.broken ? 0.2 : 0.09);
      return;
    }
    if (this.feel !== 'classic') this.feelLayer(this.feel, kind, lane, time, hit);
    const spec = HITSOUND_PRESETS[this.hitsoundPreset] ?? HITSOUND_PRESETS.arcade;
    const hpfHz = Math.max(260, spec.hpfHz);
    const scale = kind === 'perfect' ? 1 : kind === 'great' ? 0.72 : 0.5;

    if (spec.id === 'arcade') {
      // Arcade Click: 12 ms crisp tick (3–6 kHz), >250 Hz HPF
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = 'square';
      osc.frequency.setValueAtTime(3200 + lane * 680, time);
      osc.frequency.exponentialRampToValueAtTime(4800 + lane * 300, time + 0.012);
      filter.type = 'highpass';
      filter.frequency.value = hpfHz;
      envGain(gain.gain, time, 0.14 * scale, 0.001, 0.013);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ticks);
      osc.start(time);
      osc.stop(time + 0.018);
      if (kind === 'perfect') {
        const shine = ctx.createOscillator();
        const shineGain = ctx.createGain();
        shine.type = 'sine';
        shine.frequency.setValueAtTime(5200 + lane * 260, time);
        envGain(shineGain.gain, time, 0.055, 0.001, 0.016);
        shine.connect(shineGain);
        shineGain.connect(this.ticks);
        shine.start(time);
        shine.stop(time + 0.02);
      }
      return;
    }

    if (spec.id === 'rim') {
      // Club Rim/Snap: 25 ms tight electronic rimshot, >250 Hz HPF
      const noise = ctx.createBufferSource();
      noise.buffer = this.noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1950 + lane * 240;
      bp.Q.value = 2.6;
      const hpf = ctx.createBiquadFilter();
      hpf.type = 'highpass';
      hpf.frequency.value = hpfHz;
      const nGain = ctx.createGain();
      envGain(nGain.gain, time, 0.22 * scale, 0.001, 0.024);
      noise.connect(bp);
      bp.connect(hpf);
      hpf.connect(nGain);
      nGain.connect(this.ticks);
      noise.start(time);
      noise.stop(time + 0.03);

      const body = ctx.createOscillator();
      const bGain = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(920 + lane * 110, time);
      body.frequency.exponentialRampToValueAtTime(480, time + 0.024);
      envGain(bGain.gain, time, 0.12 * scale, 0.001, 0.024);
      body.connect(hpf);
      body.start(time);
      body.stop(time + 0.028);
      return;
    }

    // Soft Wood: warm low-fatigue tap, >250 Hz HPF
    const wood = ctx.createOscillator();
    const wFilter = ctx.createBiquadFilter();
    const wGain = ctx.createGain();
    wood.type = 'sine';
    wood.frequency.setValueAtTime(pitch * 0.72, time);
    wood.frequency.exponentialRampToValueAtTime(pitch * 0.56, time + 0.028);
    wFilter.type = 'highpass';
    wFilter.frequency.value = hpfHz;
    envGain(wGain.gain, time, 0.17 * scale, 0.002, 0.028);
    wood.connect(wFilter);
    wFilter.connect(wGain);
    wGain.connect(this.ticks);
    wood.start(time);
    wood.stop(time + 0.034);
  }

  private stingBuffer: Promise<AudioBuffer | null> | null = null;

  /** STAGED candidate sting for Cadence. The first trigger loads it; a failed load stays silent. */
  private playStingFile(): void {
    const ctx = this.ctx;
    const bus = this.ticks;
    if (!ctx || !bus) return;
    this.stingBuffer ??= fetch('./audio/sfx/cadence-sting.mp3')
      .then((r) => r.arrayBuffer())
      .then((bytes) => ctx.decodeAudioData(bytes))
      .catch(() => null);
    const asked = ctx.currentTime;
    void this.stingBuffer.then((buffer) => {
      if (!buffer || ctx.currentTime - asked > 0.25) return;
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.connect(bus);
      node.start();
    });
  }

  /** Pure Web Audio micro-audio hit sting (§3.7), respecting Hitsounds volume & Bluetooth mute. */
  playCharacterSting(characterId: CharacterId): void {
    if (this.bluetoothMute || this.hitsoundVolume <= 0) return;
    if (!this.ctx || !this.ticks) return;
    if (characterId === 'cadence') {
      this.playStingFile();
      return;
    }
    if (!hasFullKit(characterId)) return;
    const spec = CHARACTER_STINGS[characterId];
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const hpf = ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.setValueAtTime(spec.hpfHz, now);
    hpf.connect(this.ticks);
    const durSec = spec.durMs / 1000;
    spec.freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = spec.wave;
      const t0 = now + idx * 0.022;
      osc.frequency.setValueAtTime(freq, t0);
      envGain(gain.gain, t0, 0.14 - idx * 0.02, 0.004, durSec);
      osc.connect(gain);
      gain.connect(hpf);
      osc.start(t0);
      osc.stop(t0 + durSec + 0.02);
    });
  }

  /** A short filtered noise burst on the hit bus. */
  private puff(time: number, type: BiquadFilterType, hz: number, q: number, peak: number, seconds: number): void {
    const { ctx, ticks, noise } = this;
    if (!ctx || !ticks || !noise) return;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;
    const gain = ctx.createGain();
    envGain(gain.gain, time, peak, 0.001, seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ticks);
    source.start(time, (time * 7.3) % 0.8); // another slice each time, so fast runs don't sound machine-made
    source.stop(time + seconds + 0.02);
  }

  /** A falling tone on the hit bus. */
  private drop(time: number, type: OscillatorType, from: number, to: number, peak: number, seconds: number): void {
    const { ctx, ticks } = this;
    if (!ctx || !ticks) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, time);
    osc.frequency.exponentialRampToValueAtTime(to, time + seconds);
    envGain(gain.gain, time, peak, 0.001, seconds);
    osc.connect(gain);
    gain.connect(ticks);
    osc.start(time);
    osc.stop(time + seconds + 0.02);
  }

  /** Hit layers stay above 250 Hz like the presets, so they never cloud the song's bass. */
  private feelLayer(feel: FeelId, kind: 'perfect' | 'great' | 'good', lane: number, time: number, hit: { center?: boolean; chord?: boolean }): void {
    const level = (kind === 'perfect' ? 1 : kind === 'great' ? 0.7 : 0.45) * (hit.chord ? 1.25 : 1);
    if (feel === 'snappy') {
      this.puff(time, 'highpass', 4200 + lane * 350, 0.7, 0.2 * level, 0.028);
      this.drop(time, 'triangle', 2300 + lane * 180, 1500 + lane * 120, 0.1 * level, 0.03);
      if (hit.center) {
        this.drop(time, 'sine', 5870, 5860, 0.05, 0.13);
        this.drop(time, 'sine', 8130, 8120, 0.028, 0.09);
      }
      return;
    }
    this.drop(time, 'triangle', 780 + lane * 40, 290, 0.42 * level, 0.055);
    this.puff(time, 'bandpass', 1500, 0.8, 0.34 * level, 0.045);
    if (hit.center) this.puff(time, 'highpass', 6000, 0.7, 0.14, 0.09);
  }

  /** Snappy's miss: a dull tap, and a short slide down when a streak goes with it. */
  private softMiss(time: number, empty: boolean, broken: boolean): void {
    this.puff(time, 'bandpass', 520, 0.9, empty ? 0.45 : 0.75, 0.07);
    if (broken) this.drop(time, 'triangle', 880, 300, 0.16, 0.2);
  }

  /** Heavy's miss: the song goes dull for a moment, as if the speaker was covered. Built-in and own songs only. */
  dullSong(broken: boolean): void {
    if (!this.ctx || !this.muffler) return;
    const now = this.ctx.currentTime;
    const gain = this.muffler.gain;
    const hold = broken ? 0.3 : 0.12;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(broken ? -22 : -14, now + 0.02);
    gain.setValueAtTime(broken ? -22 : -14, now + hold);
    gain.linearRampToValueAtTime(0, now + hold + 0.25);
  }

  /** A versus or Tour effect, at the hit sound volume. */
  effect(name: EffectSound, side: 0 | 1 = 0): void {
    if (this.hitsoundVolume <= 0 || (this.bluetoothMute && TIMED_SOUNDS.has(name))) return;
    this.effectBus()?.play(name, side);
  }

  /** A dancer's recorded line as Static would say it. `level` is the voice volume, 0 to 1. */
  brokenLine(url: string, level: number): void {
    const ctx = this.ctx;
    if (!ctx || level <= 0 || this.hitsoundVolume <= 0) return;
    const asked = ctx.currentTime;
    void fetch(url)
      .then((r) => r.arrayBuffer())
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((line) => {
        if (ctx.currentTime - asked < 0.5) this.effectBus()?.broken(line, level);
      })
      .catch(() => {});
  }

  /** Lower the song to `to` for `hold` seconds, then let it back in. */
  duck(to: number, hold: number): void {
    if (!this.ctx || !this.song || this.hitsoundVolume <= 0) return;
    const now = this.ctx.currentTime;
    const { gain } = this.song;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(to, now, 0.015);
    gain.setTargetAtTime(1, now + hold, 0.12);
  }

  private effectBus(): EffectSounds | null {
    if (!this.effects && this.ctx && this.master && this.noise) this.effects = new EffectSounds(this.ctx, this.master, this.noise);
    this.effects?.setLevel(this.hitsoundVolume / 100);
    return this.effects;
  }

  /** The whoosh of a Swipe, climbing with each one in a row, or the boom of a Slam. */
  flick(flick: Flick, chain: number): void {
    if (!this.tickEnabled || this.bluetoothMute || this.hitsoundVolume <= 0) return;
    if (flick === 'slam') {
      this.sweepTone(130, 32, 0.55, 0.6, 'sine');
      this.whoosh(400, 9000, 0.5, 0.4, 0, 0, 0.5);
      this.sweepTone(698, 1245, 0.3, 0.12, 'triangle');
      return;
    }
    const pan = flick === 'left' ? -1 : flick === 'right' ? 1 : 0;
    const pitch = 392 * 2 ** ((SWIPE_SCALE[Math.min(Math.max(0, chain - 1), SWIPE_SCALE.length - 1)] ?? 0) / 12);
    this.whoosh(700, 5200, 0.2, 0.35, -pan * 0.5, pan * 0.9, 1.4);
    this.sweepTone(pitch, pitch * 1.5, 0.22, 0.14, 'triangle');
    this.sweepTone(170, 60, 0.12, 0.28, 'sine');
  }

  /** Battle mode: choosing an attack, sending it, counting it in, stopping it, and getting hit by it. */
  battle(cue: 'pick' | 'launch' | 'tick' | 'block' | 'land', step = 0): void {
    if (this.bluetoothMute || this.hitsoundVolume <= 0) return;
    if (cue === 'pick') {
      this.whoosh(300, 1600, 0.16, 0.3, 0, 0, 1.4);
      this.sweepTone(220, 330, 0.12, 0.14, 'sawtooth');
    } else if (cue === 'launch') this.whoosh(200, 3000, 1.1, 0.4, step ? 0.8 : -0.8, step ? -0.8 : 0.8, 1.4);
    else if (cue === 'tick') this.sweepTone(440 + step * 110, 440 + step * 110, 0.09, 0.16, 'square');
    else if (cue === 'block') {
      this.sweepTone(660, 1320, 0.25, 0.24, 'triangle');
      this.whoosh(600, 8000, 0.35, 0.5, 0, 0, 1.4);
    } else {
      this.sweepTone(110, 28, 0.6, 0.65, 'sine');
      this.whoosh(5000, 200, 0.5, 0.5, 0, 0, 0.6);
    }
  }

  /** One bead of a Glide: a soft pluck, climbing along the run. */
  glide(step: number, lane: number): void {
    if (!this.tickEnabled || this.bluetoothMute || this.hitsoundVolume <= 0) return;
    const pitch = 523 * 2 ** ((SWIPE_SCALE[Math.min(step, SWIPE_SCALE.length - 1)] ?? 0) / 12);
    this.sweepTone(pitch, pitch * 1.02, 0.16, 0.16, 'triangle');
    this.whoosh(1400 + lane * 500, 2600 + lane * 700, 0.08, 0.1, (lane - 1.5) / 2, (lane - 1) / 2, 2);
  }

  private sweepTone(from: number, to: number, length: number, volume: number, type: OscillatorType): void {
    if (!this.ctx || !this.ticks) return;
    const time = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, time);
    osc.frequency.exponentialRampToValueAtTime(to, time + length);
    envGain(gain.gain, time, volume, 0.003, length);
    osc.connect(gain);
    gain.connect(this.ticks);
    osc.start(time);
    osc.stop(time + length + 0.03);
  }

  private whoosh(from: number, to: number, length: number, volume: number, panFrom: number, panTo: number, q: number): void {
    if (!this.ctx || !this.ticks || !this.noise) return;
    const time = this.ctx.currentTime;
    const noise = this.ctx.createBufferSource();
    const band = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    noise.buffer = this.noise;
    band.type = 'bandpass';
    band.Q.value = q;
    band.frequency.setValueAtTime(from, time);
    band.frequency.exponentialRampToValueAtTime(to, time + length);
    envGain(gain.gain, time, volume, 0.004, length);
    noise.connect(band);
    band.connect(gain);
    if (typeof this.ctx.createStereoPanner === 'function') {
      const pan = this.ctx.createStereoPanner();
      pan.pan.setValueAtTime(panFrom, time);
      pan.pan.linearRampToValueAtTime(panTo, time + length);
      gain.connect(pan);
      pan.connect(this.ticks);
    } else gain.connect(this.ticks);
    noise.start(time, Math.random() * 0.5);
    noise.stop(time + length + 0.03);
  }

  /**
   * Dulls the song as a Slam comes near, from 0 (untouched) to 1, and opens it again at 0.
   * The filter joins the song only once it is needed. It does nothing to YouTube, SoundCloud or the plain-file fallback.
   */
  windUp(amount: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.fileGain || this.fileState !== 'buffer') return;
    if (this.windFor !== this.fileGain) {
      if (amount <= 0) return;
      this.wind = ctx.createBiquadFilter();
      this.wind.type = 'lowpass';
      this.wind.frequency.value = 20000;
      this.fileGain.disconnect();
      this.fileGain.connect(this.wind);
      this.wind.connect(this.muffler ?? this.song ?? this.master ?? ctx.destination);
      this.windFor = this.fileGain;
      this.windAt = 0;
    }
    if (!this.wind || amount === this.windAt) return;
    this.windAt = amount;
    // The glide is quick, so the song snaps back on the hit but never clicks.
    this.wind.frequency.setTargetAtTime(20000 * (320 / 20000) ** Math.min(1, Math.max(0, amount)), ctx.currentTime, 0.015);
  }

  private missThud(time: number, empty: boolean): void {
    if (!this.ctx || !this.ticks || !this.noise) return;
    const ctx = this.ctx;
    const noise = ctx.createBufferSource();
    const noiseGain = ctx.createGain();
    const low = ctx.createBiquadFilter();
    noise.buffer = this.noise;
    low.type = 'lowpass';
    low.frequency.setValueAtTime(empty ? 240 : 180, time);
    envGain(noiseGain.gain, time, empty ? 0.16 : 0.28, 0.002, empty ? 0.09 : 0.16);
    noise.connect(low);
    low.connect(noiseGain);
    noiseGain.connect(this.ticks);
    noise.start(time);
    noise.stop(time + 0.18);
    const root = ctx.createOscillator();
    const clash = ctx.createOscillator();
    const tone = ctx.createGain();
    root.type = 'triangle';
    clash.type = 'sawtooth';
    root.frequency.setValueAtTime(98, time);
    clash.frequency.setValueAtTime(104, time);
    envGain(tone.gain, time, empty ? 0.05 : 0.08, 0.004, 0.14);
    root.connect(tone);
    clash.connect(tone);
    tone.connect(this.ticks);
    root.start(time);
    clash.start(time);
    root.stop(time + 0.16);
    clash.stop(time + 0.16);
  }

  private ensure(): AudioContext {
    if (this.ctx) return this.ctx;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error('Web Audio is not available in this browser');
    const ctx = new Ctor();
    this.ctx = ctx;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.16;

    this.master = ctx.createGain();
    this.master.gain.value = 0.85;
    this.drums = ctx.createGain();
    const mRatio = this.musicVolume / 100;
    const hRatio = this.hitsoundVolume / 100;
    this.drums.gain.value = 0.9 * mRatio;
    this.music = ctx.createGain();
    this.music.gain.value = 0.8 * mRatio;
    this.ticks = ctx.createGain();
    this.ticks.gain.value = 0.95 * hRatio;

    this.drums.connect(compressor);
    this.music.connect(compressor);
    this.song = ctx.createGain();
    compressor.connect(this.song);
    this.song.connect(this.master);
    this.ticks.connect(this.master);
    this.master.connect(ctx.destination);

    const length = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return ctx;
  }

  private haltSound(): void {
    this.running = false;
    this.held = false;
    this.tone = null;
    if (this.fileSource) {
      try {
        this.fileSource.stop();
      } catch {
        /* already stopped */
      }
      try {
        this.fileSource.disconnect();
      } catch {
        /* ignore */
      }
      this.fileSource = null;
    }
    if (this.fallback) {
      try {
        this.fallback.pause();
      } catch {
        /* ignore */
      }
    }
    this.fileState = 'idle';
    this.generation += 1;
    if (this.timer) {
      window.clearTimeout(this.timer);
      this.timer = 0;
    }
    for (const source of this.sources) {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
    }
    this.sources.clear();
  }

  private track(source: AudioScheduledSourceNode): void {
    this.sources.add(source);
    source.onended = () => this.sources.delete(source);
  }

  private pump(generation: number): void {
    if (generation !== this.generation || !this.running || !this.ctx) return;
    const now = this.ctx.currentTime;
    const horizon = now + 0.28;
    while (this.cursor < this.events.length) {
      const event = this.events[this.cursor];
      if (!event) break;
      const when = this.startAt + event.time;
      if (when > horizon) break;
      if (when >= now - 0.04) this.playEvent(event, Math.max(when, now));
      this.cursor += 1;
    }
    this.timer = window.setTimeout(() => this.pump(generation), 70);
  }

  private playEvent(event: MusicEvent, time: number): void {
    if (event.kind === 'kick') this.kick(time, !!event.strong);
    else if (event.kind === 'snare') this.snare(time);
    else if (event.kind === 'hat') this.hat(time, false);
    else if (event.kind === 'openhat') this.hat(time, true);
    else if (event.kind === 'bass' && event.midi !== undefined) this.bass(time, event.midi, event.dur ?? 0.2);
    else if (event.kind === 'lead' && event.midi !== undefined) this.lead(time, event.midi, event.dur ?? 0.18, !!event.bright);
    else if (event.kind === 'click') this.click(time, !!event.strong);
  }

  private kick(time: number, strong: boolean): void {
    const ctx = this.ctx;
    const bus = this.drums;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(strong ? 172 : 138, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.12);
    envGain(gain.gain, time, strong ? 0.9 : 0.62, 0.006, 0.28);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(time);
    osc.stop(time + 0.3);
    this.track(osc);

    const click = ctx.createOscillator();
    const clickGain = ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(920, time);
    envGain(clickGain.gain, time, 0.1, 0.002, 0.02);
    click.connect(clickGain);
    clickGain.connect(bus);
    click.start(time);
    click.stop(time + 0.03);
    this.track(click);
  }

  private snare(time: number): void {
    const ctx = this.ctx;
    const bus = this.drums;
    if (!ctx || !bus || !this.noise) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noise;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1800;
    band.Q.value = 0.7;
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 900;
    const gain = ctx.createGain();
    envGain(gain.gain, time, 0.34, 0.003, 0.16);
    noise.connect(band);
    band.connect(high);
    high.connect(gain);
    gain.connect(bus);
    noise.start(time);
    noise.stop(time + 0.18);
    this.track(noise);

    const body = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(196, time);
    body.frequency.exponentialRampToValueAtTime(140, time + 0.08);
    envGain(bodyGain.gain, time, 0.18, 0.003, 0.1);
    body.connect(bodyGain);
    bodyGain.connect(bus);
    body.start(time);
    body.stop(time + 0.12);
    this.track(body);
  }

  private hat(time: number, open: boolean): void {
    const ctx = this.ctx;
    const bus = this.drums;
    if (!ctx || !bus || !this.noise) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noise;
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = open ? 6000 : 7500;
    const gain = ctx.createGain();
    envGain(gain.gain, time, open ? 0.13 : 0.07, 0.002, open ? 0.16 : 0.04);
    noise.connect(high);
    high.connect(gain);
    gain.connect(bus);
    noise.start(time);
    noise.stop(time + (open ? 0.18 : 0.06));
    this.track(noise);
  }

  private bass(time: number, midi: number, duration: number): void {
    const ctx = this.ctx;
    const bus = this.music;
    if (!ctx || !bus) return;
    const freq = 440 * 2 ** ((midi - 69) / 12);
    const saw = ctx.createOscillator();
    const sub = ctx.createOscillator();
    saw.type = 'sawtooth';
    sub.type = 'sine';
    saw.frequency.setValueAtTime(freq, time);
    sub.frequency.setValueAtTime(freq, time);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 5;
    filter.frequency.setValueAtTime(780, time);
    filter.frequency.exponentialRampToValueAtTime(160, time + Math.min(0.22, duration));
    const gain = ctx.createGain();
    envGain(gain.gain, time, 0.2, 0.012, duration);
    const subGain = ctx.createGain();
    subGain.gain.value = 0.45;
    saw.connect(filter);
    filter.connect(gain);
    sub.connect(subGain);
    subGain.connect(gain);
    gain.connect(bus);
    saw.start(time);
    sub.start(time);
    saw.stop(time + duration + 0.02);
    sub.stop(time + duration + 0.02);
    this.track(saw);
    this.track(sub);
  }

  private lead(time: number, midi: number, duration: number, bright: boolean): void {
    const ctx = this.ctx;
    const bus = this.music;
    if (!ctx || !bus) return;
    const freq = 440 * 2 ** ((midi - 69) / 12);
    const voice = ctx.createOscillator();
    const detune = ctx.createOscillator();
    voice.type = bright ? 'square' : 'triangle';
    detune.type = 'triangle';
    voice.frequency.setValueAtTime(freq, time);
    detune.frequency.setValueAtTime(freq * 1.004, time);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(bright ? 2200 : 1500, time);
    filter.frequency.exponentialRampToValueAtTime(480, time + duration);
    const gain = ctx.createGain();
    envGain(gain.gain, time, bright ? 0.09 : 0.1, 0.01, duration);
    voice.connect(filter);
    detune.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    voice.start(time);
    detune.start(time);
    voice.stop(time + duration + 0.02);
    detune.stop(time + duration + 0.02);
    this.track(voice);
    this.track(detune);
  }

  private click(time: number, downbeat: boolean): void {
    const ctx = this.ctx;
    const bus = this.drums;
    if (!ctx || !bus) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = downbeat ? 1560 : 1040;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 600;
    envGain(gain.gain, time, downbeat ? 0.07 : 0.045, 0.002, 0.045);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    osc.start(time);
    osc.stop(time + 0.05);
    this.track(osc);
  }
}
