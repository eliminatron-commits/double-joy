// Zeitmessung mit 300 Gästen, nur in Chromium (CDP): Aufbau der Liste und Bildabstände beim Scrollen.
// Läuft nicht im Lauf, der die Auslieferung freigibt (geteilte Runner schwanken); die Werte stehen in den
// Anmerkungen des Tests, damit sie festgehalten werden können.
import { expect, test } from '@playwright/test';
import { openApp, seed } from './helpers/app';
import { guest } from './helpers/data';
import { realTouch } from './helpers/touch';

const COUNT = 300;
const SIDES = ['bride', 'groom', 'both'] as const;
const STATUSES = ['open', 'yes', 'no'] as const;

/** Der Wert, unter dem der Anteil `share` aller Werte liegt. */
function percentile(values: number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(share * sorted.length) - 1)]!;
}

test('@perf @chromium-only 300 Gäste: Liste baut sich unter 300 ms auf, Bildabstände beim Scrollen bei 4-facher CPU-Drosselung', async ({ page }) => {
  await openApp(page);
  await seed(
    page,
    Array.from({ length: COUNT }, (_, index) =>
      guest(`g${index}`, `Gast Nummer ${String(index + 1).padStart(3, '0')}`, {
        side: SIDES[index % 3],
        status: STATUSES[index % 3],
        companions: index % 4,
        household: `Haushalt ${index % 40}`,
      }),
    ),
  );

  // (a) Vom Tippen auf „Gäste“ bis zum Bild nach der 300. Zeile. Der Zeitpunkt des Tippens ist das
  // click-Ereignis (erfasst, bevor die App es sieht); die Messung steht vor dem Tippen bereit.
  const build = await page.evaluateHandle(() => {
    const tabButton = document.querySelector<HTMLElement>('[data-tab="guests"]')!;
    const result = new Promise<number>((resolve) => {
      let start = 0;
      tabButton.addEventListener(
        'click',
        () => {
          start = performance.now();
        },
        { capture: true, once: true },
      );
      const observer = new MutationObserver(() => {
        if (document.querySelectorAll('main li').length < 300) return;
        observer.disconnect();
        requestAnimationFrame(() => resolve(performance.now() - start));
      });
      observer.observe(document.body, { childList: true, subtree: true });
    });
    return { result };
  });
  await page.locator('[data-tab="guests"]').tap();
  const buildMs = await build.evaluate((probe) => probe.result);
  await expect(page.getByRole('listitem')).toHaveCount(COUNT);

  // (b) Bildabstände beim Scrollen mit echter Touch-Geste und gedrosselter CPU.
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let gaps: number[];
  try {
    const frames = await page.evaluateHandle(() => {
      const stamps: number[] = [];
      let running = true;
      const loop = (now: number): void => {
        stamps.push(now);
        if (running) requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      return {
        stamps,
        stop: () => {
          running = false;
        },
      };
    });
    // Echte Touch-Ereignisse wie im Tischplan-Test: zwölfmal von unten nach oben wischen.
    const touch = await realTouch(page);
    for (let swipe = 0; swipe < 12; swipe += 1) {
      await touch.swipe({ x: 220, y: 700 }, { x: 220, y: 180 }, 10, 12);
    }
    gaps = await frames.evaluate((probe) => {
      probe.stop();
      return probe.stamps.slice(1).map((stamp, index) => stamp - probe.stamps[index]!);
    });
  } finally {
    await client.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }

  // Die Liste hat sich wirklich bewegt: Sonst messen wir ein stehendes Bild.
  const scrolled = await page.locator('main').evaluate((element) => element.scrollTop);
  expect(scrolled).toBeGreaterThan(0);

  const p95 = percentile(gaps, 0.95);
  test.info().annotations.push(
    { type: 'perf Aufbau (ms)', description: buildMs.toFixed(1) },
    { type: 'perf Bildabstand p95 (ms)', description: p95.toFixed(1) },
    { type: 'perf Bildabstand p50 (ms)', description: percentile(gaps, 0.5).toFixed(1) },
    { type: 'perf Bildabstand max (ms)', description: Math.max(...gaps).toFixed(1) },
    { type: 'perf Bilder', description: String(gaps.length + 1) },
    { type: 'perf gescrollt (px)', description: String(Math.round(scrolled)) },
  );

  expect(buildMs).toBeLessThan(300);
  expect(p95).toBeLessThan(34);
});
