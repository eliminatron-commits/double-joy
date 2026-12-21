import { readFileSync } from 'node:fs';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { startupLinks } from './scripts/devices.mjs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/** GitHub-Pages-Projektseite: alles liegt unter /double-joy/. */
const BASE = '/double-joy/';

const buildTime = process.env.BUILD_TIME ?? new Date().toISOString();
const commit = (process.env.GITHUB_SHA ?? 'dev').slice(0, 7);

/** Trägt die Startbild-Links für jede iPhone-Klasse in index.html ein (Liste in scripts/devices.mjs). */
function startupImages(): Plugin {
  return {
    name: 'double-joy:startup-images',
    transformIndexHtml: () => startupLinks(BASE),
  };
}

/**
 * jsPDF lädt html2canvas, canvg und DOMPurify nur für HTML- und SVG-Ausgabe nach, die die App nicht
 * nutzt. Alle drei zeigen auf ein leeres Modul, damit sie weder im Build noch im Precache landen.
 * Der Name des leeren Moduls darf keinen der drei Namen enthalten (scripts/check-build.mjs).
 */
const UNUSED_JSPDF_DEPS = new Set(['html2canvas', 'canvg', 'dompurify']);
const UNUSED_ID = '\0jspdf-unused';

function unusedJsPdfDeps(): Plugin {
  return {
    name: 'double-joy:unused-jspdf-deps',
    enforce: 'pre',
    resolveId: (id) => (UNUSED_JSPDF_DEPS.has(id) ? UNUSED_ID : null),
    load: (id) => (id === UNUSED_ID ? 'export default {};' : null),
  };
}

export default defineConfig({
  base: BASE,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TIME__: JSON.stringify(buildTime),
    __COMMIT__: JSON.stringify(commit),
  },
  plugins: [
    svelte(),
    startupImages(),
    unusedJsPdfDeps(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      // Registrierung von Hand (src/lib/pwa/update.svelte.ts), kein virtual:pwa-register.
      injectRegister: false,
      registerType: 'prompt',
      scope: BASE,
      includeManifestIcons: false,
      manifest: {
        id: BASE,
        name: 'Double Joy',
        short_name: 'Double Joy',
        lang: 'de',
        display: 'standalone',
        orientation: 'portrait',
        scope: BASE,
        start_url: BASE,
        background_color: '#faf7f4',
        theme_color: '#7a1216',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        // Schriften (ttf) und Medien gehören in den Precache; Startbilder lädt iOS selbst.
        globPatterns: ['**/*.{js,css,html,ttf,woff2,png,svg,webp,jpg,ico}'],
        globIgnores: ['splash/**'],
      },
      devOptions: { enabled: false },
    }),
  ],
});
