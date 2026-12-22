// Nachgeladener Block: sammelt den Stand aus dem Speicher, holt die Schriften und baut das PDF.
// Die Schriften liegen im Precache; die Erzeugung klappt deshalb auch offline.

import regularUrl from '../../assets/fonts/BeVietnamPro-Regular.ttf?url';
import semiboldUrl from '../../assets/fonts/BeVietnamPro-SemiBold.ttf?url';
import { clock } from '../clock.svelte';
import { categoryName, paidPayments, plannedItems, weddingDate } from '../data.svelte';
import { store } from '../db/store.svelte';
import { formatDay, formatMoney, formatRate } from '../i18n/format';
import { i18n, INTL_LOCALE, t } from '../i18n/index.svelte';
import { effectiveRate } from '../rates/rates.svelte';
import { buildPdf, type PdfData, type PdfEnv, type PdfScope } from './build';

async function fontBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

export async function pdfFile(scope: PdfScope = 'all'): Promise<File> {
  // Stand und Sprache vom Moment des Tippens, vor dem ersten Warten.
  const data: PdfData = {
    today: clock.today,
    weddingDate: weddingDate(),
    rate: effectiveRate(),
    items: plannedItems(),
    payments: paidPayments(),
    categories: store.list('category'),
    guests: store.list('guest'),
    seats: store.list('seat'),
    tables: store.list('table'),
  };
  const env: PdfEnv = { t, locale: INTL_LOCALE[i18n.locale], formatMoney, formatDay, formatRate, categoryName };
  const [regular, semibold] = await Promise.all([fontBytes(regularUrl), fontBytes(semiboldUrl)]);
  const bytes = await buildPdf(data, env, { regular, semibold }, scope);
  const name = t(scope === 'all' ? 'exports.files.overview' : 'exports.files.seating');
  return new File([bytes], `double-joy-${name}-${data.today}.pdf`, { type: 'application/pdf' });
}
