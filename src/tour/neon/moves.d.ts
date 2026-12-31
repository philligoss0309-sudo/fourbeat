import type { CharacterId } from '../../dancers/characters';
export interface Dance { half: 0 | 1 }
export interface Pose { dx: number }
export const DANCERS: Record<CharacterId, Dance>;
export function poseAt(dance: Dance, beat: number): { p: Pose; sx: number };
export function bend(who: CharacterId, pose: Pose): (o: unknown) => unknown;
export function setDt(seconds: number): void;
export function resetSprings(): void;
