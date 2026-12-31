import {
  isSoundCloudUnplayable,
  scTrackMetaKey,
  type ScSoundInfo,
  type ScTarget,
} from '../versions/v13_1';

interface ScWidgetInstance {
  bind(event: string, listener: (payload?: unknown) => void): void;
  unbind(event: string): void;
  load(url: string, options?: Record<string, unknown>): void;
  play(): void;
  pause(): void;
  toggle(): void;
  seekTo(milliseconds: number): void;
  setVolume(volume: number): void;
  next(): void;
  prev(): void;
  skip(soundIndex: number): void;
  getPosition(cb: (ms: number) => void): void;
  getDuration(cb: (ms: number) => void): void;
  getCurrentSound(cb: (sound: ScSoundInfo | null) => void): void;
  getCurrentSoundIndex(cb: (index: number) => void): void;
  getSounds(cb: (sounds: ScSoundInfo[]) => void): void;
  isPaused(cb: (paused: boolean) => void): void;
}

interface ScNamespace {
  Widget: {
    (iframe: HTMLIFrameElement | string): ScWidgetInstance;
    Events: {
      READY: string;
      PLAY: string;
      PAUSE: string;
      FINISH: string;
      PLAY_PROGRESS: string;
      LOAD_PROGRESS: string;
      ERROR: string;
    };
  };
}

type ScWindow = Window & { SC?: ScNamespace };

let scApiPromise: Promise<void> | null = null;

function scWindow(): ScWindow {
  return window as ScWindow;
}

function loadSoundCloudApi(): Promise<void> {
  if (scWindow().SC?.Widget) return Promise.resolve();
  if (scApiPromise) return scApiPromise;

  scApiPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://w.soundcloud.com/player/api.js"]',
    );
    if (existing && scWindow().SC?.Widget) {
      resolve();
      return;
    }

    const timeout = window.setTimeout(() => {
      scApiPromise = null;
      reject(new Error('SoundCloud Widget API timed out'));
    }, 10000);

    const script = existing ?? document.createElement('script');
    script.src = 'https://w.soundcloud.com/player/api.js';
    script.async = true;
    script.onload = () => {
      window.clearTimeout(timeout);
      if (scWindow().SC?.Widget) resolve();
      else {
        scApiPromise = null;
        reject(new Error('SoundCloud Widget API unavailable'));
      }
    };
    script.onerror = () => {
      window.clearTimeout(timeout);
      scApiPromise = null;
      reject(new Error('Could not load SoundCloud Widget API'));
    };
    if (!existing) document.head.appendChild(script);
  });

  return scApiPromise;
}

function buildEmbedSrc(targetUrl: string): string {
  const params = new URLSearchParams({
    url: targetUrl,
    auto_play: 'false',
    visual: 'false',
    show_comments: 'false',
    show_teaser: 'false',
    show_artwork: 'true',
    buying: 'false',
    sharing: 'false',
    download: 'false',
    hide_related: 'true',
    color: '#2ee9ff',
  });
  return `https://w.soundcloud.com/player/?${params.toString()}`;
}

export interface SoundCloudCallbacks {
  onTrackChange: (trackKey: string, title: string, durationSec: number, index: number) => void;
  onTrackUnplayable: (trackKey: string, reason: string) => void;
  onError: (message: string) => void;
  onClearError: () => void;
  /** True when play() brought no sound for a while, which on phones means it needs a tap. */
  onBlocked: (blocked: boolean) => void;
}

/** How long play() may stay silent before the player is asked to tap. */
export const BLOCKED_AFTER_MS = 1800;

/**
 * SoundCloud Widget API player wrapper.
 * Mirrors YoutubePlayer's smooth clock interpolation, volume control,
 * seekTo (ms conversion), and playlist transport with zero backend/API key.
 */
export class SoundCloudPlayer {
  private readonly hostId: string;
  private readonly callbacks: SoundCloudCallbacks;
  private iframe: HTMLIFrameElement | null = null;
  private widget: ScWidgetInstance | null = null;
  private target: ScTarget | null = null;
  private ready = false;
  private playing = false;
  private ended = false;
  private musicVolume = 1;
  private lastPositionSec = 0;
  private lastPositionAt = 0;
  private durationSec = 0;
  private soundCount = 1;
  private embedGeneration = 0;
  /** This song has made sound since it was loaded, so the phone lets the game start it again without a tap. */
  private unlocked = false;
  /** Pause at 0:00 as soon as the song really starts. */
  private holding = false;
  private blockedTimer = 0;
  private blocked = false;

  trackKey = '';
  title = '';
  /** Uploader / metadata artist and ISRC, when the widget exposes them (BPM lookup hints). */
  artistHint = '';
  isrc = '';
  index = 0;
  error = '';

  constructor(hostId: string, callbacks: SoundCloudCallbacks) {
    this.hostId = hostId;
    this.callbacks = callbacks;
  }

  get isPlaylist(): boolean {
    return this.target?.kind === 'playlist' || this.soundCount > 1;
  }

  sameTarget(other: ScTarget): boolean {
    return Boolean(this.target && this.ready && this.target.canonicalKey === other.canonicalKey);
  }

  async ensure(target: ScTarget): Promise<void> {
    this.error = '';
    this.callbacks.onClearError();
    this.ended = false;
    this.playing = false;
    this.lastPositionSec = 0;
    this.lastPositionAt = performance.now();
    this.unlocked = this.holding = false;
    this.watch(false);

    try {
      await loadSoundCloudApi();
    } catch {
      this.error = 'Could not reach SoundCloud. Check your connection and try again.';
      this.callbacks.onError(this.error);
      throw new Error(this.error);
    }

    const host = document.getElementById(this.hostId);
    if (!host) throw new Error(`Missing #${this.hostId}`);

    this.target = target;
    const SC = scWindow().SC;
    if (!SC?.Widget) throw new Error('SC.Widget missing');

    if (this.widget && this.ready) {
      return new Promise<void>((resolve) => {
        this.widget!.load(target.url, {
          auto_play: false,
          visual: false,
          show_comments: false,
          show_teaser: false,
          buying: false,
          sharing: false,
          download: false,
          hide_related: true,
          color: '#2ee9ff',
          callback: () => {
            this.widget?.setVolume(Math.round(this.musicVolume * 100));
            this.refreshCurrentSound(true);
            resolve();
          },
        });
      });
    }

    host.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.id = `${this.hostId}-iframe`;
    iframe.title = 'SoundCloud player';
    iframe.allow = 'autoplay';
    iframe.setAttribute('scrolling', 'no');
    iframe.setAttribute('frameborder', 'no');
    iframe.src = buildEmbedSrc(target.url);
    host.appendChild(iframe);
    this.iframe = iframe;

    const widget = SC.Widget(iframe);
    this.widget = widget;
    const E = SC.Widget.Events;

    // Each fresh embed gets a generation. If a newer Load replaces this iframe
    // before it reports READY, this embed's callbacks (including its 12 s
    // timeout) must not touch the newer embed's state or show a stale error.
    const generation = ++this.embedGeneration;
    const stale = () => generation !== this.embedGeneration;
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        if (stale()) {
          resolve();
          return;
        }
        this.error = 'SoundCloud player took too long to load. Make sure the track or playlist is public.';
        this.callbacks.onError(this.error);
        reject(new Error(this.error));
      }, 12000);

      widget.bind(E.READY, () => {
        if (stale()) {
          if (!settled) {
            settled = true;
            window.clearTimeout(timer);
            resolve();
          }
          return;
        }
        this.ready = true;
        widget.setVolume(Math.round(this.musicVolume * 100));
        this.refreshSoundsCount();
        this.refreshCurrentSound(true);
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          resolve();
        }
      });

      widget.bind(E.PLAY, () => {
        if (stale()) return;
        this.playing = true;
        this.ended = false;
        this.error = '';
        this.callbacks.onClearError();
        this.lastPositionAt = performance.now();
        this.refreshCurrentSound(false);
      });

      widget.bind(E.PAUSE, () => {
        if (stale()) return;
        this.playing = false;
        this.syncPosition();
      });

      widget.bind(E.PLAY_PROGRESS, (payload: unknown) => {
        if (stale()) return;
        const p = payload as { currentPosition?: number } | undefined;
        if (p && typeof p.currentPosition === 'number') {
          if (p.currentPosition > 0) this.heard();
          if (this.holding) {
            this.holding = false;
            widget.pause();
            this.setVolume(this.musicVolume);
            this.seekTo(0);
            this.playing = false;
            return;
          }
          this.lastPositionSec = Math.max(0, p.currentPosition / 1000);
          this.lastPositionAt = performance.now();
        }
      });

      widget.bind(E.FINISH, () => {
        if (stale()) return;
        this.playing = false;
        this.ended = true;
      });

      widget.bind(E.ERROR, () => {
        if (stale()) return;
        this.playing = false;
        const key = this.trackKey || this.target?.canonicalKey || 'sc:error';
        if (this.isPlaylist) {
          this.callbacks.onTrackUnplayable(key, 'SoundCloud track failed to load');
        } else {
          this.error = 'This SoundCloud track could not be played. It may be private, deleted, or embed-disabled.';
          this.callbacks.onError(this.error);
        }
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          reject(new Error(this.error || 'SoundCloud error'));
        }
      });
    });
  }

  private refreshSoundsCount(): void {
    if (!this.widget || !this.ready) return;
    try {
      this.widget.getSounds((sounds) => {
        if (Array.isArray(sounds) && sounds.length > 0) {
          this.soundCount = sounds.length;
        }
      });
    } catch {
      /* ignore */
    }
  }

  private refreshCurrentSound(forceNotify: boolean): void {
    if (!this.widget || !this.ready) return;
    try {
      this.widget.getCurrentSoundIndex((idx) => {
        if (typeof idx === 'number' && idx >= 0) this.index = idx;
      });
      this.widget.getCurrentSound((sound) => {
        const check = isSoundCloudUnplayable(sound);
        const key = sound?.id
          ? scTrackMetaKey(sound.id)
          : sound?.permalink_url
            ? scTrackMetaKey(sound.permalink_url)
            : this.target?.canonicalKey ?? '';
        if (check.unplayable) {
          this.callbacks.onTrackUnplayable(key || `sc:idx-${this.index}`, check.reason);
          return;
        }
        const nextTitle = sound?.title?.trim() || 'SoundCloud track';
        const nextDur = typeof sound?.duration === 'number' && sound.duration > 0 ? sound.duration / 1000 : 120;
        const changed = key !== this.trackKey || nextTitle !== this.title;
        this.trackKey = key;
        this.title = nextTitle;
        const meta = (sound as unknown as { publisher_metadata?: { artist?: string; isrc?: string }; user?: { username?: string } } | null) || null;
        this.artistHint = (meta?.publisher_metadata?.artist || meta?.user?.username || '').trim();
        this.isrc = (meta?.publisher_metadata?.isrc || '').trim();
        this.durationSec = nextDur;
        if (changed || forceNotify) {
          this.callbacks.onTrackChange(this.trackKey, this.title, this.durationSec, this.index);
        }
      });
    } catch {
      /* ignore */
    }
  }

  private syncPosition(): void {
    if (!this.widget || !this.ready) return;
    try {
      this.widget.getPosition((ms) => {
        if (typeof ms === 'number' && ms >= 0) {
          this.lastPositionSec = ms / 1000;
          this.lastPositionAt = performance.now();
        }
      });
    } catch {
      /* ignore */
    }
  }

  poll(): void {
    if (!this.widget || !this.ready || !this.playing) return;
    if (performance.now() - this.lastPositionAt > 450) {
      this.syncPosition();
    }
  }

  displayTime(): number {
    if (!this.playing) return this.lastPositionSec;
    const dt = Math.max(0, (performance.now() - this.lastPositionAt) / 1000);
    return this.lastPositionSec + Math.min(dt, 0.5);
  }

  duration(): number {
    return this.durationSec;
  }

  isPlaying(): boolean {
    return this.playing;
  }

  consumeEnded(): boolean {
    if (!this.ended) return false;
    this.ended = false;
    return true;
  }

  play(): void {
    if (!this.widget || !this.ready) return;
    this.ended = false;
    if (this.holding) {
      this.holding = false;
      this.setVolume(this.musicVolume);
    }
    this.widget.play();
    this.watch(true);
  }

  pause(): void {
    this.watch(false);
    if (!this.widget || !this.ready) return;
    this.playing = false;
    this.widget.pause();
    if (this.holding) {
      this.holding = false;
      this.setVolume(this.musicVolume);
    }
  }

  /**
   * Keeps the song at 0:00 through the countdown, after a play() made by the player's own tap.
   * Phones only let that first start happen from a tap. Pausing before any sound came out used to
   * waste it, and the start on GO was blocked. So the song first runs silently, then waits.
   */
  holdAtStart(): void {
    if (!this.widget || !this.ready) return;
    if (this.unlocked) {
      this.pause();
      return;
    }
    this.watch(false);
    this.playing = false;
    this.holding = true;
    this.widget.setVolume(0);
  }

  /** The start is still waiting for the phone's permission, so a tap should call retry(). */
  get waiting(): boolean {
    return this.holding || this.blocked;
  }

  /** Call from inside a tap or key press. */
  retry(): void {
    if (this.widget && this.ready && this.waiting) this.widget.play();
  }

  private heard(): void {
    this.unlocked = true;
    this.watch(false);
  }

  private watch(on: boolean): void {
    if (this.blockedTimer) window.clearTimeout(this.blockedTimer);
    this.blockedTimer = on ? window.setTimeout(() => this.setBlocked(true), BLOCKED_AFTER_MS) : 0;
    if (!on) this.setBlocked(false);
  }

  private setBlocked(blocked: boolean): void {
    if (this.blocked === blocked) return;
    this.blocked = blocked;
    this.callbacks.onBlocked(blocked);
  }

  seekTo(seconds: number): void {
    if (!this.widget || !this.ready) return;
    const clamped = Math.max(0, seconds);
    this.lastPositionSec = clamped;
    this.lastPositionAt = performance.now();
    this.ended = false;
    this.widget.seekTo(Math.round(clamped * 1000));
  }

  seekZero(): void {
    this.seekTo(0);
  }

  setVolume(vol01: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol01));
    if (!this.widget || !this.ready) return;
    try {
      this.widget.setVolume(Math.round(this.musicVolume * 100));
    } catch {
      /* ignore */
    }
  }

  next(): void {
    if (!this.widget || !this.ready) return;
    this.ended = false;
    this.lastPositionSec = 0;
    this.lastPositionAt = performance.now();
    this.widget.next();
    window.setTimeout(() => this.refreshCurrentSound(true), 350);
  }

  prev(): void {
    if (!this.widget || !this.ready) return;
    this.ended = false;
    this.lastPositionSec = 0;
    this.lastPositionAt = performance.now();
    this.widget.prev();
    window.setTimeout(() => this.refreshCurrentSound(true), 350);
  }

  playAt(index: number): void {
    if (!this.widget || !this.ready) return;
    this.ended = false;
    this.lastPositionSec = 0;
    this.lastPositionAt = performance.now();
    this.widget.skip(Math.max(0, index));
    window.setTimeout(() => this.refreshCurrentSound(true), 350);
  }

  destroy(): void {
    this.widget = null;
    this.iframe?.remove();
    this.iframe = null;
    this.ready = false;
    this.playing = false;
  }
}
