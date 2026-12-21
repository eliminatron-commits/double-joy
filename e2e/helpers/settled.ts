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
    await Promise.all(
      document
        .getAnimations()
        .filter(ends)
        .map((animation) => animation.finished.catch(() => undefined)),
    );
  });
}
