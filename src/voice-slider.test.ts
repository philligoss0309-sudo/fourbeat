import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { VoiceBarks, voicePercentToGain } from './barks';

class FakeParam {
  value = 1;
  setValueAtTime(v: number) {
    this.value = v;
  }
}
class FakeGain {
  gain = new FakeParam();
  connect() {}
}
class FakeSource {
  buffer: unknown = null;
  onended: (() => void) | null = null;
  connect() {}
  start() {}
  stop() {}
}
class FakeMediaSource {
  connect() {}
  disconnect() {}
}
const gains: FakeGain[] = [];
class FakeCtx {
  state = 'running';
  currentTime = 0;
  destination = {};
  createGain() {
    const g = new FakeGain();
    gains.push(g);
    return g;
  }
  createBufferSource() {
    return new FakeSource();
  }
  createMediaElementSource(el: FakeAudio) {
    if (el.sourced) throw new Error('already connected');
    el.sourced = true;
    return new FakeMediaSource();
  }
  decodeAudioData(_bytes: ArrayBuffer, ok: (b: unknown) => void) {
    ok({ duration: 0.5 });
  }
  resume() {
    return Promise.resolve();
  }
}
class FakeAudio {
  src = '';
  preload = '';
  volume = 1;
  currentTime = 0;
  paused = true;
  sourced = false;
  constructor(src?: string) {
    if (src) this.src = src;
    audios.push(this);
  }
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  addEventListener() {}
}
let audios: FakeAudio[] = [];

beforeEach(() => {
  gains.length = 0;
  audios = [];
  vi.stubGlobal('window', {
    AudioContext: FakeCtx,
    location: { href: 'https://example.test/fourbeat/' },
    setTimeout,
  });
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('fetch', async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
});
afterEach(() => vi.unstubAllGlobals());

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('voicePercentToGain', () => {
  it('maps the 0-100 slider to a 0-1 gain', () => {
    expect(voicePercentToGain(0)).toBe(0);
    expect(voicePercentToGain(25)).toBe(0.25);
    expect(voicePercentToGain(50)).toBe(0.5);
    expect(voicePercentToGain(75)).toBe(0.75);
    expect(voicePercentToGain(85)).toBe(0.85);
    expect(voicePercentToGain(100)).toBe(1);
  });
  it('clamps out-of-range and bad values', () => {
    expect(voicePercentToGain(-10)).toBe(0);
    expect(voicePercentToGain(150)).toBe(1);
    expect(voicePercentToGain(Number.NaN)).toBe(0);
  });
});

describe('VoiceBarks slider scaling', () => {
  it('scales the Web Audio countdown call-out gain node with the slider', () => {
    const b = new VoiceBarks();
    b.unlockCallouts();
    expect(gains.length).toBe(1);
    for (const [pct, g] of [[0, 0], [25, 0.25], [50, 0.5], [75, 0.75], [100, 1]] as const) {
      b.setVolume(voicePercentToGain(pct));
      expect(b.voiceGainTelemetry().calloutGainNode).toBeCloseTo(g, 6);
    }
  });

  it('scales character bark elements (routed through the voices gain node)', () => {
    const b = new VoiceBarks();
    b.unlock();
    for (const [pct, g] of [[0, 0], [25, 0.25], [50, 0.5], [75, 0.75], [100, 1]] as const) {
      b.setVolume(voicePercentToGain(pct));
      b.play('neon-hype');
      const t = b.voiceGainTelemetry();
      const neon = t.barks.find((x) => x.name === 'neon-hype')!;
      expect(neon.routed).toBe(true);
      expect(neon.effectiveGain).toBeCloseTo(g, 6);
      expect(t.calloutGainNode).toBeCloseTo(g, 6);
    }
  });

  it('falls back to element volume when MediaElementSource is unavailable', () => {
    (FakeCtx.prototype as unknown as { createMediaElementSource?: unknown }).createMediaElementSource = undefined;
    const saved = FakeCtx.prototype.createMediaElementSource;
    try {
      const b = new VoiceBarks();
      b.unlock();
      b.setVolume(voicePercentToGain(25));
      b.play('ginger-peak');
      const g = b.voiceGainTelemetry().barks.find((x) => x.name === 'ginger-peak')!;
      expect(g.routed).toBe(false);
      expect(g.elementVolume).toBeCloseTo(0.25, 6);
    } finally {
      FakeCtx.prototype.createMediaElementSource = saved;
    }
  });

  it('scales the HTMLAudio call-out fallback element', async () => {
    const b = new VoiceBarks();
    b.setVolume(voicePercentToGain(50));
    // Force the element fallback by making decode fail.
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }));
    b.scheduleCallout('countdown-go', 0);
    await flush();
    await flush();
    const fallback = audios[audios.length - 1];
    expect(b.calloutLog.at(-1)?.path).toBe('element');
    const eff = fallback.sourced ? b.voiceGainTelemetry().calloutGainNode : fallback.volume;
    expect(eff).toBeCloseTo(0.5, 6);
  });

  it('mutes call-outs and barks at slider 0', async () => {
    const b = new VoiceBarks();
    b.unlock();
    b.setVolume(voicePercentToGain(0));
    b.scheduleCallout('countdown-3', 0);
    b.play('sage-hype');
    await flush();
    expect(b.calloutLog.length).toBe(0);
    expect(audios.every((a) => a.paused)).toBe(true);
  });

  it('main.ts converts the stored 0-100 voices setting before calling setVolume', () => {
    const main = readFileSync('src/main.ts').toString('utf8');
    expect(main).toContain('barks.setVolume(voicePercentToGain(visuals.voiceVolume))');
    expect(main).not.toContain('barks.setVolume(visuals.voiceVolume)');
  });
});
