import { svelte } from '@sveltejs/vite-plugin-svelte';
import { svelteTesting } from '@testing-library/svelte/vite';
import { defineConfig } from 'vitest/config';

// Bewusst getrennt von vite.config.ts: Tests brauchen weder PWA-Plugin noch Basispfad.
export default defineConfig({
  plugins: [svelte(), svelteTesting()],
  define: {
    __APP_VERSION__: JSON.stringify('0.0.0-test'),
    __BUILD_TIME__: JSON.stringify('1970-01-01T00:00:00.000Z'),
    __COMMIT__: JSON.stringify('test'),
  },
  test: {
    projects: [
      {
        extends: true,
        test: { name: 'unit', environment: 'node', include: ['tests/unit/**/*.test.ts'] },
      },
      {
        extends: true,
        test: {
          name: 'component',
          environment: 'jsdom',
          include: ['tests/component/**/*.test.ts'],
          // Das Aufräumen der Testing Library wird von `projects` nicht geerbt.
          setupFiles: ['@testing-library/svelte/vitest', 'tests/component/setup.ts'],
        },
      },
      // Eigene Konfiguration: läuft in workerd gegen eine lokale D1, ohne die Svelte-Plugins.
      'worker/vitest.config.ts',
    ],
  },
});
