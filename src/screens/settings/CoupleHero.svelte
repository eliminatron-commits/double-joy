<script lang="ts">
  // Das Paar im Kopf der Einstellungen: Namen, Datum, Ort.
  import { coupleNames, wedding } from '../../lib/data.svelte';
  import { formatDay } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import WeddingSheet from './WeddingSheet.svelte';

  let editing = $state(false);

  const names = $derived(coupleNames());
  const date = $derived(wedding()?.date);
  const place = $derived(wedding()?.place);
</script>

<div class="couple">
  <div class="text">
    <p class="names type-display">{names ?? t('settings.wedding.title')}</p>
    {#if names || date || place}
      <p>{date ? formatDay(date, 'full') : t('common.noDate')}</p>
      {#if place}<p>{place}</p>{/if}
    {:else}
      <p>{t('settings.wedding.empty')}</p>
    {/if}
  </div>
  <Button small onclick={() => (editing = true)} aria-label={t('settings.wedding.edit')}>{t('common.edit')}</Button>
</div>

{#if editing}
  <WeddingSheet onclose={() => (editing = false)} />
{/if}

<style>
  .couple {
    display: flex;
    align-items: flex-end;
    gap: var(--gap);
  }

  .text {
    flex: 1;
    min-width: 0;
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
    overflow-wrap: anywhere;
  }

  .names {
    margin-bottom: 6px;
    font-size: var(--fs-heading);
    color: var(--c-gilt);
  }
</style>
