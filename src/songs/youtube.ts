import type { YtTarget } from './parseUrl';
import { isAppleTouchDevice } from '../app/pwa';
import { nearestYoutubeRate, type PracticeRate } from '../versions/v12';

interface YtPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  nextVideo(): void;
  previousVideo(): void;
  cueVideoById(videoId: string): void;
  cuePlaylist(args: { list: string; index?: number }): void;
  getPlaylist?(): string[] | null;
  stopVideo?(): void;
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
const YT_UNSTARTED = -1;

/** How often, and for how long, to check that the embed really loaded the requested target. */
const VERIFY_STEP_MS = 500;
const VERIFY_DEADLINE_MS = 10000;
const VERIFY_RESEND_MS = [2500, 5000];
/**
 * A Play tapped in the first moments of a new embed can leave the video unstarted for good on
 * iPhone-size WebKit, and no scripted retry revives it. On iPhone and iPad only, hold Play back
 * until this long after ready. Desktop never showed it, so it is not made to wait.
 */
export const EMBED_SETTLE_MS = 1500;
/** Still unstarted this long after Play: tell the player to tap the video. */
const START_NOTICE_MS = 8000;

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
  /** Play was asked for some seconds ago and the video still has not started. */
  onStartStalled: (() => void) | null = null;
  private startNotice = 0;
  private readyAt = 0;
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
  /** True when the embed was last opened or cued with a playlist. */
  private playlistLoaded = false;
  /** Playlist contents just before the last cue; null when the embed was created with the target. */
  private listBeforeCue: string | null = null;
  /** Last target the embed was seen to have loaded. */
  private confirmedKey = '';
  /** Set once Play is pressed, so a late check never re-cues over playback. */
  private playRequested = false;
  /** True from the start of create() until the embed reports ready or fails. */
  private creating = false;
  /** The last cue is known to have reached the embed. */
  private landed = false;
  /** A Load arrived before the embed was ready; apply its target on ready. */
  private cueWhenReady = false;
  /** Target the embed was created with. */
  private openedTarget: YtTarget | null = null;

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

    if (!this.player && !this.creating) {
      this.creating = true;
      try {
        await this.create();
      } finally {
        this.creating = false;
      }
    } else if (!this.ready) {
      // The embed exists but has not reported ready yet (for example the
      // default playlist is still loading when the player taps Load).
      // Cueing now makes YouTube report an error and drops the request, so
      // remember it; onReady applies the latest target.
      this.cueWhenReady = true;
    } else this.applyCue();
  }

  /** True while the embed may still hold the previous song instead of the requested one. */
  private stillMissing(): boolean {
    if (!this.player || !this.target || this.landed) return false;
    if (!this.ready) return true;
    const { loaded, missing } = this.targetStatus(this.target);
    return !loaded && missing;
  }

  /** True while a newly created embed is not yet safe to start. */
  private settling(): boolean {
    if (!this.player || !isAppleTouchDevice(navigator)) return false;
    return !this.ready || performance.now() - this.readyAt < EMBED_SETTLE_MS;
  }

  /**
   * Call before Play. Waits only briefly, so the tap still counts as the gesture that starts
   * video on iPhone. False means Play would start the wrong song, or not start at all.
   */
  async readyToPlay(waitMs = 800): Promise<boolean> {
    const busy = () => this.stillMissing() || this.settling();
    for (let waited = 0; busy() && waited < waitMs; waited += 100) {
      await new Promise((done) => window.setTimeout(done, 100));
    }
    if (!busy()) return true;
    // The automatic re-sends are over, so ask once more.
    if (this.ready && !this.watchdog && this.stillMissing()) this.applyCue();
    return false;
  }

  play(): void {
    this.playRequested = true;
    this.latched = false;
    this.primed = false;
    this.endedFlag = false;
    try {
      this.player?.playVideo();
    } catch {
      /* player not ready */
    }
    this.clearStartNotice();
    this.startNotice = window.setTimeout(() => {
      this.startNotice = 0;
      const { state } = this.loadedState();
      if (!this.error && (state === YT_UNSTARTED || state === YT_CUED)) this.onStartStalled?.();
    }, START_NOTICE_MS);
  }

  private clearStartNotice(): void {
    if (this.startNotice) window.clearTimeout(this.startNotice);
    this.startNotice = 0;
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
    this.clearStartNotice();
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
      this.openedTarget = this.target;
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
            this.readyAt = performance.now();
            this.setVolume(this.desiredVolume);
            const opened = this.openedTarget;
            const changed = !!this.target && (!opened || opened.kind !== this.target.kind || opened.id !== this.target.id);
            if (this.cueWhenReady || changed) {
              this.cueWhenReady = false;
              this.applyCue();
            } else if (this.openedWithTarget) {
              this.listBeforeCue = null;
              this.playRequested = false;
              this.armWatchdog();
            }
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
        this.playlistLoaded = true;
      } else if (this.target?.kind === 'video') {
        options.videoId = this.target.id;
        this.openedWithTarget = true;
        this.playlistLoaded = false;
      }
      this.player = new YT.Player('yt-player', options);
    });
  }

  private applyCue(): void {
    if (!this.player || !this.target) return;
    this.primed = false;
    this.endedFlag = false;
    this.playRequested = false;
    this.clearError();
    this.listBeforeCue = this.playlistKey();
    if (!this.sendCue()) {
      this.fail('empty');
      return;
    }
    this.armWatchdog();
  }

  private sendCue(): boolean {
    if (!this.player || !this.target) return false;
    try {
      if (this.target.kind === 'playlist') {
        // YouTube ignores cuePlaylist() while the player is already showing a
        // playlist (e.g. the default Do No Harm playlist), so the old playlist
        // stayed on screen while the new one was reported ready. Leaving
        // playlist mode first with stopVideo() makes the cue take effect.
        // stopVideo() does not start playback.
        if (this.playlistLoaded) {
          try {
            this.player.stopVideo?.();
          } catch {
            /* older embed */
          }
        }
        this.player.cuePlaylist({ list: this.target.id, index: 0 });
        this.playlistLoaded = true;
      } else {
        this.player.cueVideoById(this.target.id);
        this.playlistLoaded = false;
      }
    } catch {
      return false;
    }
    return true;
  }

  private onState(state: number): void {
    if (state === YT_PLAYING) this.clearError();
    // A very slow cue can land after the check gave up; drop the stale banner.
    if (state === YT_CUED && this.errorCode === 'empty' && this.target && this.targetStatus(this.target).loaded) {
      this.clearError();
    }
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
      this.onVideo?.(this.videoId, this.title);
    }
  }

  private playlistKey(): string {
    try {
      return this.player?.getPlaylist?.()?.join(',') ?? '';
    } catch {
      return '';
    }
  }

  private loadedState(): { id: string; title: string; state: number } {
    try {
      const data = this.player?.getVideoData();
      return {
        id: data?.video_id || '',
        title: data?.title || '',
        state: this.player?.getPlayerState() ?? YT_UNSTARTED,
      };
    } catch {
      return { id: '', title: '', state: YT_UNSTARTED };
    }
  }

  /** Whether the embed holds the target (loaded), or clearly does not (missing). */
  private targetStatus(target: YtTarget): { loaded: boolean; missing: boolean } {
    const now = this.loadedState();
    if (target.kind === 'video') {
      const loaded = now.id === target.id && (!!now.title || now.state !== YT_UNSTARTED);
      return { loaded, missing: !loaded };
    }
    const list = this.playlistKey();
    let empty = false;
    try {
      const raw = this.player?.getPlaylist?.();
      empty = Array.isArray(raw) && raw.length === 0;
    } catch {
      /* player not ready */
    }
    const key = `${target.kind}:${target.id}`;
    const stale = !!list && list === this.listBeforeCue && key !== this.confirmedKey;
    const loaded = this.listBeforeCue === null ? !!now.id : !!list && !stale;
    // Some embeds report the playlist contents late (null); a video id is enough
    // then. An empty list is a playlist that does not exist.
    return { loaded, missing: stale || (!list && (empty || !now.id)) };
  }

  /**
   * The embed can silently ignore a cue and keep showing the previous song, and
   * a playlist opened with the embed reports no state change. So ask the player
   * what it holds, re-send an ignored cue, and only report an error if the
   * requested target never shows up.
   */
  private armWatchdog(): void {
    this.landed = false;
    if (this.watchdog) window.clearTimeout(this.watchdog);
    const target = this.target;
    if (!target) return;
    const key = `${target.kind}:${target.id}`;
    let elapsed = 0;
    const check = () => {
      this.watchdog = 0;
      if (this.error) return;
      const { loaded, missing } = this.targetStatus(target);
      elapsed += VERIFY_STEP_MS;
      if (loaded || (elapsed >= VERIFY_DEADLINE_MS && !missing)) {
        this.confirmedKey = key;
        this.landed = true;
        this.readVideo();
        return;
      }
      if (elapsed >= VERIFY_DEADLINE_MS) {
        this.fail('empty');
        return;
      }
      if (!this.playRequested && VERIFY_RESEND_MS.includes(elapsed)) this.sendCue();
      this.watchdog = window.setTimeout(check, VERIFY_STEP_MS);
    };
    this.watchdog = window.setTimeout(check, VERIFY_STEP_MS);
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
