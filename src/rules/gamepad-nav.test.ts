import { describe, expect, it } from 'vitest';
import {
  MenuNavPoller,
  NAV_REPEAT_DELAY_MS,
  connectedPads,
  nextFocusIndex,
  stepRange,
  type NavPadLike,
  type NavRect,
} from './gamepad-nav';
import { GAMEPAD_LANE_BUTTONS, GAMEPAD_START_BUTTON, GamepadPoller } from '../versions/v12';

function pad(pressed: number[] = [], axes: number[] = [0, 0], index = 0): NavPadLike {
  const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 }));
  return { index, id: 'test pad ' + index, connected: true, buttons, axes };
}

const rect = (left: number, top: number, w = 100, h = 40): NavRect => ({ left, top, right: left + w, bottom: top + h });

describe('gamepad menu navigation mapping', () => {
  it('keeps the v12 in-song lane mapping and Start button', () => {
    expect(GAMEPAD_LANE_BUTTONS).toEqual([
      [14, 2, 4],
      [13, 0, 6],
      [12, 3, 7],
      [15, 1, 5],
    ]);
    expect(GAMEPAD_START_BUTTON).toBe(9);
    const p = new GamepadPoller();
    const r = p.poll([pad([0, 9])]);
    expect(r.laneDown).toEqual([1]);
    expect(r.pausePressed).toBe(true);
  });

  it('reports D-pad directions once per press', () => {
    const nav = new MenuNavPoller();
    expect(nav.poll([pad([13])], 0).dirs).toEqual(['down']);
    expect(nav.poll([pad([13])], 16).dirs).toEqual([]);
    nav.poll([pad([])], 32);
    expect(nav.poll([pad([15])], 48).dirs).toEqual(['right']);
  });

  it('auto-repeats a held direction after the delay', () => {
    const nav = new MenuNavPoller();
    nav.poll([pad([12])], 0);
    expect(nav.poll([pad([12])], NAV_REPEAT_DELAY_MS - 10).dirs).toEqual([]);
    expect(nav.poll([pad([12])], NAV_REPEAT_DELAY_MS + 1).dirs).toEqual(['up']);
  });

  it('reads the left stick with a threshold', () => {
    const nav = new MenuNavPoller();
    expect(nav.poll([pad([], [0.3, 0])], 0).dirs).toEqual([]);
    expect(nav.poll([pad([], [-0.8, 0])], 16).dirs).toEqual(['left']);
    nav.poll([pad([], [0, 0])], 32);
    expect(nav.poll([pad([], [0, 0.9])], 48).dirs).toEqual(['down']);
  });

  it('maps A to confirm, B to back and Start to start, on press edges only', () => {
    const nav = new MenuNavPoller();
    let e = nav.poll([pad([0])], 0);
    expect([e.confirm, e.back, e.start]).toEqual([true, false, false]);
    e = nav.poll([pad([0])], 16);
    expect(e.confirm).toBe(false);
    nav.poll([pad([])], 32);
    e = nav.poll([pad([1])], 48);
    expect([e.confirm, e.back, e.start]).toEqual([false, true, false]);
    nav.poll([pad([])], 64);
    e = nav.poll([pad([9])], 80);
    expect(e.start).toBe(true);
  });

  it('orders connected pads by index for split-screen players', () => {
    const a = pad([], [0, 0], 2);
    const b = pad([], [0, 0], 0);
    expect(connectedPads([a, null, b]).map((p) => p.index)).toEqual([0, 2]);
    expect(connectedPads([null, { ...a, connected: false }])).toEqual([]);
  });
});

describe('spatial focus movement', () => {
  // Two-column grid plus a wide button underneath, like track cards above Play.
  const grid = [rect(0, 0), rect(120, 0), rect(0, 60), rect(120, 60), rect(0, 130, 220)];

  it('moves right, left, down and up between neighbours', () => {
    expect(nextFocusIndex(grid, 0, 'right')).toBe(1);
    expect(nextFocusIndex(grid, 1, 'left')).toBe(0);
    expect(nextFocusIndex(grid, 0, 'down')).toBe(2);
    expect(nextFocusIndex(grid, 3, 'up')).toBe(1);
    expect(nextFocusIndex(grid, 2, 'down')).toBe(4);
  });

  it('stays put at an edge', () => {
    expect(nextFocusIndex(grid, 0, 'left')).toBe(-1);
    expect(nextFocusIndex(grid, 0, 'up')).toBe(-1);
    expect(nextFocusIndex(grid, 4, 'down')).toBe(-1);
  });

  it('prefers the aligned control over a diagonal one', () => {
    const items = [rect(0, 0), rect(300, 10), rect(110, 200)];
    expect(nextFocusIndex(items, 0, 'right')).toBe(1);
  });
});

describe('slider adjustment', () => {
  it('steps and clamps', () => {
    expect(stepRange(1.2, 0.8, 2, 0.1, 1)).toBe(1.3);
    expect(stepRange(0.8, 0.8, 2, 0.1, -1)).toBe(0.8);
    expect(stepRange(200, -200, 200, 5, 1)).toBe(200);
    expect(stepRange(0, -200, 200, 5, -1)).toBe(-5);
  });
});
