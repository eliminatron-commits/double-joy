<script lang="ts">
  import { weddingDate } from '../../lib/data.svelte';
  import { formatDayHeading } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { addDays } from '../../lib/model/dates';
  import Icon from '../../lib/ui/Icon.svelte';
  import { offsetLabel } from './labels';

  interface Props {
    /** Abstand zur Hochzeit in Tagen. */
    offset: number;
  }

  let { offset = $bindable() }: Props = $props();

  const date = $derived(weddingDate());
</script>

<div class="step">
  <button type="button" onclick={() => (offset -= 1)} aria-label={t('program.form.dayEarlier')}><Icon name="minus" size={20} /></button>
  <p aria-live="polite">
    <span class="offset">{offsetLabel(offset)}</span>
    {#if date}<span class="day">{formatDayHeading(addDays(date, offset))}</span>{/if}
  </p>
  <button type="button" onclick={() => (offset += 1)} aria-label={t('program.form.dayLater')}><Icon name="plus" size={20} /></button>
</div>

<style>
  .step {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 60px;
  }

  p {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    text-align: center;
  }

  .offset {
    font-weight: 600;
  }

  .day {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  button {
    flex: none;
    display: grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    padding: 0;
    border-radius: 50%;
    border: 1px solid var(--c-line);
    background: var(--c-surface);
    color: var(--c-accent);
    transition: transform 160ms var(--ease);
  }

  button:active {
    transform: scale(0.9);
  }
</style>
