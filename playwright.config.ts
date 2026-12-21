import { defineConfig, devices } from '@playwright/test';

const url = 'http://localhost:4183/fahrstunden-manager/';

export default defineConfig({
  testDir: 'e2e',
  timeout: 15_000,
  fullyParallel: true,
  // More parallel browsers stall on Windows; two are stable and faster overall.
  workers: 2,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL: url, actionTimeout: 5_000 },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'] } },
    // WebKit runs on GitHub only: antivirus software on Windows may block its unsigned binaries.
    ...(process.env.CI ? [{ name: 'iphone', use: { ...devices['iPhone 15'] } }] : []),
  ],
  // Tests run against the production build, so CSP and service worker are active.
  webServer: {
    // Not `vite preview`: on Windows that process was regularly held for about 10 seconds.
    command: 'npm run build && node e2e/staticServer.mjs 4183',
    url,
    env: { BASE_PATH: '/fahrstunden-manager/' },
    reuseExistingServer: false,
  },
});
