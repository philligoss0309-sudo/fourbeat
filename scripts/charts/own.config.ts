import { defineConfig } from 'vitest/config';

/** Kept out of the normal test run: it only writes a file. See charts.py. */
export default defineConfig({ test: { include: ['scripts/charts/own.dump.ts'] } });
