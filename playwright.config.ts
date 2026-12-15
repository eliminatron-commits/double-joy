import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}/double-joy/`;

/** iPhone-Maße der 440×956-Klasse; als installierte App ohne Safari-Leisten. */
const iphone = {
  viewport: { width: 440, height: 956 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  locale: 'de-DE',
  timezoneId: 'Europe/Berlin',
};

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',
  outputDir: 'test-results/artifacts',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  timeout: 30_000,
  use: {
    // Der Schrägstrich am Ende zählt: page.goto('./') landet im Basispfad.
    baseURL: BASE_URL,
    serviceWorkers: 'block',
    trace: 'off',
  },
  projects: [
    {
      name: 'webkit-iphone',
      use: { browserName: 'webkit', ...iphone, userAgent: devices['iPhone 15 Pro Max'].userAgent },
      grepInvert: /@chromium-only/,
    },
    {
      // Nur für echte Touch-Eingabe über CDP und als Gegenprobe.
      name: 'chromium-touch',
      use: { browserName: 'chromium', ...iphone },
      grep: /@realtouch|@chromium-only/,
    },
  ],
  // Zeitmessungen laufen nicht im Lauf, der die Auslieferung freigibt (geteilte Runner schwanken).
  grepInvert: process.env.CI ? /@perf/ : undefined,
  webServer: {
    // Im Workflow ist dist/ schon gebaut und geprüft; dort wird genau dieser Stand getestet.
    command: process.env.CI
      ? `npx vite preview --port ${PORT} --strictPort`
      : `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
