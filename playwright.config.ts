import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests',
  workers: 1,
  timeout: 45_000,
  use: { channel: process.env.KINETIC_BROWSER as 'chrome' | 'msedge' | undefined, launchOptions: { executablePath: process.env.KINETIC_BROWSER_BINARY, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } },
  projects: [
    { name: 'development', use: { baseURL: 'http://localhost:5173' } },
    { name: 'production', use: { baseURL: 'http://localhost:4173' } },
  ],
  webServer: [
    { command: 'npm run dev -- --host localhost --strictPort', url: 'http://localhost:5173', reuseExistingServer: true },
    { command: 'npm run preview -- --host localhost --strictPort', url: 'http://localhost:4173', reuseExistingServer: true },
  ],
});


