import { describe, expect, it } from 'vitest';
import { PACE_FRAMES, Pacer } from './pace';

const run = (p: Pacer, ms: number): void => {
  for (let i = 0; i < PACE_FRAMES; i++) p.add(ms);
};

describe('Pacer', () => {
  it('leaves a device that keeps up alone', () => {
    const p = new Pacer(3);
    for (let i = 0; i < 5; i++) run(p, 16.7);
    expect(p.step).toBe(0);
  });

  it('keeps stepping down while that helps, up to the last step', () => {
    const p = new Pacer(3);
    run(p, 40);
    expect(p.step).toBe(1);
    run(p, 30);
    expect(p.step).toBe(2);
    run(p, 25);
    run(p, 25);
    expect(p.step).toBe(2);
  });

  it('goes back when a step does not help, and tries again ever more rarely', () => {
    const p = new Pacer(3);
    const steps: number[] = [];
    for (let i = 0; i < 60; i++) {
      run(p, 33.3);
      steps.push(p.step);
    }
    expect(steps.slice(0, 2)).toEqual([1, 0]);
    const tries = steps.filter((s) => s > 0).length;
    expect(tries).toBeGreaterThan(2);
    expect(tries).toBeLessThan(6);
  });

  it('finds a gain that a busier song hid at first', () => {
    const p = new Pacer(3);
    run(p, 26);
    run(p, 33);
    expect(p.step).toBe(0);
    for (let i = 0; i < 5; i++) run(p, 33);
    run(p, 24);
    expect(p.step).toBeGreaterThan(0);
  });

  it('starts the average again after a rest', () => {
    const p = new Pacer(3);
    for (let i = 0; i < PACE_FRAMES - 1; i++) p.add(100);
    p.rest();
    p.add(100);
    expect(p.step).toBe(0);
  });
});
