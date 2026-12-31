import type { CharacterId } from '../dancers/characters';

/** Menu light colors per dancer: her note color, then the wash behind her. */
export const MENU_COLORS: Record<CharacterId, readonly [string, string]> = {
  neon: ['#2ee9ff', '#e040fb'],
  ginger: ['#ff9a2e', '#2a8bff'],
  cherry: ['#ff3d6e', '#ffb3cf'],
  sage: ['#38f2a8', '#ff7ab8'],
  cadence: ['#ff2d7e', '#8a5cff'],
  drifa: ['#9fe0ff', '#ffd98a'],
};
