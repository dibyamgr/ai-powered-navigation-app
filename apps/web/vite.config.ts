import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  envDir: '../..',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    // Same-origin API access keeps the session cookie first-party, as in production.
    proxy: { '/api': process.env.API_ORIGIN ?? 'http://localhost:3000' },
  },
});
