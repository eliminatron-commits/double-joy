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
    const frames = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    // Nachsehen statt auf `finished` warten: Scrollt das Lackbild währenddessen aus der Sicht, hält die App
    // seine Boote an, und deren Ende käme nie. Ein Seitenwechsel beginnt erst mit dem nächsten Bild, und mit der
    // alten Seite brechen auch ihre Animationen ab: Ruhe herrscht erst, wenn zweimal in Folge nichts läuft.
    for (let quiet = 0; quiet < 2; quiet = document.getAnimations().some(ends) ? 0 : quiet + 1) await frames();
  });
}
