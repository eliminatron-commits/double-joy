// Motiv „Bucht“: das Lackbild der Startseite mit den beiden Dschunken Bug an Bug.

import boatA from '../../assets/lack/dschunke-a.webp';
import boatB from '../../assets/lack/dschunke-b.webp';
import far from '../../assets/lack/far.webp';
import glint from '../../assets/lack/glanz-1.webp';
import lantern from '../../assets/lack/laterne.webp';
import mid from '../../assets/lack/mid.webp';
import moon from '../../assets/lack/mond.webp';
import near from '../../assets/lack/near.webp';
import sky from '../../assets/lack/sky.webp';
import water from '../../assets/lack/water.webp';

const SOURCES = { sky, moon, far, mid, near, water, glint, boatA, boatB, lantern };
export type BayImages = Record<keyof typeof SOURCES, CanvasImageSource & { width: number; height: number }>;

export async function loadBay(): Promise<BayImages> {
  const entries = await Promise.all(
    Object.entries(SOURCES).map(async ([key, source]) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      return [key, image] as const;
    }),
  );
  return Object.fromEntries(entries) as BayImages;
}

/** Das Bild ist 1320 × 1740 gerechnet; auf der Karte liegt die Wasserlinie tiefer, damit oben Platz für Schrift ist. */
const SCALE = 1080 / 1320;
const WATERLINE = 1130;
const SHIFT = 1010 - WATERLINE * SCALE;

export function drawBay(ctx: CanvasRenderingContext2D, images: BayImages): void {
  ctx.fillStyle = '#7a1216';
  ctx.fillRect(0, 0, 1080, 1512);
  const put = (image: BayImages['sky'], x: number, y: number, width = image.width) =>
    ctx.drawImage(image, x * SCALE, SHIFT + y * SCALE, width * SCALE, (width / image.width) * image.height * SCALE);

  put(images.sky, 0, 0);
  // Die obere Kante des Himmels läuft weich in den Lack aus.
  const top = ctx.createLinearGradient(0, SHIFT, 0, SHIFT + 240);
  top.addColorStop(0, 'rgb(122 18 22)');
  top.addColorStop(1, 'rgb(122 18 22 / 0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, 1080, SHIFT + 240);

  put(images.far, 0, 710);
  put(images.mid, 0, 490);
  put(images.near, 0, 690);
  put(images.water, 0, 1130);
  ctx.globalAlpha = 0.85;
  put(images.glint, 0, 1135);
  ctx.globalAlpha = 1;

  for (const [x, y, size] of [
    [150, 1238, 60],
    [330, 1196, 44],
    [980, 1206, 48],
    [1180, 1250, 66],
    [860, 1262, 54],
    [480, 1270, 58],
  ] as const) {
    put(images.lantern, x - size / 2, y - size / 2, size);
  }

  // Bug an Bug: dieselbe Stellung wie auf der Startseite am Hochzeitstag.
  const width = 420;
  const boat = (image: BayImages['sky'], left: number, mirrored: boolean) => {
    const height = (width / image.width) * image.height;
    const line = 1168;
    const deck = (352 / 400) * height;
    ctx.save();
    if (mirrored) {
      ctx.translate(1080, 0);
      ctx.scale(-1, 1);
    }
    ctx.save();
    ctx.globalAlpha = 0.34;
    ctx.translate(0, SHIFT + line * SCALE);
    ctx.scale(1, -0.6);
    ctx.drawImage(image, left * SCALE, -deck * SCALE, width * SCALE, height * SCALE);
    ctx.restore();
    ctx.drawImage(image, left * SCALE, SHIFT + (line - deck) * SCALE, width * SCALE, height * SCALE);
    ctx.restore();
  };
  boat(images.boatA, 262, false);
  boat(images.boatB, 262, true);

  // Dunkles Wasser trägt Datum und Ort.
  const deep = ctx.createLinearGradient(0, 1040, 0, 1512);
  deep.addColorStop(0, 'rgb(40 8 10 / 0)');
  deep.addColorStop(0.32, 'rgb(40 8 10 / 0.72)');
  deep.addColorStop(1, 'rgb(34 6 8 / 0.94)');
  ctx.fillStyle = deep;
  ctx.fillRect(0, 1040, 1080, 472);

  ctx.strokeStyle = '#d9ad58';
  ctx.lineWidth = 3;
  ctx.strokeRect(34, 34, 1012, 1444);
  ctx.lineWidth = 1;
  ctx.strokeRect(46, 46, 988, 1420);
}
