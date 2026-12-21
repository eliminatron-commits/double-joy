// Erzeugt Icons und iOS-Startbilder aus den SVG-Quellen unter assets-src/.
// Aufruf von Hand, wenn sich das Motiv oder die Geräteliste ändert: `npm run gen:assets`.
// Die Ausgabe unter public/ wird committet; im Workflow wird nichts neu erzeugt.
import { mkdir, readFile, rm } from 'node:fs/promises';
import sharp from 'sharp';
import { IPHONE_CLASSES, ORIENTATIONS, splashName, splashSize } from './devices.mjs';

const root = new URL('../', import.meta.url);
const read = (name) => readFile(new URL(`assets-src/${name}`, root));
const out = (path) => new URL(`public/${path}`, root).pathname;

/** Grund der Icons (vom Motiv ganz verdeckt, nur für den Alphakanal). */
const RED = '#9c1c1f';
/** Hintergrund der Startbilder: der Lack des Kopfbands, damit der Übergang zur App nicht springt. */
const LACK = '#7a1216';
/** Breite des Zeichens auf dem Startbild in Punkten. */
const MARK_POINTS = 150;
/** 8-Bit-Palette: flache Farben ergeben sehr kleine Dateien. */
const PNG = { compressionLevel: 9, palette: true, quality: 95, effort: 10 };

// SVG wird in Zielgröße gerastert, nie aus einem Bitmap hochskaliert.
const render = (svg, svgWidth, width) => sharp(svg, { density: (72 * width) / svgWidth }).resize({ width });

await rm(out('splash'), { recursive: true, force: true });
await mkdir(out('icons'), { recursive: true });
await mkdir(out('splash'), { recursive: true });

const icon = await read('icon.svg');
const maskable = await read('icon-maskable.svg');
const mark = await read('mark.svg');

for (const [name, source, size] of [
  ['apple-touch-icon-180.png', icon, 180],
  ['icon-192.png', icon, 192],
  ['icon-512.png', icon, 512],
  ['icon-maskable-512.png', maskable, 512],
]) {
  // Ohne Alphakanal: iOS füllt durchsichtige Stellen eines Icons schwarz.
  await render(source, 512, size).flatten({ background: RED }).removeAlpha().png({ compressionLevel: 9 }).toFile(out(`icons/${name}`));
}

let count = 0;
for (const device of IPHONE_CLASSES) {
  const markPng = await render(mark, 390, MARK_POINTS * device.dpr).png().toBuffer();
  for (const orientation of ORIENTATIONS) {
    const { width, height } = splashSize(device, orientation);
    await sharp({ create: { width, height, channels: 3, background: LACK } })
      .composite([{ input: markPng, gravity: 'centre' }])
      .png(PNG)
      .toFile(out(`splash/${splashName(device, orientation)}`));
    count += 1;
  }
}
console.log(`4 Icons und ${count} Startbilder erzeugt.`);
