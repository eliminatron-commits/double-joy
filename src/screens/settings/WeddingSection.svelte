<script lang="ts">
  import { setWeddingDate, weddingDate } from '../../lib/data.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import type { Day } from '../../lib/model/types';
  import DateField from '../../lib/ui/DateField.svelte';

  // Das Feld schreibt bei jeder Wahl oder beim Leeren sofort; der Speicher ist die einzige Quelle.
  const date = $derived(weddingDate());
</script>

<section class="group">
  <h2>{t('settings.wedding.heading')}</h2>
  <DateField
    label={t('settings.wedding.date')}
    hint={t('settings.wedding.hint')}
    bind:value={() => date, (next: Day | undefined) => void setWeddingDate(next)}
  />
</section>

<style>
  .group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  /* Abschnittsüberschrift: kräftiger als die Feldbeschriftungen darunter, auf derselben linken Kante. */
  h2 {
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--c-text);
    margin-top: 6px;
  }
</style>
