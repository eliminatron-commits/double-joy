import { fileURLToPath } from 'node:url';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// Die Tests laufen in workerd gegen eine lokale D1; die Migrationen spielt test/setup.ts ein.
export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      remoteBindings: false,
      wrangler: { configPath: here('./wrangler.jsonc') },
      miniflare: { bindings: { TEST_MIGRATIONS: await readD1Migrations(here('./migrations')) } },
    }),
  ],
  test: {
    name: 'worker',
    root: here('.'),
    include: ['test/**/*.test.ts'],
    setupFiles: ['test/setup.ts'],
  },
}));
