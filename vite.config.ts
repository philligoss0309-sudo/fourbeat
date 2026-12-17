import { defineConfig } from 'vitest/config';

// Relative asset URLs work at the site root and at /fourbeat/ on GitHub Pages.
const base = process.env.VITE_BASE || './';

export default defineConfig({
  base,
  server: { host: '0.0.0.0', port: 5173, strictPort: true },
  preview: { host: '0.0.0.0', port: 4173, strictPort: true, allowedHosts: true },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
