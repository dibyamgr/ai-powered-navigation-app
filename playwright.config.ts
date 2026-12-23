import { defineConfig, devices } from '@playwright/test';

const WEB_PORT = 5273;
const API_PORT = 3100;
const WEB_ORIGIN = `http://localhost:${WEB_PORT}`;

/** Runs against fake providers and an in-process database: no keys, Docker or network needed. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: WEB_ORIGIN,
    trace: 'retain-on-failure',
    timezoneId: 'America/St_Johns',
    locale: 'en-CA',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 360, height: 740 } } },
  ],
  webServer: [
    {
      command: 'npx tsx src/testing/e2e-server.ts',
      cwd: 'apps/api',
      env: { E2E_API_PORT: String(API_PORT), E2E_WEB_ORIGIN: WEB_ORIGIN },
      url: `http://localhost:${API_PORT}/health/live`,
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort`,
      cwd: 'apps/web',
      env: {
        API_ORIGIN: `http://localhost:${API_PORT}`,
        // Local keys must not make tests contact Google.
        VITE_GOOGLE_MAPS_BROWSER_KEY: '',
        VITE_GOOGLE_MAP_ID: '',
      },
      url: WEB_ORIGIN,
    },
  ],
});
