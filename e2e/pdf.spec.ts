import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { openApp, seed, setLanguage, type SeedRecord } from './helpers/app';
import { texts } from './helpers/data';
import { expectScreenOk, shoot, simulateSafeArea } from './helpers/layout';
import { sharedFiles, stubShare } from './helpers/share';

// Kurz nach Mitternacht in Berlin (Zeitzone der Tests): In UTC ist noch der Vortag. Der Dateiname muss
// den Kalendertag der App tragen, nicht den UTC-Tag.
const NOW = new Date('2027-06-15T00:30:00+02:00');
const TODAY = '2027-06-15';
const FILE_NAME = `double-joy-uebersicht-${TODAY}.pdf`;
// Ein gemerkter Tageskurs, eben geholt: Die App fragt währenddessen keine Kursquelle an.
const RATE_META = {
  rate: { rate: 27150, sourceDate: TODAY, fetchedAt: NOW.getTime(), source: 'frankfurter' },
  rateAttemptAt: NOW.getTime(),
};

const RECORDS: SeedRecord[] = [
  { id: 'c1', type: 'category', updatedAt: 1000, deleted: false, name: 'Tiệc cưới Ỡ', order: 1 },
  { id: 'i1', type: 'budgetItem', updatedAt: 1000, deleted: false, title: 'Áo dài Ẫu', plan: 120000, currency: 'EUR', note: '', categoryId: 'c1' },
  { id: 'i2', type: 'budgetItem', updatedAt: 1000, deleted: false, title: 'Posten Eins', plan: 50000000, currency: 'VND', note: '' },
  { id: 'p1', type: 'payment', updatedAt: 1000, deleted: false, budgetItemId: 'i1', amount: 50000, currency: 'EUR', date: '2026-05-01', kind: 'deposit' },
  { id: 'g1', type: 'guest', updatedAt: 1000, deleted: false, name: 'Mẫu Ắng', side: 'bride', household: '', status: 'yes', companions: 2, note: '', fromGermany: true },
  { id: 'g2', type: 'guest', updatedAt: 1000, deleted: false, name: 'Khách Ẵng Ỗ', side: 'groom', household: '', status: 'open', companions: 0, note: '', fromGermany: false },
  { id: 'g3', type: 'guest', updatedAt: 1000, deleted: false, name: 'Gast Eins', side: 'both', household: '', status: 'yes', companions: 1, note: '', fromGermany: true },
  { id: 't1', type: 'table', updatedAt: 1000, deleted: false, name: 'Bàn Hỷ Ễ', seats: 8, order: 1 },
  { id: 'seat:g1', type: 'seat', updatedAt: 1000, deleted: false, guestId: 'g1', tableId: 't1' },
  { id: 'setting:wedding', type: 'wedding', updatedAt: 1000, deleted: false, date: '2027-09-18' },
];

const PDF_HEAD = [0x25, 0x50, 0x44, 0x46]; // %PDF

async function openExport(page: Page, records: SeedRecord[] = RECORDS): Promise<void> {
  await page.clock.setFixedTime(NOW);
  await openApp(page);
  await seed(page, records, RATE_META);
  await page.getByRole('button', { name: 'Einstellungen öffnen' }).tap();
  await page.getByRole('button', { name: 'Übersicht als PDF' }).scrollIntoViewIfNeeded();
}

/** Lädt das PDF über den Rückfall herunter und liefert seine Bytes. */
async function downloadPdf(page: Page, label: string, name = FILE_NAME): Promise<Buffer> {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: label }).tap();
  const file = await download;
  expect(file.suggestedFilename()).toBe(name);
  return readFileSync((await file.path())!);
}

/** Der Text aller Seiten, ausgelesen wie im Unit-Test. */
async function pdfText(bytes: Uint8Array): Promise<string> {
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let n = 1; n <= doc.numPages; n += 1) {
    const content = await (await doc.getPage(n)).getTextContent();
    pages.push(content.items.map((entry) => ('str' in entry ? entry.str : '')).join(' '));
  }
  await task.destroy();
  return pages.join(' ').replace(/\s+/g, ' ');
}

/** Das PDF stammt aus dem Speicher der App: Gesetzte Namen stehen darin, vollständig. */
async function expectSeededContent(bytes: Uint8Array): Promise<void> {
  const text = await pdfText(bytes);
  for (const name of ['Tiệc cưới Ỡ', 'Áo dài Ẫu', 'Mẫu Ắng', 'Khách Ẵng Ỗ', 'Gast Eins', 'Bàn Hỷ Ễ']) {
    expect(text).toContain(name);
  }
}

test('„Übersicht als PDF“ gibt eine PDF-Datei an das Teilen-Menü, ohne fremde Adressen anzufragen', async ({ page }) => {
  await stubShare(page);
  await openExport(page);
  const origin = new URL(page.url()).origin;
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  await page.getByRole('button', { name: 'Übersicht als PDF' }).tap();
  await expect.poll(async () => (await sharedFiles(page)).length).toBe(1);

  const [file] = await sharedFiles(page);
  expect(file!.name).toBe(FILE_NAME);
  expect(file!.type).toBe('application/pdf');
  expect(file!.bytes.slice(0, 4)).toEqual(PDF_HEAD);
  await expect(page.getByRole('button', { name: 'Übersicht als PDF' })).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);

  // Schriften und nachgeladener Block kommen von der App selbst (im Precache, also auch offline).
  const web = requests.filter((url) => /^https?:/.test(url));
  expect(web.length).toBeGreaterThan(0);
  expect(web.filter((url) => new URL(url).origin !== origin)).toEqual([]);
});

test('der Tischplan gibt aus seinem Kopf ein eigenes PDF ohne Budget weiter', async ({ page }) => {
  await stubShare(page);
  await page.clock.setFixedTime(NOW);
  await openApp(page);
  await seed(page, RECORDS, RATE_META);
  await page.getByRole('main').getByRole('button', { name: /^Tischplan/ }).tap();
  await page.getByRole('button', { name: 'PDF mit Tischplan teilen' }).tap();
  await expect.poll(async () => (await sharedFiles(page)).length).toBe(1);

  const [file] = await sharedFiles(page);
  expect(file!.name).toBe(`double-joy-tischplan-${TODAY}.pdf`);
  expect(file!.type).toBe('application/pdf');
  expect(file!.bytes.slice(0, 4)).toEqual(PDF_HEAD);
});

test('ohne Teilen-Menü wird das PDF heruntergeladen', async ({ page }) => {
  await openExport(page);
  const bytes = await downloadPdf(page, 'Übersicht als PDF');
  expect([...bytes.subarray(0, 4)]).toEqual(PDF_HEAD);
  await expectSeededContent(new Uint8Array(bytes));
  await expect(page.getByText('Die Datei wurde heruntergeladen.')).toBeVisible();
});

for (const locale of ['de', 'vi'] as const) {
  test(`Export-Bereich mit PDF-Knopf ohne verdeckte Inhalte (${locale})`, async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await openApp(page);
    await seed(page, RECORDS, RATE_META);
    await setLanguage(page, locale);
    await page.getByRole('button', { name: texts(locale).t('settings.open'), exact: true }).tap();
    const label = locale === 'de' ? 'Übersicht als PDF' : 'Tổng quan (PDF)';
    await page.getByRole('button', { name: label }).scrollIntoViewIfNeeded();
    // Der Dateiname folgt der Sprache der App.
    await downloadPdf(page, label, locale === 'de' ? FILE_NAME : `double-joy-tong-quan-${TODAY}.pdf`);
    await expect(page.getByText(locale === 'de' ? 'Die Datei wurde heruntergeladen.' : 'Đã tải tệp xuống.')).toBeVisible();
    await simulateSafeArea(page, 'portrait');
    await expectScreenOk(page);
    await shoot(page, `${locale}/settings-export`);
  });
}

test('@chromium-only Seite 1 des PDFs ist im Browser gerendert sichtbar beschrieben', async ({ page }) => {
  await openExport(page);
  const bytes = await downloadPdf(page, 'Übersicht als PDF');

  // pdf.js aus node_modules unter der Adresse der App; über den Kontext, damit auch der Worker es erhält.
  await page.context().route(/\/__pdfjs\/(pdf(?:\.worker)?\.min\.mjs)$/, (route) =>
    route.fulfill({
      path: fileURLToPath(
        new URL(`../node_modules/pdfjs-dist/build/${new URL(route.request().url()).pathname.split('/').pop()}`, import.meta.url),
      ),
      contentType: 'text/javascript',
    }),
  );
  await page.addScriptTag({ type: 'module', url: '__pdfjs/pdf.min.mjs' });
  await page.waitForFunction(() => 'pdfjsLib' in globalThis);

  const rendered = await page.evaluate(async (base64) => {
    interface PdfJs {
      GlobalWorkerOptions: { workerSrc: string };
      getDocument(source: { data: Uint8Array }): {
        promise: Promise<{
          getPage(n: number): Promise<{
            getViewport(options: { scale: number }): { width: number; height: number };
            render(options: { canvasContext: CanvasRenderingContext2D; canvas: HTMLCanvasElement; viewport: unknown }): {
              promise: Promise<void>;
            };
          }>;
        }>;
      };
    }
    const pdfjs = (globalThis as unknown as { pdfjsLib: PdfJs }).pdfjsLib;
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('__pdfjs/pdf.worker.min.mjs', document.baseURI).href;
    const data = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const doc = await pdfjs.getDocument({ data }).promise;
    const pdfPage = await doc.getPage(1);
    const scale = 1.5;
    const viewport = pdfPage.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await pdfPage.render({ canvasContext: context, canvas, viewport }).promise;

    // Textbereich innerhalb der Ränder (40 pt), ohne Fußzeile. Gezählt werden dunkle, nicht rote
    // Bildpunkte: die Farbe des Fließtexts. Linien und Überschriften (rot) zählen nicht mit.
    const margin = 40 * scale;
    const x = Math.round(margin);
    const y = Math.round(margin);
    const width = Math.round(canvas.width - 2 * margin);
    const height = Math.round(canvas.height - margin - 62 * scale);
    const pixels = context.getImageData(x, y, width, height).data;
    let dark = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const [r, g, b] = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
      if (0.299 * r + 0.587 * g + 0.114 * b < 140 && r - g < 60) dark += 1;
    }
    return { share: dark / (width * height), image: canvas.toDataURL('image/png') };
  }, bytes.toString('base64'));

  // Die gerenderte Seite als Bild für die Sichtprüfung.
  mkdirSync('test-results/screens', { recursive: true });
  writeFileSync('test-results/screens/pdf-seite-1.png', Buffer.from(rendered.image.split(',')[1]!, 'base64'));
  // Leere Glyphen (etwa WOFF2 als Schrift) ergäben hier nahezu 0.
  expect(rendered.share).toBeGreaterThan(0.002);
});
