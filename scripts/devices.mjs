// iPhone-Bildschirmklassen, die ein eigenes Startbild brauchen (Punkte im Hochformat, Pixelfaktor).
// Ein Eintrag je unterscheidbarer Kombination aus device-width, device-height und Pixelfaktor.
// Apple führt diese Liste nicht mehr öffentlich: Eine neue Klasse wird HIER ergänzt; der Test
// „genau ein Link je Klasse“ und die Erzeugung der Bilder lesen dieselbe Liste.
export const IPHONE_CLASSES = [
  { w: 375, h: 667, dpr: 2 }, // SE (2./3. Generation)
  { w: 375, h: 812, dpr: 3 }, // 11 Pro, 12 mini, 13 mini
  { w: 414, h: 896, dpr: 2 }, // 11
  { w: 414, h: 896, dpr: 3 }, // 11 Pro Max
  { w: 390, h: 844, dpr: 3 }, // 12, 13, 14, 16e, 17e
  { w: 428, h: 926, dpr: 3 }, // 12 Pro Max, 13 Pro Max, 14 Plus
  { w: 393, h: 852, dpr: 3 }, // 14 Pro, 15, 15 Pro, 16
  { w: 430, h: 932, dpr: 3 }, // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  { w: 402, h: 874, dpr: 3 }, // 16 Pro, 17, 17 Pro, 18 Pro
  { w: 420, h: 912, dpr: 3 }, // Air
  { w: 440, h: 956, dpr: 3 }, // 16 Pro Max, 17 Pro Max, 18 Pro Max
];

export const ORIENTATIONS = ['portrait', 'landscape'];

/** Dateiname des Startbilds einer Klasse. */
export function splashName({ w, h, dpr }, orientation) {
  return `splash-${w}x${h}-${dpr}x-${orientation}.png`;
}

/** Pixelmaße des Startbilds. */
export function splashSize({ w, h, dpr }, orientation) {
  return orientation === 'portrait' ? { width: w * dpr, height: h * dpr } : { width: h * dpr, height: w * dpr };
}

/** Media Query, die genau diese Klasse und Ausrichtung trifft (Maße immer im Hochformat). */
export function splashMedia({ w, h, dpr }, orientation) {
  return `screen and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: ${orientation})`;
}

/** Die Link-Tags für index.html. */
export function startupLinks(base) {
  const links = [];
  for (const device of IPHONE_CLASSES) {
    for (const orientation of ORIENTATIONS) {
      links.push({
        tag: 'link',
        attrs: {
          rel: 'apple-touch-startup-image',
          media: splashMedia(device, orientation),
          href: `${base}splash/${splashName(device, orientation)}`,
        },
        injectTo: 'head',
      });
    }
  }
  return links;
}
