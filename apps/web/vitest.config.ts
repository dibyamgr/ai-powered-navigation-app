import react from '@vitejs/plugin-react';
import { defineProject } from 'vitest/config';

export default defineProject({
  plugins: [react()],
  test: {
    name: 'web',
    environment: 'jsdom',
    // Local keys must not make tests contact Google.
    env: { VITE_GOOGLE_MAPS_BROWSER_KEY: '', VITE_GOOGLE_MAP_ID: '' },
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
