// Was die App über den Stand einer Aufgabe weiß, in Worten: „Gebucht: …“, „3 Angebote, noch nicht gebucht“.

import { formatDay, formatNumber } from '../../lib/i18n/format';
import { t, tn } from '../../lib/i18n/index.svelte';
import type { TaskStanding } from '../../lib/model/task-standing';

export function standingText({ kind, n = 0, of = 0, name = '', day }: TaskStanding): string {
  switch (kind) {
    case 'ceremony':
      return t('papers.deadline.ceremony', { date: day ? formatDay(day) : '' });
    case 'married':
      return t('papers.stage.married.title');
    case 'papers':
      return of === 0 ? t('papers.stage.handIn.title') : t('tasks.standing.papers', { n: formatNumber(n), of: formatNumber(of) });
    case 'offers':
    case 'unseated':
    case 'unpaid':
      return tn(`tasks.standing.${kind}`, n, { n: formatNumber(n) });
    default:
      return t(`tasks.standing.${kind}`, { n: formatNumber(n), of: formatNumber(of), name });
  }
}
