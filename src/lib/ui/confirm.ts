// Rückfrage vor dem Löschen. Der Systemdialog funktioniert in der installierten App und braucht
// keine eigene Oberfläche.

import { t } from '../i18n/index.svelte';

export function confirmDelete(): boolean {
  return window.confirm(t('common.confirmDelete'));
}
