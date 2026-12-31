/** What the looks react to, shared by the board, its sides and the menu: levels of the song, the streak and the last miss. */
export const LEVELS = 12;
/** The streaks that lift a look one step, as they do for the game's own milestones. */
const STEPS = [25, 50, 100] as const;

export const streakStep = (combo: number): number => STEPS.filter((n) => combo >= n).length;

class LookSong {
  readonly levels = new Float32Array(LEVELS);
  bass = 0;
  mid = 0;
  high = 0;
  combo = 0;
  missAt = -1e9;
  /** Any number of levels from bass to treble, 0 to 1, or null when nothing can be heard. Set once by the game. */
  source: () => ArrayLike<number> | null = () => null;
  private at = 0;

  /** Every canvas that draws a look calls this; only the first call of a frame reads the song. */
  tick(now: number, beat: number, still: boolean): void {
    if (now - this.at < 6) return;
    const dt = Math.min(0.1, (now - this.at) / 1000);
    this.at = now;
    const live = still ? null : this.source();
    const kick = still ? 0 : Math.exp(-(((beat % 1) + 1) % 1) * 5);
    for (let i = 0; i < LEVELS; i++) {
      let to = 0;
      if (live) {
        const from = Math.floor((i * live.length) / LEVELS);
        const end = Math.max(from + 1, Math.floor(((i + 1) * live.length) / LEVELS));
        for (let k = from; k < end; k++) to = Math.max(to, live[k] ?? 0);
      } else to = still ? 0.25 : 0.16 + (i < 4 ? 0.4 * kick : 0.12 * Math.abs(Math.sin(i * 1.7 + beat * 0.8)));
      const now = this.levels[i]!;
      this.levels[i] = now + (to - now) * Math.min(1, dt * (to > now ? 22 : 8));
    }
    const mean = (a: number, b: number): number => {
      let sum = 0;
      for (let i = a; i < b; i++) sum += this.levels[i]!;
      return sum / (b - a);
    };
    this.bass = mean(0, 4);
    this.mid = mean(4, 8);
    this.high = mean(8, 12);
  }
}

export const song = new LookSong();

/** Twelve bands from a live analyser, spaced by ear rather than by frequency. */
export function bandsOf(freq: ArrayLike<number>, hzPerBin: number): Float32Array {
  const out = new Float32Array(LEVELS);
  for (let b = 0; b < LEVELS; b++) {
    const from = Math.max(1, Math.floor((45 * 200 ** (b / LEVELS)) / hzPerBin));
    const to = Math.min(freq.length, Math.max(from + 1, Math.ceil((45 * 200 ** ((b + 1) / LEVELS)) / hzPerBin)));
    let top = 0;
    for (let i = from; i < to; i++) top = Math.max(top, freq[i]!);
    out[b] = Math.max(0, top / 255 - 0.25) / 0.75;
  }
  return out;
}
