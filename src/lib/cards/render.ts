// Hält die gezeichneten Motive bereit und setzt nur die Schrift neu.

import type { CardText, Motif } from './card';
import { CARD_HEIGHT, CARD_WIDTH, drawCard, drawMotif, loadCardFonts } from './draw';
import { loadBay } from './motif-bay';

const backgrounds = new Map<Motif, Promise<HTMLCanvasElement>>();

function background(motif: Motif): Promise<HTMLCanvasElement> {
  let ready = backgrounds.get(motif);
  if (!ready) {
    ready = motif === 'bay' ? loadBay().then((images) => drawMotif(motif, images)) : Promise.resolve(drawMotif(motif));
    backgrounds.set(motif, ready);
  }
  return ready;
}

/** Zeichnet die Karte auf die Leinwand; `current` sagt, ob das Ergebnis noch gebraucht wird. */
export async function renderCard(canvas: HTMLCanvasElement, motif: Motif, text: CardText, current: () => boolean = () => true): Promise<void> {
  await loadCardFonts(JSON.stringify(text));
  if (!current()) return;
  const art = await background(motif);
  if (!current()) return;
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  drawCard(canvas.getContext('2d')!, motif, art, text);
}

/** Die fertige Karte als Bilddatei. JPEG, weil Messenger PNG ohnehin umwandeln und es ein Zehntel wiegt. */
export async function cardFile(motif: Motif, text: CardText, name: string): Promise<File> {
  const canvas = document.createElement('canvas');
  await renderCard(canvas, motif, text);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((result) => (result ? resolve(result) : reject(new Error('Karte nicht erzeugt'))), 'image/jpeg', 0.92),
  );
  return new File([blob], name, { type: 'image/jpeg' });
}
