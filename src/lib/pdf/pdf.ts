// Nachgeladener Block: sammelt den Stand aus dem Speicher, holt die Schriften und baut das PDF.
// Die Schriften liegen im Precache; die Erzeugung klappt deshalb auch offline.

import regularUrl from '../../assets/fonts/BeVietnamPro-Regular.ttf?url';
import semiboldUrl from '../../assets/fonts/BeVietnamPro-SemiBold.ttf?url';
import { clock } from '../clock.svelte';
import { categoryName, plannedItems, weddingDate } from '../data.svelte';
import { store } from '../db/store.svelte';
import { formatDay, formatMoney, formatRate } from '../i18n/format';
import { i18n, INTL_LOCALE, t } from '../i18n/index.svelte';
import { effectiveRate } from '../rates/rates.svelte';
import { buildPdf, type PdfData, type PdfEnv } from './build';

async function fontBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

export async function pdfFile(): Promise<File> {
  // Stand und Sprache vom Moment des Tippens, vor dem ersten Warten.
  const data: PdfData = {
    today: clock.today,
    weddingDate: weddingDate(),
    rate: effectiveRate(),
    items: plannedItems(),
    payments: store.list('payment'),
    categories: store.list('category'),
    guests: store.list('guest'),
    seats: store.list('seat'),
    tables: store.list('table'),
  };
  const env: PdfEnv = { t, locale: INTL_LOCALE[i18n.locale], formatMoney, formatDay, formatRate, categoryName };
  const [regular, semibold] = await Promise.all([fontBytes(regularUrl), fontBytes(semiboldUrl)]);
  const bytes = await buildPdf(data, env, { regular, semibold });
  return new File([bytes], `double-joy-${t('exports.files.overview')}-${data.today}.pdf`, { type: 'application/pdf' });
}
