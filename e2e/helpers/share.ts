import type { Page } from '@playwright/test';

/**
 * Ersetzt das Teilen-Menü (in Playwright nicht vorhanden): Die geteilte Datei wird festgehalten.
 * `behaviour` stellt die Fälle nach, die auf dem iPhone vorkommen.
 */
export async function stubShare(page: Page, behaviour: 'ok' | 'cancel' | 'expired' | 'fail' = 'ok'): Promise<void> {
  await page.addInitScript((mode) => {
    const shared: { name: string; type: string; text: string; bytes: number[] }[] = [];
    Object.defineProperty(window, '__shared', { value: shared });
    Object.defineProperty(navigator, 'canShare', { value: (data: ShareData) => !!data.files?.length, configurable: true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: ShareData) => {
        if (mode === 'cancel') throw new DOMException('Abgebrochen', 'AbortError');
        if (mode === 'expired') throw new DOMException('Keine Nutzergeste', 'NotAllowedError');
        if (mode === 'fail') throw new DOMException('Fehler', 'DataError');
        for (const file of data.files ?? []) {
          const buffer = new Uint8Array(await file.arrayBuffer());
          shared.push({ name: file.name, type: file.type, text: new TextDecoder().decode(buffer), bytes: [...buffer.slice(0, 8)] });
        }
      },
    });
  }, behaviour);
}

export async function sharedFiles(page: Page): Promise<{ name: string; type: string; text: string; bytes: number[] }[]> {
  return page.evaluate(() => (window as unknown as { __shared: never[] }).__shared);
}
