// Änderungen an einer Unterlage. Mitgelieferte haben bis zur ersten Änderung keinen Datensatz.

import { store } from '../../lib/db/store.svelte';
import { t } from '../../lib/i18n/index.svelte';
import { stepsAfterTap, type Paper } from '../../lib/model/papers';
import type { DataOf } from '../../lib/model/types';
import { dismissToast, showToast } from '../../lib/ui/toast.svelte';
import { paperTitle } from '../../lib/data.svelte';
import { stepLabel } from './labels';

export async function changePaper({ id, key }: Paper, patch: Partial<DataOf<'paper'>>): Promise<void> {
  if (store.get('paper', id)) await store.update('paper', id, patch);
  else await store.create('paper', { tpl: key, title: '', steps: [], note: '', ...patch }, id);
}

/** Hakt den nächsten Schritt ab und bietet „Rückgängig“ an; bei einer fertigen Unterlage geht der letzte wieder auf. */
export function tapPaper(paper: Paper): void {
  const before = [...paper.done];
  void changePaper(paper, { steps: stepsAfterTap(paper) });
  if (paper.next === undefined) {
    dismissToast();
    return;
  }
  showToast(t('papers.ticked', { step: stepLabel(paper.next) }), t('common.undo'), () => {
    void changePaper(paper, { steps: before });
    dismissToast();
  });
}

export function skipPaper(paper: Paper): void {
  void changePaper(paper, { skipped: true });
  showToast(t('papers.skipped', { title: paperTitle(paper) }), t('common.undo'), () => {
    void changePaper(paper, { skipped: undefined });
    dismissToast();
  });
}

/** Was der Haken neben einer Unterlage tut, vollständig für Hilfstechnik. */
export function tapLabel(paper: Paper): string {
  const action = paper.next
    ? t('papers.doStep', { step: stepLabel(paper.next) })
    : t('papers.undoStep', { step: stepLabel(paper.done.at(-1)!) });
  return `${paperTitle(paper)}: ${action}`;
}
