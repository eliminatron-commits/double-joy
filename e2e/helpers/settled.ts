import type { Page } from '@playwright/test';

/**
 * Wartet, bis laufende Übergänge (z. B. das Einblenden eines Sheets) beendet sind. Was endlos läuft
 * (Wasser, Laternen), am Scrollen hängt oder angehalten ist (Lackbild außer Sicht), endet nie und zählt nicht.
 */
export async function settled(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const ends = (animation: Animation) =>
      animation.playState === 'running' &&
      animation.timeline instanceof DocumentTimeline &&
      Number.isFinite(animation.effect?.getComputedTiming().endTime);
    // Ein Seitenwechsel beginnt erst mit dem nächsten Bild, und mit der alten Seite brechen auch ihre
    // Animationen ab: Ruhe herrscht erst, wenn danach nichts Neues mehr läuft.
    const frames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await frames();
    for (let active = document.getAnimations().filter(ends); active.length > 0; active = document.getAnimations().filter(ends)) {
      await Promise.all(active.map((animation) => animation.finished.catch(() => undefined)));
      await frames();
    }
  });
}
