/** Writes src/scores/limits.ts from the charts. Run after any chart change: npm run scores:limits */
import { readFileSync, writeFileSync } from 'node:fs';
import { buildLimits } from '../src/scores/build-limits';
import { CHART_VERSION } from '../src/songs/tracks';

const table = buildLimits((path) => readFileSync(`public/${path}`, 'utf8'));
writeFileSync(
  'src/scores/limits.ts',
  `/**
 * Written by \`npm run scores:limits\` from the charts. Don't edit by hand.
 * What a full run of each song and level holds: notes, what they pay, hold tails, holds, best score. One group for each way to play it.
 */
export const LIMITS_FOR = ${CHART_VERSION};
export const LIMITS: Readonly<Record<string, string>> = {
${Object.entries(table).map(([key, value]) => `  '${key}': '${value}',`).join('\n')}
};
`,
);
