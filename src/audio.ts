import type { MusicEvent } from './types';

function envGain(gain: AudioParam, time: number, peak: number, attack: number, duration: number): void {
  const safePeak = Math.max(0.0002, peak);
  const end = time + Math.max(attack + 0.02, duration);
  gain.setValueAtTime(0.0001, time);
  gain.exponentialRampToValueAtTime(safePeak, time + attack);
  gain.exponentialRampToValueAtTime(0.0001, end);
}

/**
 * Procedural drum kit, bass, and lead. Playback is scheduled against
 * AudioContext.currentTime so the note highway can read the same clock.
 */
export class SynthEngine {
  tickEnabled = true;
  ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private drums: GainNode | null = null;
  private music: GainNode | null = null;
  private ticks: GainNode | null = null;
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
  private fileState: 'idle' | 'loading' | 'buffer' | 'element' | 'silent' = 'idle';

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

  resume(): void {
    this.unlock();
  }

  songTime(): number {
    if (this.latched) return this.latchTime;
    if (!this.running || !this.ctx) return 0;
    if (this.fallback && this.fileState === 'element' && !this.fallback.paused) {
      // Element fallback: follow the media clock once it is actually moving.
      const media = this.fallback.currentTime;
      if (media > 0) return media;
    }
    return this.ctx.currentTime - this.startAt;
  }

  /** How the current file-backed song is playing (debug/tests). */
  filePlayback(): string {
    return this.fileState;
  }

  fileDuration(): number {
    return this.fallback?.duration || 0;
  }

  /** Fetch + decode a song ahead of time so Play starts instantly. Safe to call repeatedly. */
  preloadFile(url: string): void {
    if (this.buffers.has(url)) return;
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
  }

  /**
   * Play a mastered song file. The song clock starts on AudioContext time at
   * startAt, and the decoded buffer is scheduled for exactly that moment, so
   * chart time 0 is the first sample of the file. If decoding is still running,
   * the buffer joins late at the matching offset so notes stay on the music.
   * If decoding fails, an HTMLAudioElement plays the file instead.
   */
  playFile(url: string): void {
    const ctx = this.ensure();
    this.haltSound();
    this.latched = false;
    this.events = [];
    this.cursor = 0;
    this.startAt = ctx.currentTime + 0.06;
    this.running = true;
    this.generation += 1;
    const generation = this.generation;
    this.fileState = 'loading';
    if (this.master) this.master.gain.setValueAtTime(0.85, ctx.currentTime);
    this.preloadFile(url);
    const job = this.buffers.get(url) ?? Promise.resolve(null);
    void job.then((buffer) => {
      if (generation !== this.generation || !this.running) return;
      if (buffer) this.startBuffer(buffer, generation);
      else this.startElement(url);
    });
  }

  private startBuffer(buffer: AudioBuffer, generation: number): void {
    const ctx = this.ctx;
    if (!ctx || generation !== this.generation) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = 0.9;
    source.connect(gain);
    gain.connect(this.master ?? ctx.destination);
    const late = ctx.currentTime - this.startAt;
    if (late <= 0) source.start(this.startAt);
    else if (late < buffer.duration) source.start(0, late);
    this.fileSource = source;
    this.fileState = 'buffer';
    this.track(source);
  }

  private startElement(url: string): void {
    try {
      const audio = this.fallback ?? new Audio();
      this.fallback = audio;
      audio.preload = 'auto';
      audio.src = url;
      const late = this.ctx ? this.ctx.currentTime - this.startAt : 0;
      try {
        audio.currentTime = Math.max(0, late);
      } catch {
        /* metadata not ready yet */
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
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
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
    this.latched = false;
    this.latchTime = 0;
    this.haltSound();
  }

  tick(lane: number): void {
    this.accent('good', lane, false);
  }

  /**
   * Hit accents stay behind the tick toggle and sit on the dry tick bus so
   * they stay crisp over YouTube. Miss thuds always play, a bit louder, so a
   * drop still stings when hit ticks are off.
   */
  accent(kind: 'perfect' | 'great' | 'good' | 'miss', lane: number, empty: boolean): void {
    if (kind !== 'miss' && !this.tickEnabled) return;
    if (!this.ctx || !this.ticks || !this.noise) return;
    const ctx = this.ctx;
    const time = ctx.currentTime;
    const pitch = [740, 880, 1046, 1244][lane] ?? 880;
    if (kind === 'miss') {
      this.missThud(time, empty);
      return;
    }
    const peak = kind === 'perfect' ? 0.11 : kind === 'great' ? 0.07 : 0.045;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = kind === 'perfect' ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(kind === 'perfect' ? pitch * 2 : pitch, time);
    filter.type = 'highpass';
    filter.frequency.value = kind === 'good' ? 900 : 480;
    envGain(gain.gain, time, peak, 0.003, kind === 'perfect' ? 0.07 : 0.04);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.ticks);
    osc.start(time);
    osc.stop(time + 0.08);
    if (kind !== 'perfect') return;
    const shine = ctx.createOscillator();
    const shineGain = ctx.createGain();
    shine.type = 'sine';
    shine.frequency.setValueAtTime(pitch * 3, time);
    envGain(shineGain.gain, time, 0.05, 0.002, 0.09);
    shine.connect(shineGain);
    shineGain.connect(this.ticks);
    shine.start(time);
    shine.stop(time + 0.1);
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
    this.drums.gain.value = 0.9;
    this.music = ctx.createGain();
    this.music.gain.value = 0.8;
    this.ticks = ctx.createGain();
    this.ticks.gain.value = 0.9;

    this.drums.connect(compressor);
    this.music.connect(compressor);
    compressor.connect(this.master);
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
