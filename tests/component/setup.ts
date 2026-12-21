import 'fake-indexeddb/auto';
import { afterEach } from 'vitest';
import { applyLocale } from '../../src/lib/i18n/index.svelte';
import { resetNav } from '../../src/lib/ui/nav.svelte';
import { dismissToast } from '../../src/lib/ui/toast.svelte';

// jsdom misst nichts und kennt deshalb keinen ResizeObserver; `bind:offsetHeight` (Screen.svelte) braucht ihn.
globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
};

afterEach(() => {
  dismissToast();
  applyLocale('de');
  resetNav();
});
