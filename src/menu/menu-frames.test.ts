import { describe, expect, it } from 'vitest';
import { CHARACTER_LIST } from '../dancers/characters';
import { frameShape, mix, wrap } from './menu-frames';
import type { NoteStyle } from '../rules/settings';

const SIZES = [[92, 66], [92, 40], [340, 54], [420, 116], [160, 190], [110, 48]] as const;

describe('menu frames', () => {
  it('follows every dancer’s note shape at every button size, facing outward', () => {
    for (const style of ['character', 'classic'] as NoteStyle[]) {
      for (const who of CHARACTER_LIST) {
        for (const [w, h] of SIZES) {
          const s = frameShape(style, who, w, h);
          const label = `${style} ${who} ${w}x${h}`;
          expect(s.len, label).toBeGreaterThan(w + h);
          expect(s.len, label).toBeLessThan((w + h) * 3.2);
          let area = 0;
          for (let i = 0; i < 200; i++) {
            const [x, y, nx, ny] = s.at((s.len * i) / 200);
            expect(x, label).toBeGreaterThanOrEqual(-4);
            expect(x, label).toBeLessThanOrEqual(w + 4);
            expect(y, label).toBeGreaterThanOrEqual(-12);
            expect(y, label).toBeLessThanOrEqual(h * 1.08);
            expect(Math.hypot(nx, ny), label).toBeCloseTo(1);
            area += (x * nx + y * ny) * (s.len / 200) * 0.5;
          }
          // Positive only when the edge directions point out of the frame.
          expect(area, label).toBeGreaterThan(w * h * 0.5);
          const [topX, topY] = s.at(s.top);
          expect(Math.abs(topX - w / 2), label).toBeLessThan(5);
          expect(topY, label).toBeLessThan(h * 0.5);
        }
      }
    }
  });

  it('wraps and mixes', () => {
    expect(wrap(-1, 6)).toBe(5);
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});
