// Dateien weitergeben: zuerst über das Teilen-Menü, Download als Rückfall.
//
// In der installierten iOS-App kann ein Download in einem Bildschirm ohne Rückweg enden. Wo das
// Teilen mit Dateien möglich ist, wird deshalb nie automatisch heruntergeladen.

export type ShareOutcome =
  /** Über das Teilen-Menü weitergegeben. */
  | 'shared'
  /** Teilen-Menü geschlossen: kein Fehler. */
  | 'cancelled'
  /** Teilen gibt es hier nicht: Die Datei wurde heruntergeladen. */
  | 'downloaded'
  /** Die Nutzergeste ist abgelaufen (iOS: 5 s): ein weiterer Tipp auf die fertige Datei genügt. */
  | 'needs-tap'
  /** Anderer Fehler: Die Oberfläche bietet den Download an. */
  | 'failed';

type ShareNavigator = Navigator & { canShare?: (data: ShareData) => boolean };

export function canShareFiles(file: File): boolean {
  const nav = navigator as ShareNavigator;
  return typeof nav.share === 'function' && typeof nav.canShare === 'function' && nav.canShare({ files: [file] });
}

export async function shareFile(file: File): Promise<ShareOutcome> {
  if (!canShareFiles(file)) {
    downloadFile(file);
    return 'downloaded';
  }
  try {
    await navigator.share({ files: [file] });
    return 'shared';
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    if (name === 'AbortError') return 'cancelled';
    if (name === 'NotAllowedError') return 'needs-tap';
    return 'failed';
  }
}

/** Download über einen Link; das App-Fenster wird nie selbst auf die Datei geleitet. */
export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
