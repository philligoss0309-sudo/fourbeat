/**
 * Fuller gamepad support (staged): menu focus navigation outside songs, plus
 * local split-screen versus pads. The in-song lane mapping lives in v12.ts and is unchanged.
 *
 * Standard mapping, outside a song:
 *   D-pad / left stick  move focus
 *   A (0)               confirm (activates the focused control)
 *   B (1)               back
 *   Start (9)           Start on the menu presses Play; elsewhere same as confirm
 *   Left / right on a focused slider adjusts it
 */

export interface PadButtonLike {
  pressed: boolean;
  value?: number;
}

export interface NavPadLike {
  index?: number;
  id: string;
  connected: boolean;
  buttons: readonly PadButtonLike[];
  axes?: readonly number[];
}

export type NavDir = 'up' | 'down' | 'left' | 'right';

export const NAV_CONFIRM_BUTTON = 0; // A / Cross
export const NAV_BACK_BUTTON = 1; // B / Circle
export const NAV_START_BUTTON = 9;
export const NAV_DPAD: Readonly<Record<NavDir, number>> = { up: 12, down: 13, left: 14, right: 15 };
export const STICK_ON = 0.55;
export const STICK_OFF = 0.35;
export const NAV_REPEAT_DELAY_MS = 380;
export const NAV_REPEAT_MS = 140;

export function buttonDown(pad: NavPadLike, index: number): boolean {
  const b = pad.buttons[index];
  return Boolean(b && (b.pressed || (typeof b.value === 'number' && b.value > 0.5)));
}

export function connectedPads<T extends NavPadLike>(pads: readonly (T | null | undefined)[]): T[] {
  return pads
    .filter((p): p is T => Boolean(p && p.connected && Array.isArray(p.buttons)))
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
}

export interface NavEvents {
  connected: boolean;
  dirs: NavDir[];
  confirm: boolean;
  back: boolean;
  start: boolean;
}

const DIRS: readonly NavDir[] = ['up', 'down', 'left', 'right'];

/** Edge-detects menu buttons across all connected pads, with held-direction auto-repeat. */
export class MenuNavPoller {
  private prevDir: Record<NavDir, boolean> = { up: false, down: false, left: false, right: false };
  private heldSince: Record<NavDir, number> = { up: 0, down: 0, left: 0, right: 0 };
  private lastRepeat: Record<NavDir, number> = { up: 0, down: 0, left: 0, right: 0 };
  private stick: Record<NavDir, boolean> = { up: false, down: false, left: false, right: false };
  private prevConfirm = false;
  private prevBack = false;
  private prevStart = false;

  poll(pads: readonly (NavPadLike | null | undefined)[], now: number): NavEvents {
    const active = connectedPads(pads);
    const dirNow: Record<NavDir, boolean> = { up: false, down: false, left: false, right: false };
    let confirm = false;
    let back = false;
    let start = false;
    for (const pad of active) {
      for (const d of DIRS) if (buttonDown(pad, NAV_DPAD[d])) dirNow[d] = true;
      const x = pad.axes?.[0] ?? 0;
      const y = pad.axes?.[1] ?? 0;
      // Hysteresis so a stick resting near the threshold does not chatter.
      this.stick.left = x < (this.stick.left ? -STICK_OFF : -STICK_ON);
      this.stick.right = x > (this.stick.right ? STICK_OFF : STICK_ON);
      this.stick.up = y < (this.stick.up ? -STICK_OFF : -STICK_ON);
      this.stick.down = y > (this.stick.down ? STICK_OFF : STICK_ON);
      for (const d of DIRS) if (this.stick[d]) dirNow[d] = true;
      if (buttonDown(pad, NAV_CONFIRM_BUTTON)) confirm = true;
      if (buttonDown(pad, NAV_BACK_BUTTON)) back = true;
      if (buttonDown(pad, NAV_START_BUTTON)) start = true;
    }
    if (active.length === 0) this.stick = { up: false, down: false, left: false, right: false };

    const dirs: NavDir[] = [];
    for (const d of DIRS) {
      if (dirNow[d] && !this.prevDir[d]) {
        dirs.push(d);
        this.heldSince[d] = now;
        this.lastRepeat[d] = now;
      } else if (dirNow[d] && now - this.heldSince[d] >= NAV_REPEAT_DELAY_MS && now - this.lastRepeat[d] >= NAV_REPEAT_MS) {
        dirs.push(d);
        this.lastRepeat[d] = now;
      }
      this.prevDir[d] = dirNow[d];
    }
    const out: NavEvents = {
      connected: active.length > 0,
      dirs,
      confirm: confirm && !this.prevConfirm,
      back: back && !this.prevBack,
      start: start && !this.prevStart,
    };
    this.prevConfirm = confirm;
    this.prevBack = back;
    this.prevStart = start;
    return out;
  }

  /** Forget held buttons so a button still held when a menu opens does not fire at once. */
  sync(pads: readonly (NavPadLike | null | undefined)[]): void {
    this.poll(pads, 0);
  }
}

export interface NavRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Spatial focus move: nearest control in direction `dir`, preferring ones aligned with the
 * current control. Returns -1 when nothing lies that way (focus stays put).
 */
export function nextFocusIndex(rects: readonly NavRect[], from: number, dir: NavDir): number {
  if (from < 0 || from >= rects.length) return rects.length ? 0 : -1;
  const a = rects[from]!;
  const acx = (a.left + a.right) / 2;
  const acy = (a.top + a.bottom) / 2;
  let best = -1;
  let bestScore = Infinity;
  rects.forEach((b, i) => {
    if (i === from) return;
    const bcx = (b.left + b.right) / 2;
    const bcy = (b.top + b.bottom) / 2;
    let primary: number;
    let secondary: number;
    let overlap: boolean;
    if (dir === 'left' || dir === 'right') {
      const delta = dir === 'left' ? acx - bcx : bcx - acx;
      if (delta <= 2) return;
      primary = dir === 'left' ? Math.max(0, a.left - b.right) : Math.max(0, b.left - a.right);
      secondary = Math.abs(bcy - acy);
      overlap = b.bottom > a.top + 1 && b.top < a.bottom - 1;
    } else {
      const delta = dir === 'up' ? acy - bcy : bcy - acy;
      if (delta <= 2) return;
      primary = dir === 'up' ? Math.max(0, a.top - b.bottom) : Math.max(0, b.top - a.bottom);
      secondary = Math.abs(bcx - acx);
      overlap = b.right > a.left + 1 && b.left < a.right - 1;
    }
    const score = primary + secondary * (overlap ? 0.5 : 2.2);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/** Next slider value one step toward `dir`, clamped to min/max. */
export function stepRange(value: number, min: number, max: number, step: number, dir: -1 | 1): number {
  const s = step > 0 ? step : 1;
  const next = value + dir * s;
  const snapped = min + Math.round((next - min) / s) * s;
  return Math.min(max, Math.max(min, Number(snapped.toFixed(4))));
}

// ---------------------------------------------------------------------------
// DOM focus controller
// ---------------------------------------------------------------------------

export type NavScopeKind = 'dialogue' | 'visuals' | 'cosmetics' | 'online' | 'tour' | 'pause' | 'results' | 'menu' | 'scores';

export interface NavScope {
  kind: NavScopeKind;
  root: HTMLElement;
}

function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
    const oy = getComputedStyle(n).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n;
  }
  return null;
}

function clippedBy(el: HTMLElement, scroller: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  const s = scroller.getBoundingClientRect();
  const cy = (r.top + r.bottom) / 2;
  return cy < s.top || cy > s.bottom;
}

function coveredByOther(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  const cx = (r.left + r.right) / 2;
  const cy = (r.top + r.bottom) / 2;
  if (cx < 0 || cy < 0 || cx > window.innerWidth || cy > window.innerHeight) return false;
  const hit = document.elementFromPoint(cx, cy);
  return Boolean(hit && !el.contains(hit) && !hit.contains(el));
}

const FOCUSABLE = 'button, input[type="range"], [role="button"][tabindex]';

function visible(el: HTMLElement): boolean {
  if (el.closest('[hidden]')) return false;
  if ((el as HTMLButtonElement).disabled) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  for (let n: HTMLElement | null = el; n; n = n.parentElement) {
    const cs = getComputedStyle(n);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
  }
  return true;
}

export class MenuFocus {
  current: HTMLElement | null = null;
  private scopeRoot: HTMLElement | null = null;
  active = false;

  items(scope: HTMLElement, from: HTMLElement | null = null): HTMLElement[] {
    const all = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(visible);
    const fromScroller = from ? scrollerOf(from) : null;
    return all.filter((el) => {
      if (el === from) return true;
      const scroller = scrollerOf(el);
      // Controls scrolled out of the menu list stay reachable from inside that list,
      // but a control outside it (Play, Online, Local) must not jump onto a hidden one.
      if (scroller && clippedBy(el, scroller) && fromScroller !== scroller) return false;
      if (!scroller && coveredByOther(el)) return false;
      return true;
    });
  }

  clear(): void {
    if (this.current) this.current.classList.remove('gp-focus');
    this.current = null;
    this.active = false;
    document.documentElement.classList.remove('gp-nav');
  }

  private set(el: HTMLElement | null): void {
    if (this.current && this.current !== el) this.current.classList.remove('gp-focus');
    this.current = el;
    if (!el) return;
    this.active = true;
    document.documentElement.classList.add('gp-nav');
    el.classList.add('gp-focus');
    try {
      el.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /** Make sure focus exists inside the current scope; returns the focused element. */
  ensure(scope: NavScope, preferred?: () => HTMLElement | null): HTMLElement | null {
    const list = this.items(scope.root, this.current);
    if (this.scopeRoot !== scope.root || !this.current || !this.current.isConnected || !list.includes(this.current)) {
      this.scopeRoot = scope.root;
      const want = preferred?.() ?? null;
      this.set(want && list.includes(want) ? want : (list[0] ?? null));
    } else if (!this.current.classList.contains('gp-focus')) {
      this.set(this.current);
    }
    return this.current;
  }

  move(scope: NavScope, dir: NavDir): void {
    const list = this.items(scope.root, this.current);
    if (!list.length) return;
    const cur = this.ensure(scope);
    if (!cur) return;
    if (cur instanceof HTMLInputElement && cur.type === 'range' && (dir === 'left' || dir === 'right')) {
      const min = Number(cur.min || 0);
      const max = Number(cur.max || 100);
      const step = cur.step && cur.step !== 'any' ? Number(cur.step) : 1;
      const next = stepRange(Number(cur.value), min, max, step, dir === 'left' ? -1 : 1);
      if (String(next) !== cur.value) {
        cur.value = String(next);
        cur.dispatchEvent(new Event('input', { bubbles: true }));
        cur.dispatchEvent(new Event('change', { bubbles: true }));
      }
      // A slider handler may re-render; keep the ring on the same control.
      if (cur.isConnected) this.set(cur);
      return;
    }
    const idx = list.indexOf(cur);
    const rects = list.map((el) => el.getBoundingClientRect());
    let next = -1;
    const scroller = scrollerOf(cur);
    if (scroller) {
      // Inside the scrolling menu list, stay in the list while something lies that way,
      // so Play (drawn just under the list) does not skip the dancer and settings rows.
      const inside = list.map((el, i) => (el === cur || scrollerOf(el) === scroller ? i : -1)).filter((i) => i >= 0);
      const pick = nextFocusIndex(inside.map((i) => rects[i]!), inside.indexOf(idx), dir);
      if (pick >= 0) next = inside[pick]!;
    }
    if (next < 0) next = nextFocusIndex(rects, idx, dir);
    if (next >= 0) this.set(list[next]!);
  }

  confirm(scope: NavScope): void {
    const cur = this.ensure(scope);
    if (!cur || cur instanceof HTMLInputElement) return;
    const key = focusKey(cur);
    cur.click();
    // Clicking can re-render the scope (for example split-screen picks); restore the ring.
    requestAnimationFrame(() => {
      if (!this.active) return;
      const list = this.items(scope.root, cur);
      const again = cur.isConnected && list.includes(cur) ? cur : list.find((el) => focusKey(el) === key) ?? null;
      if (again) this.set(again);
    });
  }
}

export function focusKey(el: HTMLElement): string {
  if (el.id) return '#' + el.id;
  const data = Object.entries(el.dataset)
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  return `${el.tagName}:${data}:${(el.textContent ?? '').trim().slice(0, 24)}`;
}
