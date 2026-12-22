// Beschriftungen zum Stand einer Unterlage und des ganzen Papierkrams.

import { paperTitle } from '../../lib/data.svelte';
import { formatNumber } from '../../lib/i18n/format';
import { t, tn, type TextKey } from '../../lib/i18n/index.svelte';
import type { Deadline, Paper, PapersStanding } from '../../lib/model/papers';

export function stepLabel(step: string): string {
  return t(`papers.steps.${step}` as TextKey);
}

/** Die Unterzeile: erst was verlangt ist, nach dem ersten Schritt, was als Nächstes kommt. */
export function paperState({ key, next, group, done }: Paper): string {
  if (next === undefined) return t(group === 'office' ? 'papers.finished' : 'papers.complete');
  if (done.length > 0) return t('papers.next', { step: stepLabel(next) });
  return key ? t(`papers.items.${key}.brief` as TextKey) : t('papers.open');
}

/** Nach abgelaufener Frist zählt nur noch das, wie weit das Paar auch ist. */
export function stageTitle({ stage, ready, total }: PapersStanding, deadline?: Deadline): string {
  if (deadline?.problem === 'past') return t('papers.deadline.over');
  const left = total - ready;
  return stage === 'collect' ? tn('papers.stage.collect.title', left, { n: formatNumber(left) }) : t(`papers.stage.${stage}.title`);
}

/** „3 von 9 Unterlagen bereit“; ist abgegeben, sagt die Zahl nichts mehr. */
export function paperCount({ stage, ready, total }: PapersStanding): string | undefined {
  if (total === 0 || (stage !== 'start' && stage !== 'collect' && stage !== 'handIn')) return undefined;
  return t('tasks.standing.papers', { n: formatNumber(ready), of: formatNumber(total) });
}

export function stageText({ stage, upNext, total }: PapersStanding, deadline?: Deadline): string | undefined {
  // Ohne nötige Unterlage gibt es auch nichts abzugeben.
  if (deadline?.problem === 'past' || (stage === 'handIn' && total === 0)) return undefined;
  return t(`papers.stage.${stage}.text`, { title: upNext ? paperTitle(upNext) : '' });
}
