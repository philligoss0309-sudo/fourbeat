import type { CharacterId } from '../dancers/characters';
import { gradeCalloutSrc, type GradeBark } from './grade-callouts';
import { versusCalloutSrc, type VersusBark } from './versus-callouts';
import { vocalSetSrc, type VocalSetBark } from './vocal-set';

/**
 * Creator-tier ElevenLabs vocal pack (12 mastered -14 LUFS clips in public/audio/vocals/).
 * 100% commercial-cleared Creator-tier audio (zero legacy free-tier barks).
 * Note: 50/100/150/200 combo pop-in cheers are STRICTLY SILENT (never play audio here).
 */
/** Name callouts have no BARK_SRCS entry: they play only once a cleared file is listed below. */
export type NameBark = `${CharacterId}-name`;

export type VocalName =
  | 'countdown-3'
  | 'countdown-2'
  | 'countdown-1'
  | 'countdown-go'
  | 'neon-hype'
  | 'neon-peak'
  | 'ginger-hype'
  | 'ginger-peak'
  | 'cherry-hype'
  | 'cherry-peak'
  | 'sage-hype'
  | 'sage-peak'
  | 'cadence-hype'
  | 'cadence-peak'
  | 'drifa-hype'
  | 'drifa-peak';

export type BarkName = VocalName | NameBark | GradeBark | VersusBark | VocalSetBark;

export const BARK_LIST: readonly VocalName[] = [
  'countdown-3',
  'countdown-2',
  'countdown-1',
  'countdown-go',
  'neon-hype',
  'neon-peak',
  'ginger-hype',
  'ginger-peak',
  'cherry-hype',
  'cherry-peak',
  'sage-hype',
  'sage-peak',
  'cadence-hype',
  'cadence-peak',
  'drifa-hype',
  'drifa-peak',
];

export const BARK_SRCS: Record<VocalName, string> = {
  'countdown-3': './audio/vocals/countdown-3.mp3',
  'countdown-2': './audio/vocals/countdown-2.mp3',
  'countdown-1': './audio/vocals/countdown-1.mp3',
  'countdown-go': './audio/vocals/countdown-go.mp3',
  'neon-hype': './audio/vocals/neon-hype-1.mp3',
  'neon-peak': './audio/vocals/neon-peak-1.mp3',
  'ginger-hype': './audio/vocals/ginger-hype-1.mp3',
  'ginger-peak': './audio/vocals/ginger-peak-1.mp3',
  'cherry-hype': './audio/vocals/cherry-hype-1.mp3',
  'cherry-peak': './audio/vocals/cherry-peak-1.mp3',
  'sage-hype': './audio/vocals/sage-hype-1.mp3',
  'sage-peak': './audio/vocals/sage-peak-1.mp3',
  'cadence-hype': './audio/vocals/cadence-hype-1.mp3',
  'cadence-peak': './audio/vocals/cadence-peak-1.mp3',
  'drifa-hype': './audio/vocals/drifa-hype-1.mp3',
  'drifa-peak': './audio/vocals/drifa-peak-1.mp3',
};

export function characterHypeVocal(id: CharacterId): BarkName | null {
  if (id === 'drifa') return 'drifa-hype';
  if (id === 'cadence') return 'cadence-hype';
  if (id === 'ginger') return 'ginger-hype';
  if (id === 'cherry') return 'cherry-hype';
  if (id === 'sage') return 'sage-hype';
  return 'neon-hype';
}

export function characterPeakVocal(id: CharacterId): BarkName | null {
  if (id === 'drifa') return 'drifa-peak';
  if (id === 'cadence') return 'cadence-peak';
  if (id === 'ginger') return 'ginger-peak';
  if (id === 'cherry') return 'cherry-peak';
  if (id === 'sage') return 'sage-peak';
  return 'neon-peak';
}

/**
 * Only cleared Creator-tier clips belong here (crew replacements: /workspace/fourbeat-name-callouts-creator).
 * The archived pre-v13.1 clips (kept outside this repo) are not cleared: never point at them.
 */
export const NAME_CALLOUT_SRCS: Partial<Record<CharacterId, string>> = {
  neon: './audio/names/char-neon.mp3',
  ginger: './audio/names/char-ginger.mp3',
  cherry: './audio/names/char-cherry.mp3',
  sage: './audio/names/char-sage.mp3',
  cadence: './audio/names/char-cadence.mp3',
  drifa: './audio/names/char-drifa.mp3',
};

/** "Neon!", "Cadence!" ... for a tapped dancer card, or null while that name has no cleared file. */
export function characterNameVocal(id: CharacterId): NameBark | null {
  return NAME_CALLOUT_SRCS[id] ? `${id}-name` : null;
}

function clipSrc(name: BarkName): string {
  if (name.endsWith('-name')) return NAME_CALLOUT_SRCS[name.slice(0, -5) as CharacterId] ?? '';
  return gradeCalloutSrc(name) ?? versusCalloutSrc(name) ?? vocalSetSrc(name) ?? BARK_SRCS[name as VocalName];
}

export function characterBark(id: CharacterId): BarkName | null {
  return characterHypeVocal(id);
}

/**
 * Line that follows the name callout when a dancer card is tapped.
 * Tapping the dancer already selected plays that dancer's peak line.
 * Tapping a different dancer selects them and plays their hype line, except Ginger:
 * selecting Ginger plays only her name line "Ginger! Shake what your mama gave ya!".
 * Ginger's hype line "Yeah! Bounce it, y'all! Let's go!" is not played from selection or from opening the picker.
 */
export function characterSelectionFollowUp(id: CharacterId, same: boolean): BarkName | null {
  if (same) return characterPeakVocal(id);
  if (id === 'ginger') return null;
  return characterHypeVocal(id);
}

/**
 * Line played when the character picker opens.
 * Other dancers play their hype line. Ginger's hype line stays silent.
 */
export function characterPickerHypeVocal(id: CharacterId): BarkName | null {
  if (id === 'ginger') return null;
  return characterHypeVocal(id);
}

/**
 * Voices slider values are stored 0-100 (%). Voice gain is 0-1.
 * (Passing the 0-100 value straight into setVolume clamped everything >= 1% to full volume.)
 */
export function voicePercentToGain(percent: number): number {
  if (!Number.isFinite(percent)) return 0;
  return Math.max(0, Math.min(100, percent)) / 100;
}

export function countdownVocal(step: '3' | '2' | '1' | 'GO'): BarkName {
  if (step === '3') return 'countdown-3';
  if (step === '2') return 'countdown-2';
  if (step === '1') return 'countdown-1';
  return 'countdown-go';
}

export class VoiceBarks {
  private pool = new Map<BarkName, HTMLAudioElement>();
  private current: HTMLAudioElement | null = null;
  /** Dedicated context for countdown call-outs: stays running while the song engine is suspended on pause. */
  private calloutCtx: AudioContext | null = null;
  private calloutBuffers = new Map<BarkName, Promise<AudioBuffer | null>>();
  private calloutGain: GainNode | null = null;
  /** MediaElement sources for pooled bark elements, routed through calloutGain so volume works on iOS too. */
  private elementSources = new Map<HTMLAudioElement, MediaElementAudioSourceNode>();
  private routeFailed = new WeakSet<HTMLAudioElement>();
  /** Fallback call-out elements currently routed (kept referenced until they end). */
  private liveFallback = new Set<HTMLAudioElement>();
  private liveCallouts = new Set<AudioBufferSourceNode>();
  /** Character line playing through Web Audio (no per-clip <audio> element, so no per-element iOS unlock). */
  private currentSource: AudioBufferSourceNode | null = null;
  private barkEpoch = 0;
  private decodedNames = new Set<BarkName>();
  private calloutEpoch = 0;
  /** Recent call-out trigger log for review/debug (step, scheduled ctx time). */
  readonly calloutLog: { name: BarkName; ctxTime: number; delaySec: number; path: 'webaudio' | 'element' }[] = [];
  enabled = true;
  private gain = 0.85;

  private resolve(src: string): string {
    const base = import.meta.env.BASE_URL || './';
    return new URL(src, new URL(base, window.location.href)).href;
  }

  setVolume(vol01: number): void {
    this.gain = Math.max(0, Math.min(1, vol01));
    if (this.calloutGain && this.calloutCtx) this.calloutGain.gain.setValueAtTime(this.gain, this.calloutCtx.currentTime);
    for (const audio of this.pool.values()) this.applyElementVolume(audio);
    if (this.current) this.applyElementVolume(this.current);
    for (const audio of this.liveFallback) this.applyElementVolume(audio);
  }

  /**
   * Route a voice <audio> element through the shared voices GainNode (calloutGain).
   * iOS Safari ignores HTMLMediaElement.volume, but GainNode is honoured, so this makes the
   * slider scale character barks and the element fallback on iPhone. Returns true when routed.
   */
  private routeElement(audio: HTMLAudioElement): boolean {
    if (this.elementSources.has(audio)) return true;
    if (this.routeFailed.has(audio) || typeof window === 'undefined') return false;
    const ctx = this.ensureCalloutCtx();
    if (!ctx || !this.calloutGain || typeof ctx.createMediaElementSource !== 'function') return false;
    try {
      const node = ctx.createMediaElementSource(audio);
      node.connect(this.calloutGain);
      this.elementSources.set(audio, node);
      if (ctx.state !== 'running') void ctx.resume().catch(() => {});
      return true;
    } catch {
      this.routeFailed.add(audio);
      return false;
    }
  }

  /** Routed elements play at element volume 1 and are scaled by calloutGain; unrouted ones use element volume. */
  private applyElementVolume(audio: HTMLAudioElement): void {
    try {
      audio.volume = this.elementSources.has(audio) ? 1 : this.gain;
    } catch {
      /* ignore */
    }
  }

  /** Effective 0-1 gain for a voice element: voices GainNode when routed, else the element volume. */
  private effectiveElementGain(audio: HTMLAudioElement): number {
    return this.elementSources.has(audio) && this.calloutGain ? this.calloutGain.gain.value : audio.volume;
  }

  /** Review/QA telemetry: the slider-derived gain plus the live gain of each voice output path. */
  voiceGainTelemetry(): {
    gain: number;
    calloutGainNode: number | null;
    calloutCtxState: string | null;
    barks: { name: BarkName; routed: boolean; elementVolume: number; effectiveGain: number }[];
  } {
    const elements = [...this.pool.entries()].map(([name, audio]) => ({
      name,
      routed: this.elementSources.has(audio),
      elementVolume: audio.volume,
      effectiveGain: this.effectiveElementGain(audio),
    }));
    // Buffer-played lines always go through the voices gain node.
    const buffered = [...this.decodedNames]
      .filter((name) => !this.pool.has(name))
      .map((name) => ({ name, routed: true, elementVolume: 1, effectiveGain: this.calloutGain?.gain.value ?? this.gain }));
    return {
      gain: this.gain,
      calloutGainNode: this.calloutGain ? this.calloutGain.gain.value : null,
      calloutCtxState: this.calloutCtx ? this.calloutCtx.state : null,
      barks: [...buffered, ...elements],
    };
  }

  // Clip recording (review build): voice tap exists only while a clip is recording.
  private clipTap: { dest: MediaStreamAudioDestinationNode; engineCtx: AudioContext; bridge: MediaStreamAudioSourceNode } | null = null;

  /**
   * Send a copy of every voice that plays through calloutGain (countdown, name callouts, character lines,
   * routed <audio> fallbacks) to the engine context's clip mix. Voices are on their own AudioContext,
   * so the copy crosses over through a MediaStream. Speakers keep playing. Returns false if voices
   * have no Web Audio context yet.
   */
  attachClipTap(engineCtx: AudioContext, mix: AudioNode): boolean {
    if (this.clipTap) return true;
    const ctx = this.calloutCtx;
    if (!ctx || !this.calloutGain) return false;
    try {
      const dest = ctx.createMediaStreamDestination();
      this.calloutGain.connect(dest);
      const bridge = engineCtx.createMediaStreamSource(dest.stream);
      bridge.connect(mix);
      this.clipTap = { dest, engineCtx, bridge };
      return true;
    } catch {
      return false;
    }
  }

  clipTapActive(): boolean {
    return this.clipTap !== null;
  }

  detachClipTap(): void {
    const tap = this.clipTap;
    this.clipTap = null;
    if (!tap) return;
    try {
      this.calloutGain?.disconnect(tap.dest);
    } catch {
      /* ignore */
    }
    try {
      tap.bridge.disconnect();
    } catch {
      /* ignore */
    }
  }

  private getAudio(name: BarkName): HTMLAudioElement {
    let audio = this.pool.get(name);
    if (audio) return audio;
    audio = new Audio(this.resolve(clipSrc(name)));
    audio.preload = 'auto';
    audio.volume = this.gain;
    this.routeElement(audio);
    this.applyElementVolume(audio);
    this.pool.set(name, audio);
    return audio;
  }

  unlock(): void {
    this.preload();
    this.unlockCallouts();
  }

  private ensureCalloutCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.calloutCtx) return this.calloutCtx;
    const Ctor =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      const ctx = new Ctor();
      const gain = ctx.createGain();
      gain.gain.value = this.gain;
      gain.connect(ctx.destination);
      this.calloutCtx = ctx;
      this.calloutGain = gain;
      return ctx;
    } catch {
      return null;
    }
  }

  /** Call from a user gesture (same places as unlock) so iOS lets the voice context run, and decode the countdown clips. */
  unlockCallouts(): void {
    const ctx = this.ensureCalloutCtx();
    if (!ctx) return;
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    for (const step of ['3', '2', '1', 'GO'] as const) this.decodeCallout(countdownVocal(step));
  }

  private decodeCallout(name: BarkName): Promise<AudioBuffer | null> {
    const cached = this.calloutBuffers.get(name);
    if (cached) return cached;
    const ctx = this.ensureCalloutCtx();
    if (!ctx) return Promise.resolve(null);
    const job = fetch(this.resolve(clipSrc(name)))
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then(
        (bytes) =>
          new Promise<AudioBuffer | null>((resolve) => {
            const maybe = ctx.decodeAudioData(
              bytes,
              (buffer) => resolve(buffer),
              () => resolve(null),
            ) as unknown as Promise<AudioBuffer> | undefined;
            if (maybe && typeof maybe.then === 'function') maybe.then((buffer) => resolve(buffer), () => resolve(null));
          }),
      )
      .catch(() => null)
      .then((buffer) => {
        // A failed fetch/decode is retried on the next request instead of muting that line for good.
        if (buffer) this.decodedNames.add(name);
        else this.calloutBuffers.delete(name);
        return buffer;
      });
    this.calloutBuffers.set(name, job);
    return job;
  }

  private logCallout(name: BarkName, ctxTime: number, delaySec: number, path: 'webaudio' | 'element'): void {
    this.calloutLog.push({ name, ctxTime, delaySec, path });
    if (this.calloutLog.length > 64) this.calloutLog.shift();
  }

  /**
   * Play one countdown call-out `delaySec` from now on the audio clock.
   * Unlike play(), this never stops another call-out, so consecutive calls overlap naturally
   * instead of cutting each other off. Menu/character barks keep using play().
   */
  scheduleCallout(name: BarkName, delaySec = 0): void {
    if (!this.enabled || this.gain <= 0.001 || typeof window === 'undefined') return;
    const delay = Math.max(0, delaySec);
    const ctx = this.ensureCalloutCtx();
    if (!ctx || !this.calloutGain) {
      this.playCalloutElement(name, delay);
      return;
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});
    const epoch = this.calloutEpoch;
    const requestedAt = ctx.currentTime;
    void this.decodeCallout(name).then((buffer) => {
      if (!buffer || epoch !== this.calloutEpoch || !this.enabled) {
        if (!buffer && epoch === this.calloutEpoch) this.playCalloutElement(name, 0);
        return;
      }
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(this.calloutGain!);
        // If decoding finished after the target moment, start now rather than dropping the call.
        const when = Math.max(ctx.currentTime, requestedAt + delay);
        src.start(when);
        this.liveCallouts.add(src);
        src.onended = () => this.liveCallouts.delete(src);
        this.logCallout(name, when, delay, 'webaudio');
      } catch {
        this.playCalloutElement(name, 0);
      }
    });
  }

  /** Fallback: a fresh element per call so fallback calls also never cut each other off. */
  private playCalloutElement(name: BarkName, delaySec: number): void {
    if (typeof Audio === 'undefined') return;
    const fire = () => {
      try {
        const audio = new Audio(this.resolve(clipSrc(name)));
        this.routeElement(audio);
        this.applyElementVolume(audio);
        this.liveFallback.add(audio);
        audio.addEventListener('ended', () => this.liveFallback.delete(audio), { once: true });
        void audio.play().catch(() => {});
        this.logCallout(name, 0, delaySec, 'element');
      } catch {
        /* ignore */
      }
    };
    if (delaySec > 0.005) window.setTimeout(fire, delaySec * 1000);
    else fire();
  }

  /** Stop countdown call-outs that are playing or scheduled (pause, quit, restart, voices off). */
  cancelCallouts(): void {
    this.calloutEpoch += 1;
    for (const audio of this.liveFallback) {
      try {
        audio.pause();
      } catch {
        /* ignore */
      }
    }
    this.liveFallback.clear();
    for (const src of this.liveCallouts) {
      try {
        src.stop();
      } catch {
        /* already ended */
      }
    }
    this.liveCallouts.clear();
  }

  preload(): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    const ctx = this.ensureCalloutCtx();
    const names = (Object.keys(NAME_CALLOUT_SRCS) as CharacterId[]).map((id): BarkName => `${id}-name`);
    for (const name of [...BARK_LIST, ...names]) {
      if (ctx && this.calloutGain) void this.decodeCallout(name);
      else this.getAudio(name);
    }
  }

  stop(): void {
    this.cancelCallouts();
    this.stopLine();
  }

  /** Stop the current spoken line only; scheduled countdown call-outs are left alone. */
  stopLine(): void {
    this.barkEpoch += 1;
    if (this.currentSource) {
      try {
        this.currentSource.stop();
      } catch {
        /* already ended */
      }
      this.currentSource = null;
    }
    if (!this.current) return;
    try {
      this.current.pause();
      this.current.currentTime = 0;
    } catch {
      /* ignore */
    }
    this.current = null;
  }

  play(name: BarkName | null): void {
    this.playSequence([name]);
  }

  /** Play lines back to back. Any later play() or stop() cancels the rest. */
  playSequence(names: ReadonlyArray<BarkName | null>): void {
    const [name, ...rest] = names.filter((n): n is BarkName => Boolean(n));
    if (!name) return;
    if (!this.enabled || this.gain <= 0.001 || typeof window === 'undefined' || typeof Audio === 'undefined') return;
    this.stop();
    const ctx = this.ensureCalloutCtx();
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
    this.startLine(name, rest, this.barkEpoch);
  }

  private startLine(name: BarkName, rest: BarkName[], epoch: number): void {
    const next = () => {
      const [following, ...remaining] = rest;
      if (following && epoch === this.barkEpoch) this.startLine(following, remaining, epoch);
    };
    const ctx = this.ensureCalloutCtx();
    if (!ctx || !this.calloutGain) {
      this.playElement(name, next);
      return;
    }
    void this.decodeCallout(name).then((buffer) => {
      if (epoch !== this.barkEpoch || !this.enabled || this.gain <= 0.001) return;
      if (!buffer) {
        this.playElement(name, next);
        return;
      }
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(this.calloutGain!);
        src.onended = () => {
          if (this.currentSource === src) this.currentSource = null;
          next();
        };
        this.currentSource = src;
        src.start();
      } catch {
        this.playElement(name, next);
      }
    });
  }

  /** Fallback when Web Audio is missing or a line cannot be decoded. */
  private playElement(name: BarkName, onEnded: () => void): void {
    const audio = this.getAudio(name);
    audio.onended = onEnded;
    this.routeElement(audio);
    this.applyElementVolume(audio);
    try {
      audio.currentTime = 0;
    } catch {
      /* not seekable yet */
    }
    this.current = audio;
    void audio.play().catch(() => {
      /* autoplay policy before first gesture */
    });
  }
}
