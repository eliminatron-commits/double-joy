import { defineConfig, devices } from '@playwright/test';

// Die feste Uhr der Tests steht in Node; ohne dieselbe Zeitzone zeigte die Seite eine andere Stunde.
process.env.TZ = 'Europe/Berlin';

const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}/double-joy/`;
const APP_BUILD = 'e2e/.builds/app';
const SYNC_PORT = 8787;
const SYNC_URL = `http://localhost:${SYNC_PORT}`;

/** iPhone-Maße der 440×956-Klasse; als installierte App ohne Safari-Leisten. */
const iphone = {
  viewport: { width: 440, height: 956 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  locale: 'de-DE',
  timezoneId: process.env.TZ,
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
    // Ein hängender Schritt soll mit seinem Namen scheitern, nicht erst mit dem ganzen Test.
    actionTimeout: 10_000,
  },
  projects: [
    {
      name: 'webkit-iphone',
      use: { browserName: 'webkit', ...iphone, userAgent: devices['iPhone 15 Pro Max'].userAgent },
      // Echte Touch-Eingabe über CDP gibt es nur in Chromium.
      grepInvert: /@chromium-only|@realtouch/,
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
  webServer: [
    {
      // Eigener Build für die Tests: Er kennt den lokalen Sync-Server. dist/ bleibt unberührt.
      command: `npx vite build --outDir ${APP_BUILD} --logLevel error && npx vite preview --outDir ${APP_BUILD} --port ${PORT} --strictPort`,
      env: { VITE_SYNC_URL: SYNC_URL },
      url: BASE_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      // Der Sync-Server läuft lokal in workerd mit einer D1 im Arbeitsverzeichnis.
      command: `npx wrangler d1 migrations apply double-joy-sync --local && npx wrangler dev --port ${SYNC_PORT} --local`,
      cwd: 'worker',
      // Ohne Herkunft antwortet der Worker mit 403: Das genügt als Lebenszeichen.
      url: `${SYNC_URL}/v1/rooms/${'0'.repeat(64)}/changes`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
