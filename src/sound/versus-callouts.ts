/**
 * Versus result callouts: one spoken line when a versus match ends, picked by the local player's
 * dancer and whether that player won. Three takes per dancer and result, shuffled like the grade
 * callouts.
 */
import type { CharacterId } from '../dancers/characters';
import { TakeBags, type BagStore, type Take } from './shuffle-bag';
import { drifaVersusCalloutsReady } from './vocal-set';

export type VersusResult = 'win' | 'loss';
export type VersusBark = `${CharacterId}-versus-${VersusResult}-${Take}`;

export const VERSUS_CALLOUT_CHARACTERS: readonly CharacterId[] = ['neon', 'ginger', 'cherry', 'sage', 'cadence'];
export const VERSUS_CALLOUT_STORAGE_KEY = 'fourbeat-versus-callouts-v1';
/** A full tie is settled by dice; titles appear after this long (dice.css die-reveal), so the line waits too. */
export const VERSUS_DICE_REVEAL_MS = 1400;

const VERSUS_BARK = /^([a-z]+)-versus-(win|loss)-([123])$/;

/** File for a versus callout bark name, or null for any other bark. */
export function versusCalloutSrc(name: string): string | null {
  const match = VERSUS_BARK.exec(name);
  return match ? `./audio/versus/${match[1]}-${match[2]}-${match[3]}.mp3` : null;
}

export class VersusCalloutShuffle {
  private readonly bags: TakeBags;

  constructor(store: BagStore | null = null, random: () => number = Math.random) {
    this.bags = new TakeBags(VERSUS_CALLOUT_STORAGE_KEY, store, random);
  }

  next(id: CharacterId, result: VersusResult): VersusBark | null {
    if (!VERSUS_CALLOUT_CHARACTERS.includes(id) && !(id === 'drifa' && drifaVersusCalloutsReady())) return null;
    return `${id}-versus-${result}-${this.bags.next(`${id}-${result}`)}`;
  }
}
