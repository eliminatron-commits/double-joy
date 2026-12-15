import { expect, test } from '@playwright/test';
import { IPHONE_CLASSES, ORIENTATIONS, splashName } from '../scripts/devices.mjs';

// Für jede iPhone-Klasse und Ausrichtung trifft im Browser genau ein Startbild-Link, und die Datei ist da.
for (const device of IPHONE_CLASSES) {
  for (const orientation of ORIENTATIONS) {
    test(`Startbild ${device.w}×${device.h}@${device.dpr} ${orientation}`, async ({ browser, baseURL, request }) => {
      const portrait = orientation === 'portrait';
      const context = await browser.newContext({
        viewport: portrait ? { width: device.w, height: device.h } : { width: device.h, height: device.w },
        screen: { width: device.w, height: device.h },
        deviceScaleFactor: device.dpr,
        isMobile: true,
        hasTouch: true,
        serviceWorkers: 'block',
      });
      const page = await context.newPage();
      await page.goto(baseURL!);
      const matching = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLLinkElement>('link[rel="apple-touch-startup-image"]')]
          .filter((link) => window.matchMedia(link.media).matches)
          .map((link) => link.getAttribute('href')),
      );
      expect(matching).toEqual([`/double-joy/splash/${splashName(device, orientation)}`]);
      const response = await request.get(new URL(matching[0]!, baseURL).href);
      expect(response.status()).toBe(200);
      expect(response.headers()['content-type']).toContain('image/png');
      await context.close();
    });
  }
}

test('eine unbekannte Bildschirmklasse trifft keinen Link', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ viewport: { width: 320, height: 693 }, screen: { width: 320, height: 693 }, deviceScaleFactor: 3 });
  const page = await context.newPage();
  await page.goto(baseURL!);
  const matching = await page.evaluate(
    () => [...document.querySelectorAll<HTMLLinkElement>('link[rel="apple-touch-startup-image"]')].filter((link) => window.matchMedia(link.media).matches).length,
  );
  expect(matching).toBe(0);
  await context.close();
});
