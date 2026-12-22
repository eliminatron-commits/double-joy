// PDF-Übersicht: Budget, Gästeliste und Tischplan auf A4 hoch. Läuft ohne Speicher und Sprachzustand,
// damit der Test sie in Node mit den Schriftdateien von der Platte prüfen kann.
//
// Schrift: Be Vietnam Pro als TTF. WOFF2 ergäbe Seiten, deren Text sich auslesen lässt, die aber leer
// aussehen. jsPDF formt nichts und kann fehlende Zeichen nicht überspringen – deshalb NFC und ein
// sichtbarer Ersatz für jedes Zeichen ohne Glyphe.

import { jsPDF } from 'jspdf';
import { autoTable, type CellInput, type RowInput, type UserOptions } from 'jspdf-autotable';
import type { formatDay, formatMoney, formatRate } from '../i18n/format';
import type { t as translate } from '../i18n/index.svelte';
import {
  countGuests,
  partySize,
  seatingPlan,
  sortGuests,
  summarizeBudget,
  titleCategory,
  type BudgetLine,
  type Totals,
} from '../model/selectors';
import type {
  BudgetItemRecord,
  CategoryRecord,
  Day,
  GuestRecord,
  PaymentRecord,
  SeatRecord,
  TableRecord,
} from '../model/types';
import type { EffectiveRate } from '../rates/rates.svelte';

export interface PdfData {
  /** Erstellungstag. */
  today: Day;
  weddingDate: Day | undefined;
  /** Der geltende Kurs oder undefined. */
  rate: EffectiveRate | undefined;
  items: readonly BudgetItemRecord[];
  payments: readonly PaymentRecord[];
  categories: readonly CategoryRecord[];
  guests: readonly GuestRecord[];
  seats: readonly SeatRecord[];
  tables: readonly TableRecord[];
}

/** Was die Aufbereitung aus der Oberfläche braucht (wie beim CSV-Export). */
export interface PdfEnv {
  t: typeof translate;
  /** Für die Sortierung wie in der Liste. */
  locale: string;
  formatMoney: typeof formatMoney;
  formatDay: typeof formatDay;
  formatRate: typeof formatRate;
  categoryName: (category: CategoryRecord | undefined) => string;
}

/** `all`: die ganze Übersicht. `seating`: Gästeliste und Tischplan für Saal und Familie, ohne ein Wort über Geld. */
export type PdfScope = 'all' | 'seating';

/** Die beiden Schnitte als TTF-Bytes. */
export interface PdfFonts {
  regular: Uint8Array;
  semibold: Uint8Array;
}

/** Steht für jedes Zeichen, das die Schrift nicht hat. */
export const MISSING_GLYPH = '?';

type Rgb = [number, number, number];

// Farben aus app.css: tiefrot für Überschriften und Linien, kein Gold als Schrift.
const ACCENT: Rgb = [156, 28, 31];
const TEXT: Rgb = [42, 17, 16];
const MUTED: Rgb = [107, 84, 80];
const LINE: Rgb = [230, 221, 214];
const STRIPE: Rgb = [250, 247, 244];

const FONT = 'BeVietnamPro';
const MARGIN = 40;
const FOOTER = 22;
const SIZE = 9;
const LINE_HEIGHT = 13;

const live = <T extends { deleted: boolean }>(records: readonly T[]): T[] => records.filter((record) => !record.deleted);

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

// Unsichtbare Steuerzeichen (Varianten-Wähler, Verbinder) tragen nichts zum Bild bei; ein Emoji aus
// mehreren Zeichen wird dadurch zu genau einem Ersatzzeichen.
const IGNORABLE = /[­​-‏⁠-⁤︀-️﻿]|\uDB40[\uDD00-\uDDEF]/g;
const CONTROL = /\p{Cc}/u;
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** Bereitet Text für die Schrift auf: NFC, Steuerzeichen als Leerzeichen, fehlende Zeichen als Ersatz. */
export function cleanText(text: string, hasGlyph: (codePoint: number) => boolean): string {
  let out = '';
  for (const { segment } of graphemes.segment(text.normalize('NFC'))) {
    const visible = segment.replace(IGNORABLE, '');
    if (visible === '') continue;
    const chars = [...visible];
    if (chars.every((char) => hasGlyph(char.codePointAt(0)!))) out += visible;
    else if (chars.every((char) => /\s/u.test(char) || CONTROL.test(char))) out += ' ';
    else out += MISSING_GLYPH;
  }
  return out;
}

interface FontMetadata {
  characterToGlyph: (codePoint: number) => number;
}

export async function buildPdf(
  data: PdfData,
  env: PdfEnv,
  fonts: PdfFonts,
  scope: PdfScope = 'all',
): Promise<Uint8Array<ArrayBuffer>> {
  const { t } = env;
  const title = t(scope === 'all' ? 'exports.pdf.title' : 'exports.pdf.seatingTitle');
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait', compress: true });
  doc.addFileToVFS('BeVietnamPro-Regular.ttf', toBase64(fonts.regular));
  doc.addFileToVFS('BeVietnamPro-SemiBold.ttf', toBase64(fonts.semibold));
  doc.addFont('BeVietnamPro-Regular.ttf', FONT, 'normal');
  doc.addFont('BeVietnamPro-SemiBold.ttf', FONT, 'bold');
  doc.setFont(FONT, 'normal');
  // Beide Schnitte haben denselben Zeichenvorrat; geprüft wird am normalen.
  const metadata = doc.getFont().metadata as FontMetadata;
  const clean = (text: string): string =>
    cleanText(text, (codePoint) => codePoint === 0x20 || metadata.characterToGlyph(codePoint) !== 0);

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - 2 * MARGIN;
  const bottom = pageHeight - MARGIN - FOOTER;
  let y = MARGIN;

  const style = (weight: 'normal' | 'bold', size: number, color: Rgb): void => {
    doc.setFont(FONT, weight).setFontSize(size).setTextColor(...color);
  };
  const ensure = (space: number): void => {
    if (y + space > bottom) {
      doc.addPage();
      y = MARGIN;
    }
  };
  const rule = (width: number): void => {
    doc.setDrawColor(...ACCENT).setLineWidth(width).line(MARGIN, y, pageWidth - MARGIN, y);
  };
  const heading = (text: string): void => {
    // Eine Überschrift steht nie allein am Seitenende.
    ensure(80);
    y += 26;
    style('bold', 14, ACCENT);
    doc.text(clean(text), MARGIN, y);
    y += 6;
    rule(0.8);
    y += 4;
  };
  const paragraph = (text: string, weight: 'normal' | 'bold' = 'normal', color: Rgb = TEXT): void => {
    style(weight, SIZE, color);
    const lines = doc.splitTextToSize(clean(text), contentWidth) as string[];
    for (const line of lines) {
      ensure(LINE_HEIGHT);
      y += LINE_HEIGHT;
      doc.text(line, MARGIN, y);
    }
  };
  const table = (options: UserOptions): void => {
    autoTable(doc, {
      startY: y + 6,
      margin: { top: MARGIN, bottom: MARGIN + FOOTER, left: MARGIN, right: MARGIN },
      theme: 'plain',
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      styles: {
        font: FONT,
        fontStyle: 'normal',
        fontSize: SIZE,
        textColor: TEXT,
        cellPadding: { top: 3, bottom: 3, left: 4, right: 4 },
        overflow: 'linebreak',
        lineColor: LINE,
        lineWidth: { bottom: 0.4 },
      },
      headStyles: { fontStyle: 'bold', textColor: ACCENT, lineColor: ACCENT, lineWidth: { bottom: 0.8 } },
      alternateRowStyles: { fillColor: STRIPE },
      ...options,
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  };
  const cell = (text: string): string => clean(text);
  const right = (text: string): CellInput => ({ content: clean(text), styles: { halign: 'right' } });
  const money = env.formatMoney;

  // ───────────── Kopf ─────────────
  style('bold', 20, ACCENT);
  y += 20;
  doc.text(clean(title), MARGIN, y);
  y += 4;
  if (data.weddingDate) paragraph(t('exports.pdf.wedding', { date: env.formatDay(data.weddingDate, 'long') }), 'bold');
  paragraph(t('exports.pdf.created', { date: env.formatDay(data.today, 'long') }), 'normal', MUTED);
  y += 8;
  rule(1.5);

  // ───────────── Budget ─────────────
  if (scope === 'all') {
    heading(t('exports.pdf.budget'));
    const rate = data.rate?.rate;
    const summary = summarizeBudget(live(data.items), live(data.payments), live(data.categories), rate, env.locale);
    if (summary.groups.length === 0) {
      paragraph(t('exports.pdf.noItems'), 'normal', MUTED);
    } else {
      // Mit Kurs: alles in EUR und in VND. Ohne Kurs: die Summen je Währung, wie eingegeben – auch wenn
      // fixierte Kurse einzelner Zahlungen eine Gesamtsumme hergäben; sonst widerspräche sie dem Hinweis.
      const converted = rate !== undefined && summary.plan.total !== null && summary.actual.total !== null;
      const totalsRow = (label: string, totals: Totals): RowInput => {
        const amounts = converted && totals.total ? totals.total : totals.native;
        return [cell(label), right(money(amounts.EUR, 'EUR')), right(money(amounts.VND, 'VND'))];
      };
      table({
        head: [['', right('EUR'), right('VND')]],
        body: [totalsRow(t('exports.pdf.plan'), summary.plan), totalsRow(t('exports.pdf.actual'), summary.actual)],
        bodyStyles: { fontStyle: 'bold' },
        alternateRowStyles: {},
        columnStyles: { 1: { cellWidth: 130 }, 2: { cellWidth: 150 } },
      });
      paragraph(rateNote(data.rate, converted, env), 'normal', MUTED);

      const paid = (line: BudgetLine): string => {
        const currency = line.item.currency;
        const { total, native } = line.actual;
        if (total) return money(total[currency], currency);
        const other = currency === 'EUR' ? 'VND' : 'EUR';
        if (native[other] === 0) return money(native[currency], currency);
        return `${money(native.EUR, 'EUR')} + ${money(native.VND, 'VND')}`;
      };
      const body: RowInput[] = [];
      for (const group of summary.groups) {
        body.push([
          {
            content: clean(env.categoryName(group.category)),
            colSpan: 3,
            styles: { fontStyle: 'bold', textColor: ACCENT, fillColor: false },
          },
        ]);
        for (const line of group.lines) {
          // Ein Posten ohne eigenen Titel heißt wie seine Kategorie.
          const title = line.item.title.trim() !== '' ? line.item.title : env.categoryName(titleCategory(line.item, live(data.categories)));
          body.push([cell(title), right(money(line.item.plan, line.item.currency)), right(paid(line))]);
        }
      }
      table({
        head: [[cell(t('exports.pdf.columns.item')), right(t('exports.pdf.columns.planned')), right(t('exports.pdf.columns.paid'))]],
        body,
        alternateRowStyles: {},
        columnStyles: { 1: { cellWidth: 110 }, 2: { cellWidth: 150 } },
      });
    }
  }

  // ───────────── Gäste ─────────────
  const guests = live(data.guests);
  const plan = seatingPlan(guests, live(data.seats), live(data.tables), env.locale);
  // Die Tischspalte folgt dem Tischplan, damit beide Abschnitte übereinstimmen (Absagen sitzen nirgends).
  const tableOf = new Map(
    plan.tables.flatMap((seating) => seating.guests.map((guest) => [guest.id, seating.table.name] as const)),
  );
  heading(t('exports.pdf.guests'));
  if (guests.length === 0) {
    paragraph(t('exports.pdf.noGuests'), 'normal', MUTED);
  } else {
    paragraph(t('exports.pdf.counters', { ...countGuests(guests) }));
    table({
      head: [
        [
          cell(t('exports.pdf.columns.name')),
          cell(t('exports.pdf.columns.side')),
          cell(t('exports.pdf.columns.status')),
          right(t('exports.pdf.columns.persons')),
          cell(t('exports.pdf.columns.fromGermany')),
          cell(t('exports.pdf.columns.table')),
        ],
      ],
      body: sortGuests(guests, env.locale).map((guest) => [
        cell(guest.name),
        cell(t(`common.sides.${guest.side}` as const)),
        cell(t(`guests.status.${guest.status}` as const)),
        right(String(partySize(guest))),
        cell(t(guest.fromGermany ? 'exports.pdf.yes' : 'exports.pdf.no')),
        cell(tableOf.get(guest.id) ?? ''),
      ]),
      columnStyles: { 1: { cellWidth: 62 }, 2: { cellWidth: 74 }, 3: { cellWidth: 52 }, 4: { cellWidth: 84 }, 5: { cellWidth: 88 } },
    });
  }

  // ───────────── Tischplan ─────────────
  heading(t('exports.pdf.seating'));
  const guestLabel = (guest: GuestRecord): string =>
    guest.companions > 0 ? t('exports.pdf.withCompanions', { name: guest.name, n: guest.companions }) : guest.name;
  if (plan.tables.length === 0) {
    paragraph(t('exports.pdf.noTables'), 'normal', MUTED);
  } else {
    table({
      head: [[cell(t('exports.pdf.columns.table')), cell(t('exports.pdf.columns.occupancy')), cell(t('exports.pdf.columns.guests'))]],
      body: plan.tables.map((seating) => {
        const params = { occupied: seating.occupied, seats: seating.table.seats };
        return [
          { content: clean(seating.table.name), styles: { fontStyle: 'bold' } },
          {
            content: clean(t(seating.over ? 'exports.pdf.over' : 'exports.pdf.occupancy', params)),
            styles: seating.over ? { textColor: ACCENT, fontStyle: 'bold' } : {},
          },
          cell(seating.guests.length > 0 ? seating.guests.map(guestLabel).join(', ') : t('exports.pdf.nobodySeated')),
        ];
      }),
      columnStyles: { 0: { cellWidth: 120 }, 1: { cellWidth: 100 } },
    });
  }
  if (guests.length > 0) {
    y += 8;
    ensure(2 * LINE_HEIGHT);
    paragraph(t('exports.pdf.unassigned', { n: plan.unassigned.length }), 'bold', ACCENT);
    paragraph(
      plan.unassigned.length > 0 ? plan.unassigned.map(guestLabel).join(', ') : t('exports.pdf.allSeated'),
      'normal',
      plan.unassigned.length > 0 ? TEXT : MUTED,
    );
  }

  // ───────────── Fußzeile ─────────────
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    style('normal', 8, MUTED);
    doc.setDrawColor(...ACCENT).setLineWidth(0.5);
    doc.line(MARGIN, pageHeight - MARGIN - 8, pageWidth - MARGIN, pageHeight - MARGIN - 8);
    doc.text(clean(title), MARGIN, pageHeight - MARGIN + 4);
    doc.text(clean(t('exports.pdf.page', { page, pages })), pageWidth - MARGIN, pageHeight - MARGIN + 4, { align: 'right' });
  }

  doc.setProperties({ title: clean(title), creator: 'Double Joy' });
  return new Uint8Array(doc.output('arraybuffer'));
}

function rateNote(rate: EffectiveRate | undefined, converted: boolean, env: PdfEnv): string {
  if (!rate || !converted) return env.t('exports.pdf.rateMissing');
  const text = env.formatRate(rate.rate);
  if (rate.kind === 'manual' || !rate.sourceDate) return env.t('exports.pdf.rateManual', { rate: text });
  const date = env.formatDay(rate.sourceDate);
  return env.t(rate.kind === 'daily' ? 'exports.pdf.rateDaily' : 'exports.pdf.rateStale', { rate: text, date });
}
