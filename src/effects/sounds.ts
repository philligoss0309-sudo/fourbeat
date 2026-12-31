/** The sounds of the versus and Tour effects, made from tones and noise when they are needed. No recordings. */
export type EffectSound =
  | 'line' | 'card' | 'impact' | 'part' | 'cut' | 'bigCut' | 'lead' | 'fall' | 'call' | 'tick' | 'lastTick' | 'stamp' | 'win' | 'lose' | 'emote'
  | 'static' | 'arrive' | 'jump' | 'nick' | 'pop' | 'beat' | 'wind' | 'restored' | 'out';

/** These follow the song so closely that they would only sound late on Bluetooth speakers. */
export const TIMED_SOUNDS: ReadonlySet<EffectSound> = new Set(['tick', 'lastTick', 'beat', 'nick']);

/** Loudest the effects may get before the master volume, whatever plays at once. */
export const EFFECT_CEILING = 0.76;

/** Rounds off big hits instead of letting them crackle. */
export function softCurve(size = 1025): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(size);
  const half = (size - 1) / 2;
  for (let i = 0; i < size; i += 1) curve[i] = (Math.tanh(((i - half) / half) * 1.6) * EFFECT_CEILING) / Math.tanh(1.6);
  return curve;
}

export class EffectSounds {
  private readonly bus: AudioNode;
  private readonly level: GainNode;
  private crushed: WaveShaperNode | null = null;

  constructor(private readonly ctx: BaseAudioContext, out: AudioNode, private readonly noise: AudioBuffer) {
    const squash = ctx.createDynamicsCompressor();
    squash.threshold.value = -10;
    squash.ratio.value = 5;
    const trim = ctx.createGain();
    trim.gain.value = 0.62;
    const soft = ctx.createWaveShaper();
    soft.curve = softCurve();
    this.level = ctx.createGain();
    squash.connect(trim);
    trim.connect(soft);
    soft.connect(this.level);
    this.level.connect(out);
    this.bus = squash;
  }

  setLevel(ratio: number): void {
    this.level.gain.value = ratio;
  }

  private env(volume: number, length: number, at: number, attack: number, pan: readonly [number, number] | null): readonly [GainNode, number] {
    const { ctx } = this;
    const t = ctx.currentTime + at;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    if (pan && typeof ctx.createStereoPanner === 'function') {
      const side = ctx.createStereoPanner();
      side.pan.setValueAtTime(pan[0], t);
      side.pan.linearRampToValueAtTime(pan[1], t + length);
      gain.connect(side);
      side.connect(this.bus);
    } else gain.connect(this.bus);
    return [gain, t];
  }

  private tone(from: number, to: number, length: number, volume: number, type: OscillatorType = 'sine', at = 0, pan = 0): void {
    const [gain, t] = this.env(volume, length, at, 0.003, pan ? [pan, pan] : null);
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    osc.connect(gain);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }

  private hiss(from: number, to: number, length: number, volume: number, q = 1, at = 0, panFrom = 0, panTo = 0, attack = 0.004): void {
    const [gain, t] = this.env(volume, length, at, attack, panFrom || panTo ? [panFrom, panTo] : null);
    const source = this.ctx.createBufferSource();
    const band = this.ctx.createBiquadFilter();
    source.buffer = this.noise;
    source.loop = true;
    band.type = 'bandpass';
    band.Q.value = q;
    band.frequency.setValueAtTime(from, t);
    band.frequency.exponentialRampToValueAtTime(to, t + length);
    source.connect(band);
    band.connect(gain);
    source.start(t, Math.random() * 0.5);
    source.stop(t + length + 0.02);
  }

  private chord(root: number, notes: readonly number[], length: number, volume: number, at = 0, pan = 0): void {
    for (const n of notes) for (const detune of [0.995, 1.006]) this.tone(root * 2 ** (n / 12) * detune, root * 2 ** (n / 12) * detune * 0.997, length, volume / notes.length, 'sawtooth', at, pan);
  }

  private stutter(count: number, volume: number, pan: number): void {
    for (let i = 0; i < count; i += 1) {
      this.hiss(900 + 700 * ((i * 7) % 4), 500, 0.035, volume, 2.5, i * 0.052, pan, pan);
      this.tone(190 - i * 18, 90, 0.04, volume * 0.4, 'square', i * 0.052, pan);
    }
  }

  /** A dancer's own line with Static over it: slowed, crushed and full of gaps. */
  broken(line: AudioBuffer, volume: number): void {
    const { ctx } = this;
    const t = ctx.currentTime;
    if (!this.crushed) {
      this.crushed = ctx.createWaveShaper();
      this.crushed.curve = Float32Array.from({ length: 1024 }, (_, i) => Math.max(-0.8, Math.min(0.8, Math.round(((i - 512) / 512) * 9) / 5)));
      this.crushed.connect(this.bus);
    }
    const source = ctx.createBufferSource();
    const gate = ctx.createGain();
    source.buffer = line;
    for (let i = 0; i < Math.ceil(line.duration / 0.04); i += 1) {
      gate.gain.setValueAtTime(volume * (i % 5 === 3 ? 0.1 : 1), t + i * 0.055);
      source.playbackRate.setValueAtTime(i % 7 === 4 ? 0.6 : 0.78, t + i * 0.055);
    }
    source.connect(gate);
    gate.connect(this.crushed);
    source.start(t);
    this.hiss(1800, 900, 0.7, 0.14, 0.7);
  }

  /** `side` 1 comes from the rival's side, a little quieter. */
  play(name: EffectSound, side: 0 | 1 = 0): void {
    const s = side ? 1 : -1;
    const v = side ? 0.55 : 1;
    switch (name) {
      case 'line':
        this.hiss(500, 9000, 0.26, 0.5, 1.2, 0, -0.9, 0.9, 0.2);
        this.tone(90, 420, 0.26, 0.14, 'sawtooth');
        break;
      case 'card':
        this.hiss(6000, 700, 0.16, 0.8, 0.8, 0, s * 0.9, -s * 0.2);
        this.tone(150, 42, 0.3, 0.8);
        this.chord(side ? 247 : 220, [0, 7, 12], 0.32, 0.5, 0, s * 0.4);
        break;
      case 'impact':
        this.tone(170, 27, 1.1, 1);
        this.hiss(9000, 250, 0.55, 1, 0.5);
        this.chord(110, [0, 7, 12, 15, 19, 24], 0.95, 0.85);
        this.chord(110, [3, 10, 15, 22, 27], 0.7, 0.55, 0.16);
        break;
      case 'part':
        this.hiss(300, 7000, 0.34, 0.6, 0.8, 0, 0, 0, 0.2);
        break;
      case 'cut':
      case 'bigCut': {
        const big = name === 'bigCut';
        this.hiss(9000, 1200, 0.11, 0.75 * v, 1.4, 0, s, -s * 0.3);
        this.tone(3100, 2500, 0.16, 0.09 * v, 'square', 0, s * 0.5);
        this.tone(200, 55, 0.2, 0.7 * v, 'sine', 0.05);
        this.chord(330, big ? [0, 7, 12, 16] : [0, 7, 12], 0.28, 0.5 * v, 0.05, s * 0.4);
        if (big) this.chord(440, [0, 7, 12, 16], 0.34, 0.45 * v, 0.16);
        break;
      }
      case 'lead':
      case 'fall': {
        const up = name === 'lead';
        const from = up ? -0.9 : 0.9;
        this.hiss(400, 5200, 0.5, 0.75, 0.9, 0, from, -from, 0.16);
        this.tone(up ? 262 : 392, up ? 523 : 196, 0.3, 0.22, 'sawtooth', 0.12);
        this.tone(up ? 392 : 294, up ? 784 : 147, 0.32, 0.2, 'sawtooth', 0.2);
        break;
      }
      case 'call':
        this.hiss(7000, 1500, 0.08, 0.5, 1.5);
        this.tone(784, 784, 0.08, 0.22, 'square', 0.02);
        this.tone(1175, 1175, 0.2, 0.22, 'square', 0.1);
        break;
      case 'tick':
      case 'lastTick': {
        const pitch = name === 'tick' ? 990 : 1320;
        this.tone(pitch, pitch, 0.09, 0.3, 'square');
        this.tone(120, 48, 0.2, 0.9);
        this.tone(105, 44, 0.16, 0.6, 'sine', 0.17);
        break;
      }
      case 'stamp':
        this.tone(120, 30, 0.5, 1);
        this.hiss(2600, 180, 0.16, 1, 0.6);
        this.hiss(900, 300, 0.1, 0.5, 2, 0.03);
        break;
      case 'win':
        [0, 0.1, 0.2, 0.34].forEach((t, i) => this.chord([262, 330, 392, 523][i]!, [0, 7, 12], i > 2 ? 0.8 : 0.2, 0.5, t));
        break;
      case 'lose':
        [0, 0.16, 0.32].forEach((t, i) => this.chord([311, 294, 220][i]!, [0, 3, 7], i > 1 ? 0.8 : 0.22, 0.45, t));
        break;
      case 'emote':
        this.tone(520, 1180, 0.1, 0.3 * v + 0.1, 'triangle', 0, s * 0.5);
        this.tone(1180, 1560, 0.09, 0.2, 'sine', 0.08, s * 0.5);
        break;
      case 'static':
        this.stutter(4, 0.6, 0.4);
        this.tone(220, 38, 0.5, 0.6, 'sawtooth', 0.16);
        this.hiss(5000, 200, 0.5, 0.5, 0.6, 0.14, 0.8, 0);
        break;
      case 'arrive':
        this.stutter(6, 0.6, 0.5);
        this.tone(620, 70, 0.42, 0.3, 'square', 0.05, 0.5);
        this.tone(110, 34, 0.5, 0.9, 'sine', 0.3);
        this.chord(98, [0, 1, 6], 0.5, 0.45, 0.3, 0.3);
        break;
      case 'jump':
        this.stutter(3, 0.5, 0);
        this.tone(300, 900, 0.12, 0.2, 'square', 0.1);
        break;
      case 'nick':
        this.hiss(3200, 1200, 0.05, 0.35, 3);
        this.tone(900, 400, 0.06, 0.12, 'square');
        break;
      case 'pop':
        this.tone(320, 1500, 0.07, 0.5, 'triangle');
        this.hiss(8000, 700, 0.24, 0.9, 0.7, 0.05);
        this.tone(150, 34, 0.45, 0.9, 'sine', 0.05);
        this.chord(330, [0, 4, 7, 12], 0.4, 0.6, 0.08, -0.3);
        for (let i = 0; i < 5; i += 1) this.tone(1600 + i * 330, 1500 + i * 330, 0.1, 0.07, 'square', 0.14 + i * 0.05);
        break;
      case 'beat':
        this.tone(74, 40, 0.16, 0.9);
        this.tone(66, 38, 0.18, 0.7, 'sine', 0.19);
        break;
      case 'wind':
        this.hiss(250, 6500, 0.7, 0.8, 0.8, 0, -0.8, 0.8, 0.4);
        [0, 0.09, 0.18, 0.3].forEach((t, i) => this.chord([220, 277, 330, 440][i]!, [0, 7, 12], i > 2 ? 0.8 : 0.16, 0.5, 0.16 + t));
        this.tone(120, 36, 0.6, 0.9, 'sine', 0.46);
        break;
      case 'restored':
        for (let i = 0; i < 6; i += 1) this.hiss(500 + 900 * i, 700 + 1100 * i, 0.08, 0.4, 5, i * 0.07);
        this.tone(300, 2400, 0.45, 0.12);
        [0, 0.12, 0.24].forEach((t, i) => this.chord([262, 330, 392][i]!, [0, 12], 0.3, 0.4, 0.42 + t));
        this.chord(262, [0, 4, 7, 12, 16, 19, 24], 1.5, 0.95, 0.8);
        this.tone(131, 65, 1, 0.7, 'sine', 0.8);
        this.hiss(9000, 3000, 0.8, 0.35, 0.6, 0.8);
        break;
      case 'out':
        this.stutter(7, 0.6, 0);
        this.tone(420, 30, 1.3, 0.6, 'sawtooth', 0.2);
        this.hiss(4000, 90, 1.2, 0.7, 0.5, 0.2);
        break;
    }
  }
}
