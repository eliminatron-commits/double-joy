<script lang="ts">
  // Die Vorlage lässt sich jederzeit erneut laden: Feste Kennungen verhindern Doppelte.
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { applyTemplate } from '../../lib/template/apply';
  import Button from '../../lib/ui/Button.svelte';

  let message = $state<string>();
  let busy = $state(false);

  async function load(): Promise<void> {
    busy = true;
    try {
      const created = await applyTemplate();
      message = created > 0 ? tn('settings.template.created', created) : t('settings.template.nothing');
    } finally {
      busy = false;
    }
  }
</script>

<section class="group">
  <h2>{t('settings.template.heading')}</h2>
  <Button block disabled={busy} onclick={() => void load()}>{t('settings.template.load')}</Button>
  <p class="note">{t('settings.template.hint')}</p>
  {#if message}<p class="note" role="status">{message}</p>{/if}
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

  .note {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
</style>
