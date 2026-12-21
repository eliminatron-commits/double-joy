// Zeichnet eine Einladungskarte auf eine Leinwand. Gerechnet wird immer in 1080 × 1512 Punkten (5:7);
// die Vorschau skaliert dieselbe Zeichnung herunter, damit sie genau dem verschickten Bild entspricht.

import type { CardLine, CardText, Motif } from './card';
import { drawBay, type BayImages } from './motif-bay';
import { drawDrum } from './motif-drum';
import { drawLotus } from './motif-lotus';

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1512;

interface Palette {
  /** Namen des Paars. */
  names: string;
  /** Lesetext. */
  ink: string;
  /** Zweite Sprache und Nebenangaben. */
  soft: string;
  /** Angesprochener Gast. */
  guest: string;
  /** Feine Linien. */
  line: string;
}

interface Layout {
  palette: Palette;
  /** Oberer Textblock: Einladung und Namen. */
  top: { from: number; to: number };
  /** Unterer Textblock: Datum, Uhrzeit, Ort. */
  bottom: { from: number; to: number };
  width: number;
}

const LAYOUTS: Record<Motif, Layout> = {
  bay: {
    palette: { names: '#ffe2a0', ink: '#fff6e8', soft: '#f3cfb4', guest: '#ffffff', line: '#e9c06c' },
    top: { from: 96, to: 640 },
    bottom: { from: 1080, to: 1430 },
    width: 900,
  },
  lotus: {
    palette: { names: '#9c1c1f', ink: '#3a1614', soft: '#7a5a52', guest: '#7a1216', line: '#c8a04a' },
    top: { from: 112, to: 586 },
    bottom: { from: 606, to: 966 },
    width: 840,
  },
  drum: {
    palette: { names: '#f5d692', ink: '#fbeedd', soft: '#d3b58e', guest: '#ffffff', line: '#c8a04a' },
    top: { from: 92, to: 586 },
    bottom: { from: 604, to: 968 },
    width: 900,
  },
};

interface Row {
  text: string;
  font: (size: number) => string;
  size: number;
  color: string;
  /** Abstand zur vorigen Zeile, in Anteilen der eigenen Größe. */
  gap: number;
  lineHeight: number;
}

/** Schriftfamilie aus den Tokens in app.css. */
const family = (token: '--font' | '--font-display') => getComputedStyle(document.documentElement).getPropertyValue(token) || 'serif';
const display = (size: number) => `400 ${size}px ${family('--font-display')}`;
const regular = (size: number) => `400 ${size}px ${family('--font')}`;
const strong = (size: number) => `600 ${size}px ${family('--font')}`;

/** Bricht einen Text in Zeilen, die in `width` passen; mehrzeilig ausgewogen statt mit einem Restwort. */
export function wrap(text: string, width: number, measure: (text: string) => number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const fill = (limit: number): string[] => {
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && measure(next) > limit) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) lines.push(line);
    return lines;
  };
  const lines = fill(width);
  if (lines.length < 2) return lines;
  // Die schmalste Breite, die mit derselben Zeilenzahl auskommt.
  let low = width / 2;
  let high = width;
  for (let i = 0; i < 8; i += 1) {
    const middle = (low + high) / 2;
    if (fill(middle).length === lines.length) high = middle;
    else low = middle;
  }
  return fill(high);
}

interface Placed {
  row: Row;
  size: number;
  lines: string[];
}

function place(ctx: CanvasRenderingContext2D, rows: Row[], width: number, scale: number): { placed: Placed[]; height: number } {
  let height = 0;
  const placed = rows.map((row, index): Placed => {
    let size = row.size * scale;
    ctx.font = row.font(size);
    // Ein einzelnes überlanges Wort (ein Name) wird kleiner, nie abgeschnitten.
    const widest = Math.max(...row.text.split(/\s+/).map((word) => ctx.measureText(word).width));
    if (widest > width) size *= width / widest;
    ctx.font = row.font(size);
    const lines = wrap(row.text, width, (text) => ctx.measureText(text).width);
    height += (index === 0 ? 0 : row.gap * size) + lines.length * row.lineHeight * size;
    return { row, size, lines };
  });
  return { placed, height };
}

/** Setzt die Zeilen mittig in den Bereich; reicht die Höhe nicht, wird alles gemeinsam kleiner. */
function setBlock(
  ctx: CanvasRenderingContext2D,
  rows: Row[],
  area: { from: number; to: number },
  width: number,
  align: 'middle' | 'end' = 'middle',
): void {
  if (rows.length === 0) return;
  const room = area.to - area.from;
  let scale = 1;
  let block = place(ctx, rows, width, scale);
  while (block.height > room && scale > 0.5) {
    scale -= 0.04;
    block = place(ctx, rows, width, scale);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  let y = align === 'end' ? area.to - block.height : area.from + Math.max(0, room - block.height) / 2;
  block.placed.forEach(({ row, size, lines }, index) => {
    if (index > 0) y += row.gap * size;
    ctx.font = row.font(size);
    ctx.fillStyle = row.color;
    for (const line of lines) {
      ctx.fillText(line, CARD_WIDTH / 2, y + row.lineHeight * size * 0.5 + size * 0.34);
      y += row.lineHeight * size;
    }
  });
}

function textRows(text: CardText, palette: Palette): { top: Row[]; bottom: Row[] } {
  const row = (value: string, font: Row['font'], size: number, color: string, gap: number, lineHeight = 1.34): Row => ({
    text: value,
    font,
    size,
    color,
    gap,
    lineHeight,
  });
  const pair = (line: CardLine | undefined, size: number, color: string, gap: number, font = regular): Row[] =>
    line
      ? [row(line.main, font, size, color, gap), ...(line.second ? [row(line.second, regular, size * 0.8, palette.soft, 0.1)] : [])]
      : [];

  const top: Row[] = [...pair(text.intro, 38, palette.ink, 0)];
  if (text.guest) top.push(row(text.guest, display, 64, palette.guest, 0.26, 1.12));
  top.push(...pair(text.lead, 38, palette.ink, text.guest ? 0.5 : 0.3));
  text.names.forEach((name, index) => {
    if (index > 0) top.push(row('&', display, 54, palette.line, 0.02, 0.92));
    top.push(row(name, display, 128, palette.names, index === 0 ? 0.24 : 0.02, 1.06));
  });

  const bottom: Row[] = [
    ...pair(text.date, 44, palette.ink, 0, strong),
    ...(text.lunar ? [row(text.lunar, regular, 32, palette.soft, 0.16)] : []),
    ...pair(text.when, 38, palette.ink, 0.5),
    ...(text.place ? [row(text.place, strong, 38, palette.ink, text.when ? 0.16 : 0.5)] : []),
    ...pair(text.reply, 32, palette.ink, 0.6),
    ...(text.closing ? [row(text.closing, regular, 32, palette.soft, 0.6)] : []),
  ];
  return { top, bottom };
}

/** Lädt die Schriften in den benötigten Schnitten, bevor gezeichnet wird; sonst stünde Ersatzschrift auf dem Bild. */
export async function loadCardFonts(sample: string): Promise<void> {
  if (!('fonts' in document)) return;
  await Promise.all([display(64), regular(32), strong(32)].map((font) => document.fonts.load(font, sample)));
}

/** Das Motiv ohne Schrift. Es ist das Teure an der Karte und bleibt gleich, solange nur Text wechselt. */
export function drawMotif(motif: Motif, images?: BayImages): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  if (motif === 'bay') drawBay(ctx, images!);
  else if (motif === 'lotus') drawLotus(ctx);
  else drawDrum(ctx);
  return canvas;
}

/** Zeichnet die ganze Karte in 1080 × 1512 Punkten. */
export function drawCard(ctx: CanvasRenderingContext2D, motif: Motif, background: HTMLCanvasElement, text: CardText): void {
  const layout = LAYOUTS[motif];
  ctx.drawImage(background, 0, 0);
  const rows = textRows(text, layout.palette);
  setBlock(ctx, rows.top, layout.top, layout.width);
  setBlock(ctx, rows.bottom, layout.bottom, layout.width);
}
