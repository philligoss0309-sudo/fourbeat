/**
 * Keeping the music going between screens. Pure timing: when "3, 2, 1, GO" lands on the beat of
 * whatever is playing, when the song starts against it, and how far a resume rewinds.
 * All times are seconds.
 */

/** Drop a rewind sound here (for example './audio/sfx/rewind.mp3') and it plays on every resume. */
export const REWIND_SOUND: string | null = null;
/** How long the notes take to run back before the song picks up again. Fit the sound to this. */
export const REWIND_SEC = 0.45;

/** Shortest notice between the tap and the spoken "3". */
const LEAD_SEC = 0.12;
/** Words closer than this run into each other, so fast songs count every second beat. */
const MIN_WORD_GAP_SEC = 0.38;
/** The rewind is two bars, or one bar where two would take longer than this. */
const MAX_REWIND_SEC = 4.6;

export interface Grid {
  bpm: number;
  /** Where the first beat sits in the file. */
  offset: number;
}

const beatOf = (bpm: number): number => 60 / Math.max(1, bpm);

/** Seconds between the words of a count at this tempo. */
export function countStep(bpm: number, rate = 1): number {
  const beat = beatOf(bpm) / rate;
  return beat < MIN_WORD_GAP_SEC ? beat * 2 : beat;
}

export interface Kickoff {
  /** From now until "3". */
  three: number;
  step: number;
  /** From now until "GO". */
  go: number;
  /** From now until the first sample of the song. */
  songStart: number;
}

/**
 * Count in over the music that is playing (`playing`, at `position`), or from the tap when it is
 * quiet. The song starts within half a beat of GO, placed so that its own beat lands on GO.
 */
export function planKickoff(song: Grid, rate = 1, playing: (Grid & { position: number }) | null = null): Kickoff {
  let three = LEAD_SEC;
  let step = countStep(song.bpm, rate);
  if (playing) {
    const beat = beatOf(playing.bpm);
    const at = (playing.position - playing.offset) / beat;
    three = (Math.ceil(at + LEAD_SEC / beat) - at) * beat;
    step = countStep(playing.bpm);
  }
  const go = three + 3 * step;
  const beat = beatOf(song.bpm);
  const into = ((song.offset % beat) + beat) % beat;
  const shift = into <= beat / 2 ? -into : beat - into;
  return { three, step, go, songStart: go + shift / rate };
}

export interface Rewind {
  /** Song time to play from. */
  from: number;
  /** From now until the song plays. */
  songAt: number;
  /** From now until "3". */
  three: number;
  step: number;
  go: number;
}

/** Back up from where the song was paused, and count in so GO lands on the beat just before it. */
export function planRewind(song: Grid, pausedAt: number, start = 0, rate = 1): Rewind {
  const beat = beatOf(song.bpm);
  const goBeat = Math.floor((pausedAt - song.offset) / beat + 1e-6);
  const beats = (8 * beat) / rate <= MAX_REWIND_SEC ? 8 : 4;
  const goTime = song.offset + goBeat * beat;
  const from = Math.min(Math.max(start, goTime - beats * beat), Math.max(start, pausedAt));
  const step = countStep(song.bpm, rate);
  const goAfterSong = (goTime - from) / rate;
  // Near the start there is not enough song to count over, so the first words come before it.
  const songAt = Math.max(REWIND_SEC, LEAD_SEC + 3 * step - goAfterSong);
  const go = songAt + goAfterSong;
  return { from, songAt, three: go - 3 * step, step, go };
}

/** The bars that loop, muffled, under the pause menu: they contain the pause point. */
export function pauseLoop(song: Grid, pausedAt: number, start = 0): { start: number; end: number } {
  const bar = beatOf(song.bpm) * 4;
  const floor = Math.max(0, start);
  let end = song.offset + (Math.floor((pausedAt - song.offset) / bar + 0.02) + 1) * bar;
  if (end - floor < bar) end += bar;
  const first = end - 4 * bar;
  const loopStart = first >= floor ? first : Math.max(floor, song.offset + Math.ceil((floor - song.offset) / bar) * bar);
  return { start: Math.min(loopStart, end - bar), end };
}

/** The word on screen, `sinceThree` seconds after "3" landed. */
export function countWord(sinceThree: number, step: number): '' | '3' | '2' | '1' | 'GO' {
  if (sinceThree < 0) return '';
  if (sinceThree >= 3 * step + 0.7) return '';
  return (['3', '2', '1', 'GO'] as const)[Math.min(3, Math.floor(sinceThree / step))];
}
