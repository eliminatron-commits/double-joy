<script lang="ts">
  // Das Paar im Kopf der Einstellungen: Namen, Datum, Ort.
  import { coupleNames, wedding } from '../../lib/data.svelte';
  import { formatDay } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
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
  <button type="button" onclick={() => (editing = true)} aria-label={t('settings.wedding.edit')}>{t('common.edit')}</button>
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

  /* Selten gebraucht: Der Knopf bleibt hinter den Namen zurück. */
  button {
    flex: none;
    min-height: var(--tap);
    padding: 8px 18px;
    border: 1px solid var(--c-lack-line);
    border-radius: 999px;
    background: var(--c-lack-knob);
    color: var(--c-on-lack);
    font-size: var(--fs-small);
    font-weight: 600;
    transition: transform 160ms var(--ease);
  }

  button:active {
    transform: scale(0.96);
  }
</style>
