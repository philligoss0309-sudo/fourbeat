/**
 * Three takes per key, dealt from a shuffle bag so all three play before any repeats, and a new
 * round never opens with the take that just played. State is mirrored to storage.
 */
export type Take = 1 | 2 | 3;
export const TAKES: readonly Take[] = [1, 2, 3];

interface BagState {
  /** Takes still to play in this round, next one first. */
  left: Take[];
  /** Take that played most recently. */
  last: Take | null;
}

export type BagStore = Pick<Storage, 'getItem' | 'setItem'>;

const isTake = (value: unknown): value is Take => value === 1 || value === 2 || value === 3;

function shuffled(random: () => number): Take[] {
  const takes = [...TAKES];
  for (let i = takes.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [takes[i], takes[j]] = [takes[j]!, takes[i]!];
  }
  return takes;
}

export class TakeBags {
  private bags: Record<string, BagState> = {};
  private readonly storageKey: string;
  private readonly store: BagStore | null;
  private readonly random: () => number;

  constructor(storageKey: string, store: BagStore | null = null, random: () => number = Math.random) {
    this.storageKey = storageKey;
    this.store = store;
    this.random = random;
    try {
      const saved: unknown = JSON.parse(store?.getItem(storageKey) ?? '{}');
      if (!saved || typeof saved !== 'object') return;
      for (const [key, raw] of Object.entries(saved as Record<string, Partial<BagState> | null>)) {
        const left = Array.isArray(raw?.left) ? [...new Set(raw.left.filter(isTake))] : [];
        this.bags[key] = { left, last: isTake(raw?.last) ? raw.last : null };
      }
    } catch {
      this.bags = {};
    }
  }

  next(key: string): Take {
    const bag = (this.bags[key] ??= { left: [], last: null });
    if (bag.left.length === 0) {
      bag.left = shuffled(this.random);
      if (bag.left[0] === bag.last) bag.left.push(bag.left.shift()!);
    }
    const take = bag.left.shift()!;
    bag.last = take;
    try {
      this.store?.setItem(this.storageKey, JSON.stringify(this.bags));
    } catch {
      /* private mode or full storage: the in-memory bag still works for this session */
    }
    return take;
  }
}
