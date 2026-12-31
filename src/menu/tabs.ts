import './tabs.css';

/**
 * The tabs of a card (Options, Unlocks): one `[role="tab"][data-tab]` per `[role="tabpanel"][data-panel]`.
 * The card keeps the tab it was left on until the page reloads.
 */
export class CardTabs {
  private readonly tabs: HTMLButtonElement[];
  private readonly panels: HTMLElement[];
  current: string;

  constructor(private readonly root: HTMLElement, private readonly changed: (tab: string) => void = () => {}) {
    this.tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    this.panels = [...root.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
    this.current = this.tabs[0]!.dataset.tab!;
    for (const tab of this.tabs) tab.addEventListener('click', () => this.show(tab.dataset.tab!));
    root.querySelector('[role="tablist"]')!.addEventListener('keydown', (event) => {
      const next = stepTab(this.tabs.map((tab) => tab.dataset.tab!), this.current, (event as KeyboardEvent).key);
      if (!next) return;
      event.preventDefault();
      this.show(next);
      this.tab.focus();
    });
    this.show(this.current);
  }

  get tab(): HTMLButtonElement {
    return this.tabs.find((tab) => tab.dataset.tab === this.current)!;
  }

  show(name: string): void {
    const moved = name !== this.current;
    this.current = name;
    for (const tab of this.tabs) {
      const on = tab.dataset.tab === name;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
    }
    for (const panel of this.panels) panel.hidden = panel.dataset.panel !== name;
    if (moved) this.root.querySelector('.visuals-body')?.scrollTo(0, 0);
    this.changed(name);
  }

  /** The dot that says something new is behind this tab. */
  mark(name: string, fresh: boolean): void {
    const dot = this.tabs.find((tab) => tab.dataset.tab === name)?.querySelector<HTMLElement>('.new-dot');
    if (dot) dot.hidden = !fresh;
  }
}

/** Where an arrow key leads along the row, wrapping at both ends. Null for any other key. */
export function stepTab(names: readonly string[], current: string, key: string): string | null {
  const at = names.indexOf(current);
  if (key === 'Home') return names[0] ?? null;
  if (key === 'End') return names[names.length - 1] ?? null;
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') return null;
  return names[(at + (key === 'ArrowRight' ? 1 : -1) + names.length) % names.length] ?? null;
}

/** A row that opens and closes the part of a card named by its `aria-controls`. */
export function wireFold(button: HTMLButtonElement): void {
  const body = document.getElementById(button.getAttribute('aria-controls')!)!;
  button.addEventListener('click', () => {
    body.hidden = !body.hidden;
    button.setAttribute('aria-expanded', String(!body.hidden));
    if (!body.hidden) body.scrollIntoView({ block: 'nearest' });
  });
}
