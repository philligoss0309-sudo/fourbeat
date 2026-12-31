/**
 * Approved vocal set (SmokeDuck, Dec 26, 2026): Drífa grade and versus callouts, spoken story
 * dialogue, and four Jessica menu lines.
 *
 * Only names in RECORDED_VOCAL_SET_FILES play. Nothing is substituted for a missing line.
 * Not included on purpose: duo link-up lines (the banner stays silent), "New dancer unlocked!",
 * and the archived Free-tier menu barks.
 */
import { STORY_BEATS } from '../versions/v13_1';

export type DrifaGradeBark = `drifa-grade-${'S' | 'A' | 'B' | 'C' | 'D'}-${1 | 2 | 3}`;
export type DrifaVersusBark = `drifa-versus-${'win' | 'loss'}-${1 | 2 | 3}`;
export type StoryLineBark = `story-${string}-${number}`;
export type MenuLine = 'menu-welcome' | 'menu-locked' | 'menu-equipped' | 'menu-ready';
export type VocalSetBark = DrifaGradeBark | DrifaVersusBark | StoryLineBark | MenuLine;

const GRADES = ['S', 'A', 'B', 'C', 'D'] as const;
const TAKES = [1, 2, 3] as const;

export const MENU_LINE_SRCS: Record<MenuLine, string> = {
  'menu-welcome': './audio/menu/menu-open.mp3',
  'menu-locked': './audio/menu/menu-locked.mp3',
  'menu-equipped': './audio/menu/menu-equipped.mp3',
  'menu-ready': './audio/menu/menu-ready.mp3',
};

export const MENU_LINE_TEXT: Record<MenuLine, string> = {
  'menu-welcome': 'Welcome to Fourbeat.',
  'menu-locked': "That's still locked.",
  'menu-equipped': 'Equipped.',
  'menu-ready': 'Ready to start?',
};

/** story-<beat id>-<line number, from 1>. One bark per existing story line. */
export function storyLineBark(beatId: string, lineIndex: number): StoryLineBark {
  return `story-${beatId}-${lineIndex + 1}`;
}

/**
 * Delivery layout used by the ElevenLabs recording jobs:
 * audio/story/<beat id>/<beat id>-<line number>-<speaker>.mp3
 */
export function storyLineSrc(beatId: string, lineIndex: number): string {
  const speaker = STORY_BEATS.find((b) => b.id === beatId)?.lines[lineIndex]?.speaker ?? 'unknown';
  return `./audio/story/${beatId}/${beatId}-${lineIndex + 1}-${speaker}.mp3`;
}

/** Every file the approved set needs, with the path it must be delivered at. */
export function expectedVocalSetFiles(): { name: VocalSetBark; src: string }[] {
  const out: { name: VocalSetBark; src: string }[] = [];
  for (const g of GRADES) for (const t of TAKES) out.push({ name: `drifa-grade-${g}-${t}`, src: `./audio/grades/drifa-${g}-${t}.mp3` });
  for (const r of ['win', 'loss'] as const) for (const t of TAKES) out.push({ name: `drifa-versus-${r}-${t}`, src: `./audio/versus/drifa-${r}-${t}.mp3` });
  for (const beat of STORY_BEATS) beat.lines.forEach((_, i) => out.push({ name: storyLineBark(beat.id, i), src: storyLineSrc(beat.id, i) }));
  for (const m of Object.keys(MENU_LINE_SRCS) as MenuLine[]) out.push({ name: m, src: MENU_LINE_SRCS[m] });
  return out;
}

/**
 * Recorded files that have been delivered and checked, by bark name. The whole approved set
 * (162 clips, Dec 26, 2026) is in public/audio/, so this is every expected file.
 */
export const RECORDED_VOCAL_SET_FILES: ReadonlySet<string> = new Set<string>(expectedVocalSetFiles().map((f) => f.name));

export function vocalSetRecorded(name: string): boolean {
  return RECORDED_VOCAL_SET_FILES.has(name);
}

export function vocalSetSrc(name: string): string | null {
  const hit = expectedVocalSetFiles().find((f) => f.name === name);
  return hit ? hit.src : null;
}

/** Drífa joins the grade and versus rotations only once all of her takes are recorded. */
export function drifaGradeCalloutsReady(): boolean {
  return GRADES.every((g) => TAKES.every((t) => vocalSetRecorded(`drifa-grade-${g}-${t}`)));
}

export function drifaVersusCalloutsReady(): boolean {
  return (['win', 'loss'] as const).every((r) => TAKES.every((t) => vocalSetRecorded(`drifa-versus-${r}-${t}`)));
}

export function storyLineVocal(beatId: string, lineIndex: number): StoryLineBark | null {
  const name = storyLineBark(beatId, lineIndex);
  return vocalSetRecorded(name) ? name : null;
}

export function menuLineVocal(line: MenuLine): MenuLine | null {
  return vocalSetRecorded(line) ? line : null;
}
