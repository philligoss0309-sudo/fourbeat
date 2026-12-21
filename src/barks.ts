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
  enabled = true;
  private gain = 0.88;

  private resolve(src: string): string {
    const base = import.meta.env.BASE_URL || './';
    return new URL(src, new URL(base, window.location.href)).href;
  }

  setVolume(vol01: number): void {
    this.gain = Math.max(0, Math.min(1, vol01));
    if (this.current) this.current.volume = this.gain;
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
  }

  preload(): void {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return;
    for (const name of BARK_LIST) {
      this.getAudio(name);
    }
  }

  stop(): void {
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
