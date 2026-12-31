import type { CharacterId } from '../../dancers/characters';
/** Phone-charm versions of the cast, about 100 tall with their feet at 0,0. Holes are cut, so what is behind shows. */
export function chibi(g: CanvasRenderingContext2D, who: CharacterId, beat: number, still: boolean): void;
export function strapColors(who: CharacterId): readonly string[];
export function charmHeight(who: CharacterId): number;
