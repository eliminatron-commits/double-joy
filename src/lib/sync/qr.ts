// QR-Code für den Paar-Code: anzeigen auf dem ersten Gerät, mit der Kamera lesen auf dem zweiten.
// Dieses Modul wird nachgeladen; der QR-Code enthält nur die 24 Zeichen des Codes.

import encodeQR from 'qr';
import decodeQR from 'qr/decode.js';

/** Der Code als SVG (schwarz auf weiß, mit Ruhezone). */
export function qrSvg(code: string): string {
  return encodeQR(code, 'svg', { ecc: 'medium', border: 2 });
}

/** Liest einen QR-Code aus Bildpunkten (RGBA); `undefined`, wenn keiner zu erkennen ist. */
export function readQr(image: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }): string | undefined {
  try {
    return decodeQR(image);
  } catch {
    return undefined;
  }
}

const SCAN_SIZE = 480;
const SCAN_INTERVAL_MS = 180;

/**
 * Startet die Rückkamera im Video-Element und meldet jeden gelesenen Text. Liefert eine Funktion,
 * die Kamera und Suche beendet. Wirft, wenn die Kamera nicht verfügbar oder nicht erlaubt ist.
 */
export async function startScanner(video: HTMLVideoElement, onText: (text: string) => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  video.srcObject = stream;
  // iOS spielt Kamerabilder nur stumm und eingebettet ab.
  video.muted = true;
  video.playsInline = true;
  try {
    await video.play();
  } catch (error) {
    // Wird der Scanner geschlossen, bevor das Bild läuft, bricht das Abspielen ab: Ohne dieses
    // Aufräumen bliebe die Kamera an (grüner Punkt), bis die App beendet wird.
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
    throw error;
  }

  const canvas = document.createElement('canvas');
  canvas.width = SCAN_SIZE;
  canvas.height = SCAN_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const timer = setInterval(() => {
    const side = Math.min(video.videoWidth, video.videoHeight);
    if (!context || side === 0) return;
    // Mittlerer quadratischer Ausschnitt: dorthin zeigt auch der Rahmen im Bild.
    context.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, SCAN_SIZE, SCAN_SIZE);
    const text = readQr(context.getImageData(0, 0, SCAN_SIZE, SCAN_SIZE));
    if (text !== undefined) onText(text);
  }, SCAN_INTERVAL_MS);

  return () => {
    clearInterval(timer);
    for (const track of stream.getTracks()) track.stop();
    video.srcObject = null;
  };
}
