import type { CharacterId } from './characters';

/**
 * Creator-tier ElevenLabs vocal pack (12 mastered -14 LUFS clips in public/audio/vocals/).
 * 100% commercial-cleared Creator-tier audio (zero legacy free-tier barks).
 * Note: 50/100/150/200 combo pop-in cheers are STRICTLY SILENT (never play audio here).
 */
export type BarkName =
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
  | 'sage-peak';

export const BARK_LIST: readonly BarkName[] = [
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
];

export const BARK_SRCS: Record<BarkName, string> = {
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
};

export function characterHypeVocal(id: CharacterId): BarkName {
  if (id === 'ginger') return 'ginger-hype';
  if (id === 'cherry') return 'cherry-hype';
  if (id === 'sage') return 'sage-hype';
  return 'neon-hype';
}

export function characterPeakVocal(id: CharacterId): BarkName {
  if (id === 'ginger') return 'ginger-peak';
  if (id === 'cherry') return 'cherry-peak';
  if (id === 'sage') return 'sage-peak';
  return 'neon-peak';
}

export function characterBark(id: CharacterId): BarkName {
  return characterHypeVocal(id);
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
  private liveCallouts = new Set<AudioBufferSourceNode>();
  private calloutEpoch = 0;
  /** Recent call-out trigger log for review/debug (step, scheduled ctx time). */
  readonly calloutLog: { name: BarkName; ctxTime: number; delaySec: number; path: 'webaudio' | 'element' }[] = [];
  enabled = true;
  private gain = 0.88;

  private resolve(src: string): string {
    const base = import.meta.env.BASE_URL || './';
    return new URL(src, new URL(base, window.location.href)).href;
  }

  setVolume(vol01: number): void {
    this.gain = Math.max(0, Math.min(1, vol01));
    if (this.current) this.current.volume = this.gain;
    if (this.calloutGain && this.calloutCtx) this.calloutGain.gain.setValueAtTime(this.gain, this.calloutCtx.currentTime);
    for (const audio of this.pool.values()) audio.volume = this.gain;
  }

  private getAudio(name: BarkName): HTMLAudioElement {
    let audio = this.pool.get(name);
    if (audio) return audio;
    audio = new Audio(this.resolve(BARK_SRCS[name]));
    audio.preload = 'auto';
    audio.volume = this.gain;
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

  /** Call from a user gesture (same places as unlock) so iOS lets the call-out context run, and decode the 4 clips. */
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
    const job = fetch(this.resolve(BARK_SRCS[name]))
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
      .catch(() => null);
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
        const audio = new Audio(this.resolve(BARK_SRCS[name]));
        audio.volume = this.gain;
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
    for (const name of BARK_LIST) {
      this.getAudio(name);
    }
  }

  stop(): void {
    this.cancelCallouts();
    if (!this.current) return;
    try {
      this.current.pause();
      this.current.currentTime = 0;
    } catch {
      /* ignore */
    }
    this.current = null;
  }

  play(name: BarkName): void {
    if (!this.enabled || this.gain <= 0.001 || typeof window === 'undefined' || typeof Audio === 'undefined') return;
    this.stop();
    const audio = this.getAudio(name);
    audio.volume = this.gain;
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
