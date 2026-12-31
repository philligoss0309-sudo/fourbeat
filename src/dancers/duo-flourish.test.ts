import { describe, expect, it } from 'vitest';
import { DUO_FLOURISH_MS, DUO_HALO_PAD, DuoFlourishTrigger, convexHull, fitHalo, type HaloRing, type Point } from './duo-flourish';
import { DuoController, type DuoUpdateInput } from '../versions/v14';

const clearance = (r: HaloRing, p: Point) => {
  let gap = Infinity;
  for (let i = 0; i < 2000; i++) {
    const t = (i / 2000) * Math.PI * 2;
    const x = r.cx + r.rx * Math.cos(t) * Math.cos(r.rot) - r.ry * Math.sin(t) * Math.sin(r.rot);
    const y = r.cy + r.rx * Math.cos(t) * Math.sin(r.rot) + r.ry * Math.sin(t) * Math.cos(r.rot);
    gap = Math.min(gap, Math.hypot(x - p[0], y - p[1]));
  }
  const px = p[0] - r.cx;
  const py = p[1] - r.cy;
  const u = px * Math.cos(r.rot) + py * Math.sin(r.rot);
  const v = py * Math.cos(r.rot) - px * Math.sin(r.rot);
  return { gap, inside: (u / r.rx) ** 2 + (v / r.ry) ** 2 < 1 };
};

describe('duo combo-50 flourish', () => {
  it('keeps both rings outside the pair with clear space, whatever its shape', () => {
    for (const [w, h] of [[230, 200], [330, 170], [180, 260]] as const) {
      const pts = convexHull([[-w / 2, -h], [w / 2, -h], [-w / 2, 0], [w / 2, 0], [0, -h - 20]]);
      for (const ring of fitHalo(pts, -400, 400).rings) {
        for (const p of pts) {
          const c = clearance(ring, p);
          expect(c.inside).toBe(true);
          expect(c.gap).toBeGreaterThan(DUO_HALO_PAD * 0.6);
        }
      }
    }
  });

  it('plays once when the streak reaches 50, is short, and returns after a break', () => {
    const t = new DuoFlourishTrigger();
    expect(t.update(49, 0, true)).toBeNull();
    expect(t.update(50, 100, true)).not.toBeNull();
    expect(t.update(51, 520, true)).not.toBeNull();
    expect(t.update(55, 100 + DUO_FLOURISH_MS, true)).toBeNull();
    expect(t.update(100, 9000, true)).toBeNull();
    expect(t.update(0, 9100, true)).toBeNull();
    expect(t.update(50, 20000, true)).not.toBeNull();
    expect(t.update(0, 20050, true)).toBeNull();
  });

  it('waits for a duo that is still loading in, but not for a late one', () => {
    const t = new DuoFlourishTrigger();
    expect(t.update(50, 0, false)).toBeNull();
    expect(t.update(52, 300, true)).not.toBeNull();
    const late = new DuoFlourishTrigger();
    late.update(50, 0, false);
    expect(late.update(80, 9000, true)).toBeNull();
  });

  it('links Auto up on the milestone frame, and only there', () => {
    const at = (extra: Partial<DuoUpdateInput>): DuoUpdateInput => ({
      beatPos: 4.2, now: 1000, bpm: 120, tier: 'peak', duoShowcase: false, focusMode: false,
      comboBroken: false, assetsReady: true, combo: 50, ...extra,
    });
    expect(new DuoController().update(at({ milestoneLinkUp: true })).state).toBe('LOAD_IN');
    expect(new DuoController().update(at({})).state).toBe('ARMED');
    expect(new DuoController().update(at({ milestoneLinkUp: true, tier: 'mid' as DuoUpdateInput['tier'] })).state).toBe('SOLO');
    expect(new DuoController().update(at({ milestoneLinkUp: true, assetsReady: false })).state).toBe('SOLO');
    const t = new DuoFlourishTrigger();
    expect(t.reaches(49)).toBe(false);
    expect(t.reaches(50)).toBe(true);
    t.update(50, 0, false);
    expect(t.reaches(51)).toBe(false);
  });
});
