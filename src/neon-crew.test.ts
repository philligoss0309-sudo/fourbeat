import { describe, expect, it } from 'vitest';
import { CREW_STEPS, crewOrder, crewPower, crewTake } from './neon-crew';

describe('neon crew', () => {
  it('starts dim, is fully lit at the first step and never goes past it', () => {
    expect(crewPower(0)).toBeGreaterThan(0.2);
    expect(crewPower(0)).toBeLessThan(0.6);
    expect(crewPower(CREW_STEPS[0])).toBe(1);
    expect(crewPower(400)).toBe(1);
  });

  it('changes looks at 50 and 100', () => {
    expect([0, 49, 50, 99, 100].map(crewTake)).toEqual(['first', 'first', 'marquee', 'marquee', 'over']);
  });

  it('brings everyone but the lead, new faces each song, and the partner last', () => {
    expect(crewOrder('neon', null, 0)).toHaveLength(5);
    expect(crewOrder('neon', null, 0)).not.toContain('neon');
    expect(crewOrder('neon', null, 1)[0]).not.toBe(crewOrder('neon', null, 0)[0]);
    for (let turn = 0; turn < 6; turn++) expect(crewOrder('neon', 'ginger', turn)[4]).toBe('ginger');
  });
});
