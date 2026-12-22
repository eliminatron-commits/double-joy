<script lang="ts">
  import { formatDay } from '../i18n/format';
  import { t } from '../i18n/index.svelte';
  import { isDay } from '../model/dates';
  import type { Day } from '../model/types';
  import Field from './Field.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    label: string;
    /** JJJJ-MM-TT oder undefined für „kein Datum“. */
    value: Day | undefined;
    /** Gilt, solange nichts eingetragen ist (z. B. eine berechnete Frist): wird gezeigt, aber nicht zum Wert. */
    fallback?: Day;
    /** Das Feld wurde geleert, während der Vorgabetag darin stand: Auch der soll dann nicht mehr gelten. */
    oncleared?: () => void;
    hint?: string;
  }

  let { label, value = $bindable(), fallback, oncleared, hint }: Props = $props();
  const id = $props.id();

  const shown = $derived(value ?? fallback);

  function oninput(event: Event): void {
    const raw = (event.currentTarget as HTMLInputElement).value;
    if (raw === '' && value === undefined) oncleared?.();
    value = isDay(raw) ? raw : undefined;
  }
</script>

<!-- Das native Datumsfeld zeigt das Format des Geräts. Sichtbar ist deshalb das Datum in der
     Sprache der App; das native Feld liegt unsichtbar darüber und öffnet die Auswahl. -->
<Field {label} for={id} {hint}>
  <div class="row">
    <div class="control display">
      <span class="text" class:empty={!shown}>{shown ? formatDay(shown, 'long') : t('common.noDate')}</span>
      <span class="icon"><Icon name="calendar" size={20} /></span>
      <!-- Auch der Vorgabetag steht im nativen Feld: So öffnet die Auswahl im richtigen Monat. -->
      <input {id} type="date" value={shown ?? ''} {oninput} />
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
    overflow-wrap: anywhere;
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
