import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    watch: {
      // Browser profiles are locked and updated constantly during capture; they are not application sources.
      ignored: ['**/.browser-cache/**', '**/.cache/**', '**/docs/images/**', '**/docs/videos/**'],
    },
  },
  resolve: { alias: { '@': '/src' } },
  test: { include: ['tests/**/*.test.ts'] },
});
