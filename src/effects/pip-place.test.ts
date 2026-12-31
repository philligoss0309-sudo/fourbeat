import { describe, expect, it } from 'vitest';
import { CHARACTER_LIST } from '../dancers/characters';
import { normalizeVisualSettings } from '../rules/settings';
import { CALL_LINES, SHOCK_S, callMood, placePip } from './pip-place';

const desk = { view: 1440, board: { left: 380, top: 90, right: 1060 }, floor: null, row: { left: 700, right: 940, bottom: 80 } };
const phone = { view: 390, board: { left: 4, top: 106, right: 386 }, floor: null, row: { left: 110, right: 318, bottom: 76 } };

describe('where the picture-in-picture window goes', () => {
  it('sits beside the board, never on it, at every desktop width', () => {
    for (let side = 170; side < 900; side += 7) {
      const spot = placePip({ ...desk, view: 1060 + side, board: { ...desk.board, left: side } })!;
      expect(spot.x).toBeGreaterThan(1060);
      expect(spot.x + spot.w).toBeLessThanOrEqual(1060 + side);
    }
  });

  it('stays above a rival panel, or stays shut when there is no room above it', () => {
    for (let floor = 100; floor < 800; floor += 11) {
      const spot = placePip({ ...desk, floor });
      if (spot) expect(spot.y + spot.h).toBeLessThan(floor);
    }
    expect(placePip({ ...desk, floor: 120 })).toBeNull();
    expect(placePip({ ...desk, floor: 560 })).not.toBeNull();
  });

  it('on a phone keeps to the row above the board, between the combo and the pause button', () => {
    const spot = placePip(phone)!;
    expect(spot.x).toBeGreaterThanOrEqual(phone.row.left);
    expect(spot.x + spot.w).toBeLessThanOrEqual(phone.row.right);
    expect(spot.y + spot.h).toBeLessThan(Math.min(phone.board.top, phone.row.bottom));
    expect(placePip({ ...phone, row: { ...phone.row, left: 240 } })).toBeNull();
    expect(placePip({ ...phone, row: { ...phone.row, bottom: 40 } })).toBeNull();
  });
});

it('gives every dancer three lines, and a passed rival is shocked before she sulks', () => {
  for (const id of CHARACTER_LIST) expect(CALL_LINES[id].every((line) => line.length > 0 && line.length < 16)).toBe(true);
  expect([callMood(true, 9), callMood(false, 0), callMood(false, SHOCK_S)]).toEqual([0, 1, 2]);
});

it('is on unless switched off', () => {
  expect(normalizeVisualSettings({}).pip).toBe(true);
  expect(normalizeVisualSettings({ pip: false }).pip).toBe(false);
});
