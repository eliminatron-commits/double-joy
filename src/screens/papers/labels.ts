// Beschriftungen zum Stand einer Unterlage und des ganzen Papierkrams.

import { formatNumber } from '../../lib/i18n/format';
import { t, tn, type TextKey } from '../../lib/i18n/index.svelte';
import type { Paper, PapersStanding } from '../../lib/model/papers';

export function stepLabel(step: string): string {
  return t(`papers.steps.${step}` as TextKey);
}

/** Die Unterzeile: erst was verlangt ist, nach dem ersten Schritt, was als Nächstes kommt. */
export function paperState({ key, next, group, done }: Paper): string {
  if (next === undefined) return t(group === 'office' ? 'papers.finished' : 'papers.complete');
  if (done.length > 0) return t('papers.next', { step: stepLabel(next) });
  return key ? t(`papers.items.${key}.brief` as TextKey) : t('papers.open');
}

export function stageTitle({ stage, ready, total }: PapersStanding): string {
  const left = total - ready;
  return stage === 'collect' ? tn('papers.stage.collect.title', left, { n: formatNumber(left) }) : t(`papers.stage.${stage}.title`);
}

/** „3 von 9 Unterlagen bereit“ */
export function paperCount({ ready, total }: PapersStanding): string {
  return t('tasks.standing.papers', { n: formatNumber(ready), of: formatNumber(total) });
}

export function stageText({ stage }: PapersStanding): string {
  return t(`papers.stage.${stage}.text`);
}
