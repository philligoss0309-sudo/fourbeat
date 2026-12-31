import { describe, expect, it } from 'vitest';
import { writeDancerBox } from './dancer';
import { DUO_HEAD_MARGIN, DUO_PAIRS, DUO_PAIR_LIST, placeDuoArt } from '../versions/v14';

const stages = [[390, 420], [530, 465], [640, 600], [662, 582], [1280, 800]] as const;

describe('duo placement headroom', () => {
  it('keeps every Drífa duo head inside the playfield through hop, stretch and lean', () => {
    for (const id of DUO_PAIR_LIST.filter((p) => p.startsWith('drifa-'))) {
      const spec = DUO_PAIRS[id];
      for (const [w, h] of stages) {
        const box = writeDancerBox(w, h, { x: 0, y: 0, size: 0 });
        for (const hop of [0, 20, 60]) {
          const placed = placeDuoArt(spec, box.size, w, h * 0.44 - hop, 1.12, 0.05);
          const top = placed.footY - (placed.height * (spec.baselineY - 5) * 1.12) / spec.height - (Math.sin(0.05) * placed.width) / 2;
          expect(top).toBeGreaterThanOrEqual(DUO_HEAD_MARGIN - 1e-6);
        }
      }
    }
  });

  it('leaves the other duos placed as before', () => {
    const placed = placeDuoArt(DUO_PAIRS['neon-ginger'], 280, 662, 200, 1.1, 0.04);
    expect(placed).toEqual({ width: 420, height: 280, footY: 200 });
  });
});
