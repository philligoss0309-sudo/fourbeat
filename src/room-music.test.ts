import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SynthEngine } from './audio';
import { OPEN_TONE, ROOM_SOUND } from './room-music';

class FakeAudio {
  src = '';
  volume = 1;
  currentTime = 0;
  paused = true;
  readyState = 4;
  addEventListener(): void {}
  play(): Promise<void> {
    this.paused = false;
    return Promise.resolve();
  }
  pause(): void {
    this.paused = true;
  }
}

const made: FakeAudio[] = [];
const filters: Array<{ type: string; Q: { value: number }; frequency: { value: number; to: number[]; setTargetAtTime(v: number): void }; connect(): void }> = [];
let routed = 0;

function engine(state: string): SynthEngine {
  const e = new SynthEngine();
  e.preloadFile = () => {};
  e.ctx = {
    state,
    currentTime: 0,
    destination: {},
    createBiquadFilter: () => {
      const to: number[] = [];
      const filter = { type: '', Q: { value: 0 }, frequency: { value: 0, to, setTargetAtTime: (v: number) => void to.push(v) }, connect: () => {} };
      filters.push(filter);
      return filter;
    },
    createMediaElementSource: () => {
      routed += 1;
      return { connect: () => {} };
    },
  } as unknown as AudioContext;
  e.startChorusPreview('song.mp3', { startSec: 10, endSec: 20, fadeSec: 0.3 });
  return e;
}

describe('music behind the other screens', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    made.length = filters.length = routed = 0;
    vi.stubGlobal('window', globalThis);
    vi.stubGlobal('Audio', class extends FakeAudio {
      constructor() {
        super();
        made.push(this);
      }
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('leaves the menu music a plain element until a screen puts a wall in front of it', () => {
    const e = engine('running');
    e.setPreviewTone(OPEN_TONE);
    expect(routed).toBe(0);
    e.setPreviewTone(ROOM_SOUND.stop.tone);
    e.setPreviewTone(OPEN_TONE);
    expect(routed).toBe(1); // an element can only be routed once
    expect(filters[0]!.frequency.to).toEqual([ROOM_SOUND.stop.tone, OPEN_TONE]);
    expect(made).toHaveLength(1); // the song never restarts between the menu and the screen
  });

  it('does not route a song into a stopped audio clock, which would silence it', () => {
    engine('suspended').setPreviewTone(400);
    expect(routed).toBe(0);
  });

  it('fades out and stops when a song starts', () => {
    const e = engine('running');
    e.fadeOutPreview(0.4);
    expect(e.previewTime()).toBeNull();
    expect(made[0]!.paused).toBe(false);
    vi.advanceTimersByTime(600);
    expect(made[0]!.paused).toBe(true);
  });

  it('sounds further away before a stop than after a win', () => {
    expect(ROOM_SOUND.stop.tone).toBeLessThan(ROOM_SOUND.picked.tone);
    expect(ROOM_SOUND.lost.tone).toBeLessThan(ROOM_SOUND.stop.tone);
    expect(ROOM_SOUND.won.tone).toBe(OPEN_TONE);
  });
});
