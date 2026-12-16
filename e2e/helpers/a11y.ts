// Barrierefreiheit je Bildschirm mit axe-core: Kontrast (WCAG AA), Beschriftungen, Rollen.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, type Page } from '@playwright/test';

const source = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

interface Violation {
  id: string;
  impact?: string | null;
  nodes: { target: unknown[]; failureSummary?: string }[];
}

/** Prüft die sichtbare Seite gegen die Regeln für WCAG 2.1 A und AA. */
export async function expectAccessible(page: Page): Promise<void> {
  // Am ruhenden Bild: Während ein Sheet einblendet, misst axe den Kontrast halb durchsichtiger Flächen.
  await page.evaluate(async () => {
    await Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => undefined)));
  });
  await page.evaluate(source);
  const violations = await page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (context: unknown, options: unknown) => Promise<{ violations: Violation[] }> } }).axe;
    const result = await axe.run(
      // Die Attrappe für Dynamic Island und Home-Indikator gehört nicht zur App.
      { exclude: ['#safe-area-sim'] },
      { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } },
    );
    return result.violations;
  });
  const summary = violations.flatMap((violation: Violation) =>
    violation.nodes.map(
      (node) => `${violation.id} (${violation.impact ?? '–'}): ${String(node.target.join(' '))} – ${(node.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 220)}`,
    ),
  );
  expect(summary).toEqual([]);
}
