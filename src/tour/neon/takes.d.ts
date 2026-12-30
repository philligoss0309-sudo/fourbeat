import type { CharacterId } from '../../characters';
export type Take = 'first' | 'signs' | 'marquee' | 'over' | 'static';
export function drawDancer(g: CanvasRenderingContext2D, echo: CanvasRenderingContext2D | null, take: Take, who: CharacterId, m: readonly number[], k: number, still: boolean): void;
export function drawFoe(g: CanvasRenderingContext2D, name: string, x: number, y: number, scale: number): void;
