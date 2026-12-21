import type { YtTarget } from './parseUrl';
import { nearestYoutubeRate, type PracticeRate } from './v12';

interface YtPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  nextVideo(): void;
  previousVideo(): void;
  cueVideoById(videoId: string): void;
  cuePlaylist(args: { list: string; index?: number }): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getVideoData(): { video_id?: string; title?: string };
  getPlaylistIndex(): number;
  playVideoAt(index: number): void;
  setVolume?(volume: number): void;
  setPlaybackRate?(suggestedRate: number): void;
  destroy(): void;
}

interface YtNamespace {
  Player: new (elementId: string, options: YtPlayerOptions) => YtPlayer;
}

interface YtPlayerOptions {
  width?: string;
  height?: string;
  videoId?: string;
  playerVars?: Record<string, string | number>;
  events?: {
    onReady?: () => void;
    onStateChange?: (event: { data: number }) => void;
    onError?: (event: { data: number }) => void;
  };
}

const YT_ENDED = 0;
const YT_PLAYING = 1;
const YT_CUED = 5;

let apiPromise: Promise<void> | null = null;

type YtWindow = Window & {
  YT?: YtNamespace;
  onYouTubeIframeAPIReady?: () => void;
};

function ytWindow(): YtWindow {
  return window as YtWindow;
}

function loadYtApi(): Promise<void> {
  if (ytWindow().YT?.Player) return Promise.resolve();
  if (apiPromise) return apiPromise;
  apiPromise = new Promise<void>((resolve, reject) => {
    const previous = ytWindow().onYouTubeIframeAPIReady;
    ytWindow().onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve();
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
      apiPromise = null;
      reject(new Error('script'));
    };
    document.head.appendChild(script);
  });
  return apiPromise;
}

export function friendlyYouTubeError(code: number | 'script' | 'timeout' | 'empty'): string {
  if (code === 'script' || code === 'timeout') {
    return "YouTube couldn't be reached. Check your connection, or switch to Instant Play Synth Mode.";
  }
  if (code === 101 || code === 150) {
    return "YouTube refused to play this inside the page. The owner may have disabled embedding, or YouTube is asking for a sign-in. Paste a public YouTube or YouTube Music link, or switch to Instant Play Synth Mode.";
  }
  if (code === 100 || code === 2 || code === 'empty') {
    return 'That video or playlist is private, unlisted, deleted, or unavailable. Paste a public YouTube or YouTube Music link, or switch to Instant Play Synth Mode.';
  }
  return 'YouTube could not play this track. Paste a public YouTube or YouTube Music link, or switch to Instant Play Synth Mode.';
}

/**
 * Visible IFrame player. The game clock interpolates between getCurrentTime()
 * samples so notes stay smooth, and resyncs when the real player seeks or buffers.
 */
export class YouTubePlayer {
  videoId = '';
  title = '';
  isPlaylist = false;
  ready = false;
  error: string | null = null;
  errorCode: number | 'script' | 'timeout' | 'empty' | null = null;
  onVideo: ((id: string, title: string) => void) | null = null;
  onSeek: ((time: number) => void) | null = null;
  onErrorMessage: ((message: string) => void) | null = null;
  onErrorDetail: ((code: number | 'script' | 'timeout' | 'empty', message: string) => void) | null = null;
  private desiredVolume = 85;
  private rate = 1;

  private player: YtPlayer | null = null;
  private target: YtTarget | null = null;
  private primed = false;
  private playing = false;
  private anchorYt = 0;
  private anchorPerf = 0;
  private endedFlag = false;
  private latched = false;
  private latchTime = 0;
  private watchdog = 0;
  private openedWithTarget = false;

  sameTarget(target: YtTarget): boolean {
    return this.target?.kind === target.kind && this.target.id === target.id && this.ready;
  }

  async ensure(target: YtTarget): Promise<void> {
    this.target = target;
    this.isPlaylist = target.kind === 'playlist';
    this.clearError();
    let timeout: number | undefined;
    try {
      await Promise.race([
        loadYtApi(),
        new Promise<void>((_, reject) => {
          timeout = window.setTimeout(() => reject(new Error('timeout')), 12000);
        }),
      ]);
    } catch (error) {
      const reason = error instanceof Error && error.message === 'timeout' ? 'timeout' : 'script';
      this.fail(reason);
      throw error;
    } finally {
      if (timeout) window.clearTimeout(timeout);
    }

    if (!this.player) await this.create();
    else this.applyCue();
  }

  play(): void {
    this.latched = false;
    this.primed = false;
    this.endedFlag = false;
    try {
      this.player?.playVideo();
    } catch {
      /* player not ready */
    }
  }

  setVolume(pct: number): void {
    const safe = Number.isFinite(pct) ? Math.round(Math.max(0, Math.min(100, pct))) : 85;
    this.desiredVolume = safe;
    try {
      this.player?.setVolume?.(safe);
    } catch {
      /* iOS Safari or unready player */
    }
  }

  pause(): void {
    this.playing = false;
    try {
      this.player?.pauseVideo();
    } catch {
      /* player not ready */
    }
  }

  latchPause(): void {
    this.latchTime = this.currentTime();
    this.latched = true;
    this.pause();
  }

  unlatch(): void {
    this.latched = false;
    this.primed = false;
  }

  seekZero(): void {
    this.seekTo(0);
  }

  seekTo(seconds: number): void {
    const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    this.latched = false;
    this.primed = false;
    this.endedFlag = false;
    this.anchorYt = safe;
    this.anchorPerf = performance.now();
    try {
      this.player?.seekTo(safe, true);
    } catch {
      /* player not ready */
    }
  }

  setPlaybackRate(rate: PracticeRate): void {
    const mapped = nearestYoutubeRate(rate);
    this.rate = mapped;
    this.primed = false;
    try {
      this.player?.setPlaybackRate?.(mapped);
    } catch {
      /* player not ready */
    }
  }

  next(): void {
    try {
      this.player?.nextVideo();
    } catch {
      /* not a playlist */
    }
  }

  previous(): void {
    try {
      this.player?.previousVideo();
    } catch {
      /* not a playlist */
    }
  }

  playlistIndex(): number {
    try {
      const index = this.player?.getPlaylistIndex();
      return Number.isFinite(index) ? (index as number) : 0;
    } catch {
      return 0;
    }
  }

  playAt(index: number): void {
    this.latched = false;
    this.primed = false;
    this.endedFlag = false;
    try {
      this.player?.playVideoAt(index);
    } catch {
      /* not a playlist */
    }
  }

  poll(): number {
    if (this.latched) return this.latchTime;
    if (!this.player) return 0;
    let raw = 0;
    let state = -1;
    try {
      raw = this.player.getCurrentTime() || 0;
      state = this.player.getPlayerState();
    } catch {
      return this.currentTime();
    }
    if (state === YT_PLAYING || state === YT_CUED || state === YT_ENDED) this.readVideo();
    const playing = state === YT_PLAYING;
    const now = performance.now();
    if (!this.primed) {
      this.anchorYt = raw;
      this.anchorPerf = now;
      this.playing = playing;
      this.primed = true;
      return this.currentTime();
    }
    if (!playing) {
      this.playing = false;
      this.anchorYt = raw;
      this.anchorPerf = now;
      return raw;
    }
    const expected = this.anchorYt + (this.playing ? ((now - this.anchorPerf) / 1000) * this.rate : 0);
    const drift = raw - expected;
    if (!this.playing || Math.abs(drift) > 0.28) {
      const jumped = this.playing && Math.abs(drift) > 0.28;
      this.anchorYt = raw;
      this.anchorPerf = now;
      this.playing = true;
      if (jumped) this.onSeek?.(raw);
      return this.currentTime();
    }
    if (Math.abs(drift) > 0.045) this.anchorYt += drift * 0.5;
    this.playing = true;
    return this.currentTime();
  }

  displayTime(): number {
    if (this.latched) return this.latchTime;
    return this.currentTime();
  }

  duration(): number {
    try {
      return this.player?.getDuration() || 0;
    } catch {
      return 0;
    }
  }

  isPlaying(): boolean {
    try {
      return this.player?.getPlayerState() === YT_PLAYING;
    } catch {
      return false;
    }
  }

  consumeEnded(): boolean {
    if (!this.endedFlag) return false;
    this.endedFlag = false;
    return true;
  }

  private currentTime(): number {
    if (!this.playing) return this.anchorYt;
    return this.anchorYt + ((performance.now() - this.anchorPerf) / 1000) * this.rate;
  }

  private create(): Promise<void> {
    const YT = ytWindow().YT;
    const mount = document.getElementById('yt-player');
    if (!YT || !mount) return Promise.reject(new Error('script'));
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const timeout = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        this.fail('timeout');
        reject(new Error('timeout'));
      }, 12000);
      const playerVars: Record<string, string | number> = {
        autoplay: 0,
        controls: 1,
        disablekb: 1,
        fs: 0,
        modestbranding: 1,
        rel: 0,
        playsinline: 1,
        enablejsapi: 1,
        iv_load_policy: 3,
        // Host only. On Pages this is https://philligoss0309-sudo.github.io, not the /fourbeat/ path.
        origin: window.location.origin,
      };
      const options: YtPlayerOptions = {
        width: '100%',
        height: '100%',
        playerVars,
        events: {
          onReady: () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timeout);
            this.ready = true;
            this.setVolume(this.desiredVolume);
            if (this.openedWithTarget) this.armWatchdog();
            else this.applyCue();
            resolve();
          },
          onStateChange: (event) => this.onState(event.data),
          onError: (event) => this.fail(event.data),
        },
      };
      if (this.target?.kind === 'playlist') {
        playerVars.listType = 'playlist';
        playerVars.list = this.target.id;
        this.openedWithTarget = true;
      } else if (this.target?.kind === 'video') {
        options.videoId = this.target.id;
        this.openedWithTarget = true;
      }
      this.player = new YT.Player('yt-player', options);
    });
  }

  private applyCue(): void {
    if (!this.player || !this.target) return;
    this.primed = false;
    this.endedFlag = false;
    this.clearError();
    try {
      if (this.target.kind === 'playlist') this.player.cuePlaylist({ list: this.target.id, index: 0 });
      else this.player.cueVideoById(this.target.id);
    } catch {
      this.fail('empty');
      return;
    }
    this.armWatchdog();
  }

  private onState(state: number): void {
    if (state === YT_PLAYING) this.clearError();
    if (state === YT_ENDED) {
      this.endedFlag = true;
      this.playing = false;
    }
    if (state === YT_PLAYING || state === YT_CUED || state === YT_ENDED) this.readVideo();
  }

  private readVideo(): void {
    if (!this.player) return;
    let id = '';
    let title = '';
    try {
      const data = this.player.getVideoData();
      id = data?.video_id || '';
      title = (data?.title || '').trim();
    } catch {
      return;
    }
    if (!id) return;
    const idChanged = id !== this.videoId;
    const titleChanged = !!title && title !== this.title;
    this.videoId = id;
    if (title) this.title = title;
    if (idChanged || titleChanged) {
      if (this.watchdog) window.clearTimeout(this.watchdog);
      this.watchdog = 0;
      this.onVideo?.(this.videoId, this.title);
    }
  }

  private armWatchdog(): void {
    if (this.watchdog) window.clearTimeout(this.watchdog);
    this.watchdog = window.setTimeout(() => {
      this.watchdog = 0;
      if (!this.videoId && !this.error) this.fail('empty');
    }, 10000);
  }

  private clearError(): void {
    const had = this.error !== null;
    this.error = null;
    this.errorCode = null;
    if (had) this.onErrorMessage?.('');
  }

  private fail(code: number | 'script' | 'timeout' | 'empty'): void {
    const message = friendlyYouTubeError(code);
    this.error = message;
    this.errorCode = code;
    this.onErrorMessage?.(message);
    this.onErrorDetail?.(code, message);
  }
}
