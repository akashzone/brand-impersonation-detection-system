import { defineConfig, devices } from '@playwright/test';

// Uses the browser that is already installed, so nothing has to be downloaded.
const channel = process.platform === 'win32' ? 'msedge' : 'chrome';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: 'http://localhost:4173', channel, trace: 'retain-on-failure' },
  projects: [
    { name: 'computer', use: { viewport: { width: 1280, height: 800 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel } },
  ],
  webServer: [
    {
      command: 'node e2e/start-backend.cjs',
      url: 'http://127.0.0.1:4310/api/health',
      reuseExistingServer: false,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
    },
    {
      command: 'npx vite build && npx vite preview --port 4173',
      url: 'http://localhost:4173',
      reuseExistingServer: false,
      env: { API_URL: 'http://127.0.0.1:4310' },
    },
  ],
});
