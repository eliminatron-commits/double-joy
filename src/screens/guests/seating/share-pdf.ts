// PDF aus dem Kopf des Tischplans, ohne Budget: Es geht an den Saal und die Familien. Im Kopf ist kein Platz
// für Meldungen, sie erscheinen als kurzer Hinweis.

import { downloadFile, shareFile } from '../../../lib/export/share';
import { t } from '../../../lib/i18n/index.svelte';
import { dismissToast, showToast } from '../../../lib/ui/toast.svelte';

export async function sharePdf(): Promise<void> {
  showToast(t('exports.preparing'));
  try {
    await deliver(await (await import('../../../lib/pdf/pdf')).pdfFile('seating'));
  } catch {
    showToast(t('exports.failed'));
  }
}

async function deliver(file: File): Promise<void> {
  const outcome = await shareFile(file);
  if (outcome === 'needs-tap') {
    // Die Nutzergeste ist beim Erzeugen abgelaufen: Ein Tipp auf die fertige Datei genügt.
    showToast(t('seating.pdfReady'), t('exports.shareNow'), () => void deliver(file));
  } else if (outcome === 'failed') {
    showToast(t('exports.shareFailed'), t('exports.download'), () => {
      downloadFile(file);
      showToast(t('exports.downloaded'));
    });
  } else if (outcome === 'downloaded') {
    showToast(t('exports.downloaded'));
  } else {
    dismissToast();
  }
}
