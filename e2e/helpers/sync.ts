import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { test } from '@playwright/test';
import { openApp } from './app';

export const SYNC_ORIGIN = 'http://localhost:8787';

export interface Phone {
  context: BrowserContext;
  page: Page;
  /** Anfragen an den Sync-Server, die dieses Gerät gestellt hat. */
  requests: string[];
}

const phones: BrowserContext[] = [];

/**
 * Schließt die Geräte eines Tests. Playwright räumt nur seinen eigenen Kontext weg: Ohne das liefen die
 * Geräte aller früheren Tests samt Abgleich weiter und bremsten die späteren bis zur Zeitüberschreitung.
 */
export async function closePhones(): Promise<void> {
  await Promise.all(phones.splice(0).map((context) => context.close()));
}

/** Ein weiteres „iPhone“ mit eigenem Speicher – mit denselben Maßen wie das Projekt. */
export async function newPhone(browser: Browser): Promise<Phone> {
  const use = test.info().project.use;
  const context = await browser.newContext({
    baseURL: use.baseURL,
    viewport: use.viewport,
    deviceScaleFactor: use.deviceScaleFactor,
    isMobile: use.isMobile,
    hasTouch: use.hasTouch,
    locale: use.locale,
    timezoneId: use.timezoneId,
    userAgent: use.userAgent,
    serviceWorkers: 'block',
    // Zwei Geräte zugleich: Ohne Grafikprozessor zeichnet WebKit das bewegte Lackbild auf der CPU und
    // bremst damit den Abgleich, um den es hier geht.
    reducedMotion: 'reduce',
  });
  phones.push(context);
  const page = await context.newPage();
  const requests: string[] = [];
  context.on('request', (request) => {
    if (request.url().startsWith(SYNC_ORIGIN)) requests.push(`${request.method()} ${request.url()}`);
  });
  await openApp(page);
  return { context, page, requests };
}

export async function openSettings(page: Page): Promise<void> {
  await page.locator('[data-tab="overview"]').tap();
  const heading = page.getByRole('heading', { level: 1, name: 'Einstellungen' });
  // Der Tab merkt sich seine Seite: Lagen die Einstellungen schon obenauf, sind sie jetzt wieder da.
  if (!(await heading.isVisible())) await page.getByRole('button', { name: 'Einstellungen öffnen' }).tap();
  await expect(heading).toBeVisible();
}

export const status = (page: Page) => page.locator('[data-sync-status]').first();

/** Erstes Gerät: Code erzeugen. Liefert den angezeigten Code. */
export async function createCode(page: Page): Promise<string> {
  await openSettings(page);
  await page.getByRole('button', { name: 'Code erzeugen', exact: true }).tap();
  await page.getByRole('button', { name: 'Erzeugen', exact: true }).tap();
  const code = page.getByTestId('pair-code');
  await expect(code).toBeVisible();
  const text = ((await code.textContent()) ?? '').trim();
  await page.getByRole('button', { name: 'Fertig', exact: true }).tap();
  return text;
}

/** Zweites Gerät: Code eintippen, auf die Bestätigung warten, schließen. */
export async function joinWithCode(page: Page, code: string): Promise<void> {
  await openSettings(page);
  await page.getByRole('button', { name: 'Code scannen oder eingeben' }).tap();
  await page.getByLabel('Paar-Code').fill(code);
  await page.getByRole('button', { name: 'Koppeln', exact: true }).tap();
  await expect(page.getByText('Gekoppelt.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Fertig', exact: true }).tap();
}

/** Gleicht über den Knopf in den Einstellungen ab und wartet auf „Aktuell“. */
export async function syncNow(page: Page): Promise<void> {
  await openSettings(page);
  await page.getByRole('button', { name: 'Jetzt abgleichen' }).tap();
  await expect(status(page)).toHaveAttribute('data-sync-status', 'current');
}

/** Trennt dieses Gerät vom Sync-Server (wie Flugmodus, ohne die Seite neu zu laden). */
export async function goOffline(phone: Phone): Promise<void> {
  await phone.context.route(`${SYNC_ORIGIN}/**`, (route) => route.abort());
}

export async function goOnline(phone: Phone): Promise<void> {
  await phone.context.unroute(`${SYNC_ORIGIN}/**`);
}

export async function addGuest(page: Page, name: string): Promise<void> {
  await page.locator('[data-tab="guests"]').tap();
  await page.getByRole('button', { name: 'Gast hinzufügen' }).first().tap();
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Speichern', exact: true }).tap();
  await page.getByRole('button', { name: 'Fertig', exact: true }).tap();
}
