<script lang="ts">
  import { t } from '../../lib/i18n/index.svelte';
  import { isTime } from '../../lib/model/dates';
  import type { Time } from '../../lib/model/types';
  import Field from '../../lib/ui/Field.svelte';
  import Icon from '../../lib/ui/Icon.svelte';

  interface Props {
    label: string;
    /** HH:MM oder undefined für „ohne Uhrzeit“. */
    value: Time | undefined;
    hint?: string;
  }

  let { label, value = $bindable(), hint }: Props = $props();
  const id = $props.id();

  function oninput(event: Event): void {
    const raw = (event.currentTarget as HTMLInputElement).value;
    value = isTime(raw) ? raw : undefined;
  }
</script>

<!-- Wie beim Datumsfeld: Das native Feld zeigt je nach Gerät „AM/PM“. Sichtbar ist deshalb die Uhrzeit
     der App; das native Feld liegt unsichtbar darüber und öffnet die Auswahl. -->
<Field {label} for={id} {hint}>
  <div class="row">
    <div class="control display">
      <span class="text" class:empty={!value}>{value ?? t('program.noTime')}</span>
      <span class="icon"><Icon name="clock" size={20} /></span>
      <input {id} type="time" value={value ?? ''} {oninput} />
    </div>
    {#if value}
      <button type="button" class="clear" onclick={() => (value = undefined)} aria-label={t('common.clear')}>
        <Icon name="close" size={20} />
      </button>
    {/if}
  </div>
</Field>

<style>
  .row {
    display: flex;
    gap: 6px;
  }

  .display {
    position: relative;
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .text {
    flex: 1;
    min-width: 0;
    font-variant-numeric: tabular-nums;
  }

  .text.empty {
    color: var(--c-text-muted);
  }

  .icon {
    display: flex;
    color: var(--c-text-muted);
  }

  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    opacity: 0;
  }

  .display:focus-within {
    outline: 3px solid var(--c-gold);
    outline-offset: 2px;
  }

  .clear {
    min-width: var(--tap);
    min-height: var(--tap);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--c-surface);
    border: 1px solid var(--c-line);
    border-radius: var(--radius-small);
    color: var(--c-text-muted);
  }
</style>
