<script lang="ts">
  import { store } from '../db/store.svelte';
  import { t } from '../i18n/index.svelte';
  import Button from '../ui/Button.svelte';
  import { applyTemplate, declineTemplate } from './apply';

  interface Props {
    /** Nur auf der Übersicht: „Ohne Vorlage beginnen“ beendet das Angebot. */
    dismissable?: boolean;
  }

  let { dismissable = false }: Props = $props();

  let busy = $state(false);

  async function run(action: () => Promise<unknown>): Promise<void> {
    busy = true;
    try {
      await action();
    } finally {
      busy = false;
    }
  }
</script>

<!-- Nach Laden oder Ablehnen ist die Vorlage entschieden; ein weiteres Laden würde nichts mehr anlegen. -->
{#if !store.meta.onboarded}
  <section class="offer" aria-label={t('template.offer.title')}>
    <h2>{t('template.offer.title')}</h2>
    <p>{t('template.offer.text')}</p>
    <div class="actions">
      <Button variant="primary" disabled={busy} onclick={() => run(applyTemplate)}>{t('template.offer.load')}</Button>
      {#if dismissable}
        <Button variant="plain" disabled={busy} onclick={() => run(declineTemplate)}>{t('template.offer.skip')}</Button>
      {/if}
    </div>
  </section>
{/if}

<style>
  .offer {
    display: flex;
    flex-direction: column;
    gap: var(--gap-small);
    padding: var(--gap);
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: var(--radius);
  }

  h2 {
    font-size: var(--fs-body);
    font-weight: 600;
  }

  p {
    color: var(--c-text-muted);
    font-size: var(--fs-small);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--gap-small);
  }
</style>
