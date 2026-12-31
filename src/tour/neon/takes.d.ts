import type { CharacterId } from '../../dancers/characters';
export type Take = 'first' | 'signs' | 'marquee' | 'over' | 'static';
export function drawDancer(g: CanvasRenderingContext2D, echo: CanvasRenderingContext2D | null, take: Take, who: CharacterId, m: readonly number[], k: number, still: boolean): void;
export function drawFoe(g: CanvasRenderingContext2D, name: string, x: number, y: number, scale: number): void;
/** One line of a sign or a pair of wings: path, nothing, color, width. */
export type Tube = readonly [string, null, string, number];
export const SIGN: Record<CharacterId, () => Tube[]>;
export const WING: Record<CharacterId, (chest: readonly [number, number], kick: number, body: { hip: readonly [number, number] }) => Tube[]>;
export function flat(path: string): number[][][];
export function tube(g: CanvasRenderingContext2D, lines: number[][][], color: string, width: number, m: readonly number[], k: number, alpha?: number): void;
