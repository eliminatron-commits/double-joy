// Kurze Rückmeldung am unteren Rand, auf Wunsch mit „Rückgängig“. Löschen geschieht damit sofort und
// ohne Rückfrage – wer sich vertippt hat, holt den Eintrag mit einem Tippen zurück.

import { store } from '../db/store.svelte';
import { t } from '../i18n/index.svelte';
import type { DataOf, RecordOf, RecordType } from '../model/types';

interface Toast {
  id: number;
  text: string;
  actionLabel?: string;
  action?: () => void;
}

export const toast = $state<{ current: Toast | undefined }>({ current: undefined });

let timer: ReturnType<typeof setTimeout> | undefined;
let nextId = 1;

export function showToast(text: string, actionLabel?: string, action?: () => void): void {
  clearTimeout(timer);
  toast.current = { id: nextId++, text, actionLabel, action };
  // Mit Aktion länger: Wer etwas zurückholen will, muss den Hinweis erst bemerken.
  // Ohne Aktion so lange, wie das Lesen dauert.
  timer = setTimeout(dismissToast, action ? 7000 : Math.max(2600, text.length * 70));
}

export function dismissToast(): void {
  clearTimeout(timer);
  toast.current = undefined;
}

/** Löscht einen Datensatz und bietet an, ihn mit denselben Inhalten zurückzuholen. */
export async function removeWithUndo<T extends RecordType>(record: RecordOf<T>): Promise<void> {
  const { id, type, updatedAt: _updatedAt, deleted: _deleted, ...data } = record;
  await store.remove(id);
  showToast(t('common.deleted'), t('common.undo'), () => {
    // Neuer Zeitstempel: Der zurückgeholte Eintrag gewinnt auch auf dem anderen Gerät gegen die Löschmarke.
    void store.create(type as T, data as unknown as DataOf<T>, id);
    dismissToast();
  });
}
