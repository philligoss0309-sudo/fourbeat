import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BLOCKED_AFTER_MS, SoundCloudPlayer } from './soundcloud';

/** A widget with a phone's rule: sound may first start only from a tap, and takes a moment to arrive. */
function fakeWidget() {
  const on: Record<string, (p?: unknown) => void> = {};
  const log: string[] = [];
  const w = {
    tap: false, allowed: false, running: false, volume: 100, log, on,
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
    bind: (e: string, f: (p?: unknown) => void) => { on[e] = f; },
    unbind: () => undefined,
    play() {
      if (!w.tap && !w.allowed) return;
      clearTimeout(w.timer);
      w.timer = setTimeout(() => { w.running = w.allowed = true; on.play(); on.progress({ currentPosition: 40 }); }, 400);
    },
    pause() { clearTimeout(w.timer); if (w.running) on.pause(); w.running = false; },
    seekTo: (ms: number) => { log.push(`seek ${ms}`); },
    setVolume: (v: number) => { w.volume = v; },
    load: () => undefined, toggle: () => undefined, next: () => undefined, prev: () => undefined, skip: () => undefined,
    getPosition: () => undefined, getDuration: () => undefined, getCurrentSound: () => undefined,
    getCurrentSoundIndex: () => undefined, getSounds: () => undefined, isPaused: () => undefined,
  };
  return w;
}

describe('SoundCloud start on a phone', () => {
  let widget: ReturnType<typeof fakeWidget>;
  let blocked: boolean[];
  let sc: SoundCloudPlayer;
  const byTap = (run: () => void): void => { widget.tap = true; run(); widget.tap = false; };

  beforeEach(async () => {
    vi.useFakeTimers();
    widget = fakeWidget();
    blocked = [];
    const Events = { READY: 'ready', PLAY: 'play', PAUSE: 'pause', FINISH: 'finish', PLAY_PROGRESS: 'progress', LOAD_PROGRESS: 'load', ERROR: 'error' };
    const el = () => ({ setAttribute: () => undefined, appendChild: () => undefined, innerHTML: '' });
    vi.stubGlobal('window', { SC: { Widget: Object.assign(() => widget, { Events }) }, setTimeout, clearTimeout });
    vi.stubGlobal('document', { getElementById: el, createElement: el });
    sc = new SoundCloudPlayer('host', {
      onTrackChange: () => undefined, onTrackUnplayable: () => undefined, onError: () => undefined, onClearError: () => undefined,
      onBlocked: (b) => blocked.push(b),
    });
    const loaded = sc.ensure({ kind: 'track', url: 'https://soundcloud.com/a/b', canonicalKey: 'k' } as never);
    await Promise.resolve();
    await Promise.resolve();
    widget.on.ready();
    await loaded;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('plays on GO after one tap, and stays silent at 0:00 until then', () => {
    byTap(() => { sc.play(); sc.holdAtStart(); });
    expect(widget.volume).toBe(0);
    vi.advanceTimersByTime(3000);
    expect(widget.running).toBe(false);
    expect(widget.log.at(-1)).toBe('seek 0');
    sc.play(); // GO comes from a timer, not a tap
    expect(widget.volume).toBe(100);
    vi.advanceTimersByTime(3000);
    expect(widget.running).toBe(true);
    expect(blocked).toEqual([]);
  });

  it('asks for a tap when the phone still blocks it, and any tap starts it', () => {
    sc.play();
    sc.holdAtStart();
    vi.advanceTimersByTime(3000);
    sc.play();
    vi.advanceTimersByTime(BLOCKED_AFTER_MS);
    expect(blocked).toEqual([true]);
    byTap(() => sc.retry());
    vi.advanceTimersByTime(500);
    expect(widget.running).toBe(true);
    expect(blocked).toEqual([true, false]);
  });

  it('keeps the volume when paused or released before any sound came', () => {
    byTap(() => { sc.play(); sc.holdAtStart(); });
    sc.pause();
    expect(widget.volume).toBe(100);
    byTap(() => { sc.play(); sc.holdAtStart(); });
    sc.play();
    vi.advanceTimersByTime(500);
    expect([widget.volume, widget.running]).toEqual([100, true]);
  });
});
