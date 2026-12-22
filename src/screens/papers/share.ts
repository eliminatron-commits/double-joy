// Nachricht an die Familie in Vietnam: was genau zu besorgen ist, immer auf Vietnamesisch.

import { inLocale, t, type TextKey } from '../../lib/i18n/index.svelte';
import type { Paper } from '../../lib/model/papers';
import { stepLabel } from './labels';

export function familyText({ key, steps }: Paper): string {
  return inLocale('vi', () => {
    const lines = steps
      // Die Übersetzung fürs Standesamt entsteht erst in Deutschland; die für die Legalisation steht bei deren Schritt.
      .filter((step) => step !== 'translated')
      .map((step, index) => {
        const how = step === 'obtained' ? '' : `: ${t(`papers.how.${step}` as TextKey)}`;
        return `${index + 1}. ${stepLabel(step)}${how}`;
      });
    const text = (part: string): string => t(`papers.items.${key}.${part}` as TextKey);
    return [text('title'), text('about'), text('tip'), `${t('papers.share.steps')}\n${lines.join('\n')}`].join('\n\n');
  });
}
