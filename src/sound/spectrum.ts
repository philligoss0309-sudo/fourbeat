/** Bar levels from raw samples: one short windowed transform per bar, log-spaced from bass to treble. */
const SIZE = 1024;
const LOW_HZ = 48;
const HIGH_HZ = 9000;

export class SpectrumReader {
  private key = '';
  private cos: Float32Array[] = [];
  private sin: Float32Array[] = [];
  private out = new Float32Array(0);

  private prepare(bars: number, rate: number): void {
    const key = `${bars}@${rate}`;
    if (key === this.key) return;
    this.key = key;
    this.out = new Float32Array(bars);
    this.cos = [];
    this.sin = [];
    for (let b = 0; b < bars; b++) {
      const hz = LOW_HZ * (HIGH_HZ / LOW_HZ) ** (b / Math.max(1, bars - 1));
      const c = new Float32Array(SIZE);
      const s = new Float32Array(SIZE);
      for (let i = 0; i < SIZE; i++) {
        const hann = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (SIZE - 1));
        const a = (2 * Math.PI * hz * i) / rate;
        c[i] = Math.cos(a) * hann;
        s[i] = Math.sin(a) * hann;
      }
      this.cos.push(c);
      this.sin.push(s);
    }
  }

  /** 0 to 1 per bar. Treble is lifted because music carries far less energy there. */
  read(buffer: Pick<AudioBuffer, 'sampleRate' | 'getChannelData'>, time: number, bars: number): Float32Array {
    this.prepare(bars, buffer.sampleRate);
    const data = buffer.getChannelData(0);
    const from = Math.floor(time * buffer.sampleRate) - SIZE / 2;
    for (let b = 0; b < bars; b++) {
      const c = this.cos[b];
      const s = this.sin[b];
      let re = 0;
      let im = 0;
      for (let i = 0; i < SIZE; i++) {
        const v = data[from + i] || 0;
        re += v * c[i];
        im += v * s[i];
      }
      const db = 20 * Math.log10(Math.hypot(re, im) / (SIZE / 4) + 1e-6) + (b / bars) * 22;
      this.out[b] = Math.max(0, Math.min(1, (db + 46) / 44));
    }
    return this.out;
  }
}
