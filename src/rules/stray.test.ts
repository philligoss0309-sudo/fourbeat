import { describe, expect, it } from 'vitest';
import { accuracyOf } from './grade';
import { liveClearStatus } from '../versions/v11';

const clean = { perfect: 400, great: 0, good: 0, miss: 0 };

describe('stray presses', () => {
  it('forgives an honest number of slips', () => {
    expect(accuracyOf({ ...clean, stray: 8 })).toBe(100);
    expect(liveClearStatus({ ...clean, stray: 8 })).toBe('ap');
  });
  it('sinks mashing and voids the full combo', () => {
    expect(accuracyOf({ ...clean, stray: 3000 })).toBeLessThan(68);
    expect(liveClearStatus({ ...clean, stray: 3000 })).toBeNull();
  });
});
