import encodeQR from 'qr';
import { describe, expect, it, vi } from 'vitest';
import { formatCode, generateCode, parseCode } from '../../src/lib/sync/code';
import { qrSvg, readQr } from '../../src/lib/sync/qr';

/** Zeichnet die Module des QR-Codes als Bildpunkte (RGBA), so wie eine Kamera ihn sähe. */
function bitmap(code: string, scale: number): { width: number; height: number; data: Uint8ClampedArray } {
  const modules = encodeQR(code, 'raw', { ecc: 'medium', border: 2 });
  const size = modules.length * scale;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dark = modules[Math.floor(y / scale)]![Math.floor(x / scale)];
      const value = dark ? 0 : 255;
      data.set([value, value, value, 255], (y * size + x) * 4);
    }
  }
  return { width: size, height: size, data };
}

describe('QR-Code', () => {
  it('lässt sich erzeugen und wieder lesen – und enthält nur die 24 Zeichen des Codes', () => {
    for (let i = 0; i < 5; i += 1) {
      const code = generateCode();
      const text = readQr(bitmap(code, 6));
      expect(text).toBe(code);
      expect(parseCode(text!)).toEqual({ code });
    }
  });

  it('liefert ein SVG ohne den Code im Klartext', () => {
    const code = generateCode();
    const svg = qrSvg(code);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).not.toContain(code);
    expect(svg).not.toContain(formatCode(code));
  });

  it('meldet ein Bild ohne QR-Code als nicht lesbar', () => {
    const blank = { width: 120, height: 120, data: new Uint8ClampedArray(120 * 120 * 4).fill(255) };
    expect(readQr(blank)).toBeUndefined();
  });
});

describe('Kamera', () => {
  it('gibt die Kamera wieder frei, wenn das Bild nicht anläuft', async () => {
    const { startScanner } = await import('../../src/lib/sync/qr');
    const stop = vi.fn();
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => Promise.resolve({ getTracks: () => [{ stop }, { stop }] }) } });
    const video = { play: () => Promise.reject(new Error('abgebrochen')), srcObject: undefined as unknown };
    try {
      await expect(startScanner(video as unknown as HTMLVideoElement, () => undefined)).rejects.toThrow('abgebrochen');
    } finally {
      vi.unstubAllGlobals();
    }
    expect(stop).toHaveBeenCalledTimes(2);
    expect(video.srcObject).toBeNull();
  });
});
