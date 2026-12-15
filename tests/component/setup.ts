import 'fake-indexeddb/auto';
import { afterEach } from 'vitest';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import { resetNav } from '../../src/lib/ui/nav.svelte';

afterEach(() => {
  applyLocale('de');
  resetNav();
});
