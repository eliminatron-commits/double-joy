import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  IPHONE_CLASSES,
  ORIENTATIONS,
  splashMedia,
  splashName,
  splashSize,
  startupLinks,
} from '../../scripts/devices.mjs';

const PUBLIC = join(import.meta.dirname, '../../public');

describe('Startbilder', () => {
  it('gibt es für jede iPhone-Klasse in beiden Ausrichtungen mit exakt passenden Pixelmaßen', async () => {
    expect(IPHONE_CLASSES).toHaveLength(11);
    for (const device of IPHONE_CLASSES) {
      for (const orientation of ORIENTATIONS) {
        const file = join(PUBLIC, 'splash', splashName(device, orientation));
        expect(existsSync(file), file).toBe(true);
        const meta = await sharp(file).metadata();
        expect({ width: meta.width, height: meta.height }, file).toEqual(splashSize(device, orientation));
      }
    }
  });

  it('haben je Klasse und Ausrichtung genau einen Link mit eigener Media Query', () => {
    const links = startupLinks('/double-joy/');
    expect(links).toHaveLength(22);
    expect(new Set(links.map((link) => link.attrs.media)).size).toBe(22);
    expect(new Set(links.map((link) => link.attrs.href)).size).toBe(22);
    for (const link of links) {
      expect(link.attrs.rel).toBe('apple-touch-startup-image');
      expect(link.attrs.href).toMatch(/^\/double-joy\/splash\/splash-\d+x\d+-[23]x-(portrait|landscape)\.png$/);
    }
    // Die Maße stehen immer im Hochformat in der Abfrage, auch für das Querformat.
    expect(splashMedia({ w: 440, h: 956, dpr: 3 }, 'landscape')).toBe(
      'screen and (device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: landscape)',
    );
  });

  it('enthalten keine doppelten Klassen', () => {
    const keys = IPHONE_CLASSES.map(({ w, h, dpr }) => `${w}x${h}@${dpr}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('Icons', () => {
  it.each([
    ['apple-touch-icon-180.png', 180],
    ['icon-192.png', 192],
    ['icon-512.png', 512],
    ['icon-maskable-512.png', 512],
  ])('%s ist quadratisch mit %i Pixeln und ohne Transparenz', async (name, size) => {
    const meta = await sharp(join(PUBLIC, 'icons', name)).metadata();
    expect(meta.width).toBe(size);
    expect(meta.height).toBe(size);
    expect(meta.hasAlpha).toBe(false);
  });

  it('hält beim maskierbaren Icon die Sicherheitszone frei (Rand zeigt nur Hintergrund)', async () => {
    // Außerhalb des mittleren 80-%-Kreises darf kein goldenes Zeichen liegen.
    const { data, info } = await sharp(join(PUBLIC, 'icons', 'icon-maskable-512.png')).raw().toBuffer({ resolveWithObject: true });
    let goldOutside = 0;
    for (let y = 0; y < info.height; y += 2) {
      for (let x = 0; x < info.width; x += 2) {
        const dx = x - info.width / 2;
        const dy = y - info.height / 2;
        if (Math.hypot(dx, dy) <= info.width * 0.4) continue;
        const i = (y * info.width + x) * info.channels;
        // Gold: viel Rot und Grün; der rote Grund hat kaum Grün.
        if (data[i]! > 180 && data[i + 1]! > 140) goldOutside += 1;
      }
    }
    expect(goldOutside).toBe(0);
  });
});

describe('Eingefrorene Angaben der iOS-Hülle', () => {
  const html = readFileSync(join(import.meta.dirname, '../../index.html'), 'utf8');
  const config = readFileSync(join(import.meta.dirname, '../../vite.config.ts'), 'utf8');

  it('stehen unverändert in index.html', () => {
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />');
    expect(html).toContain('<meta name="apple-mobile-web-app-capable" content="yes" />');
    expect(html).toContain('<meta name="theme-color" content="#9c1c1f" />');
    expect(html).toContain('<link rel="apple-touch-icon" href="%BASE_URL%icons/apple-touch-icon-180.png" />');
  });

  it('stehen unverändert im Manifest und im Basispfad', () => {
    expect(config).toContain("const BASE = '/double-joy/';");
    expect(config).toMatch(/id: BASE,/);
    expect(config).toMatch(/scope: BASE,/);
    expect(config).toMatch(/start_url: BASE,/);
    expect(config).toContain("display: 'standalone'");
    expect(config).toContain("orientation: 'portrait'");
    expect(config).toContain("purpose: 'maskable'");
    expect(config).toContain("strategies: 'injectManifest'");
  });
});
