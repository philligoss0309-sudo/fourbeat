/** Length of one 16th note, in seconds. */
export function stepDuration(bpm: number): number {
  return 60 / bpm / 4;
}

/** Time of a 16th-note index measured from the start of the track. */
export function stepTime(bpm: number, index: number): number {
  return index * stepDuration(bpm);
}
