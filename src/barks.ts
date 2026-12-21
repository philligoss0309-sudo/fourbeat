import type { CharacterId } from './characters';

export type BarkName =
  | 'menu-open'
  | 'locked'
  | 'equipped'
  | 'new-character-unlocked'
  | 'char-neon'
  | 'char-ginger'
  | 'char-cherry'
  | 'char-sage'
  | 'start';

export const BARK_LIST: readonly BarkName[] = [
  'menu-open',
  'locked',
  'equipped',
  'new-character-unlocked',
  'char-neon',
  'char-ginger',
  'char-cherry',
  'char-sage',
  'start',
];

export const BARK_SRCS: Record<BarkName, string> = {
  'menu-open': './audio/barks/menu-open.mp3',
  locked: './audio/barks/locked.mp3',
  equipped: './audio/barks/equipped.mp3',
  'new-character-unlocked': './audio/barks/new-character-unlocked.mp3',
  'char-neon': './audio/barks/char-neon.mp3',
  'char-ginger': './audio/barks/char-ginger.mp3',
  'char-cherry': './audio/barks/char-cherry.mp3',
  'char-sage': './audio/barks/char-sage.mp3',
  start: './audio/barks/start.mp3',
};

export function characterBark(id: CharacterId): BarkName {
  if (id === 'ginger') return 'char-ginger';
  if (id === 'cherry') return 'char-cherry';
  if (id === 'sage') return 'char-sage';
  return 'char-neon';
}

export class VoiceBarks {
  private pool = new Map<BarkName, HTMLAudioElement>();
  private current: HTMLAudioElement | null = null;
  private unlocked = false;
  enabled = true;
  private volume = 0.85;

  setVolume(pct: number): void {
    const safe = Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 85;
    this.volume = safe / 100;
    for (const audio of this.pool.values()) {
      audio.volume = this.volume;
    }
  }

  private resolveUrl(src: string): string {
    const base = import.meta.env.BASE_URL || './';
    return new URL(src, new URL(base, window.location.href)).href;
  }

  private getAudio(name: BarkName): HTMLAudioElement {
    let audio = this.pool.get(name);
    if (!audio) {
      audio = new Audio();
      audio.preload = 'auto';
      audio.volume = this.volume;
      audio.src = this.resolveUrl(BARK_SRCS[name]);
      this.pool.set(name, audio);
    }
    return audio;
  }

  /** Safe first-gesture unlock for iPhone Safari. Never throws. */
  unlock(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    for (const name of ['menu-open', 'char-neon', 'char-ginger', 'char-cherry', 'char-sage', 'start'] as const) {
      try {
        this.getAudio(name).load();
      } catch {
        /* ignore in headless or restricted contexts */
      }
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
    if (!this.enabled || this.volume <= 0.001) return;
    this.stop();
    try {
      const audio = this.getAudio(name);
      audio.currentTime = 0;
      this.current = audio;
      const promise = audio.play();
      if (promise && typeof promise.catch === 'function') {
        void promise.catch(() => undefined);
      }
    } catch {
      /* never throw when autoplay is blocked */
    }
  }
}
