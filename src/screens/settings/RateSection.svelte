<script lang="ts">
  import { manualRate, setManualRate } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatNumber, formatRate } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { parseRate } from '../../lib/model/money';
  import { MAX_LENGTH } from '../../lib/model/types';
  import { effectiveRate, refreshRate } from '../../lib/rates/rates.svelte';
  import { ATTRIBUTION, RATE_RANGE } from '../../lib/rates/sources';
  import Button from '../../lib/ui/Button.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import Medal from './Medal.svelte';

  const effective = $derived(effectiveRate());
  const attribution = $derived(effective?.source ? ATTRIBUTION[effective.source] : undefined);

  // Gleiche Formulierung wie die Kurszeile im Budget.
  const rateText = $derived.by(() => {
    if (!effective) return t('settings.rate.missing');
    const rate = formatRate(effective.rate);
    if (effective.kind === 'manual' || !effective.sourceDate) return t('budget.rate.manual', { rate });
    const date = formatDay(effective.sourceDate);
    return t(effective.kind === 'daily' ? 'budget.rate.daily' : 'budget.rate.stale', { rate, date });
  });

  // Entwurf nur während der Eingabe; ohne Entwurf zeigt das Feld den gespeicherten Kurs,
  // so erscheint ein per Abgleich eingetroffener Kurs sofort. Ein abgelehnter Text bleibt als Entwurf stehen.
  let draft = $state<string | undefined>();
  const manualText = $derived.by(() => {
    if (draft !== undefined) return draft;
    const manual = manualRate();
    return manual === undefined ? '' : formatNumber(manual, 2);
  });
  let invalid = $state(false);

  async function saveManual(): Promise<void> {
    if (draft === undefined) return;
    if (draft.trim() === '') {
      invalid = false;
      await setManualRate(undefined);
      draft = undefined;
      return;
    }
    const parsed = parseRate(draft);
    // Außerhalb des plausiblen Bereichs ist es fast sicher ein Tippfehler (z. B. „27“ statt „27.000“).
    if (parsed === null || parsed < RATE_RANGE.min || parsed > RATE_RANGE.max) {
      invalid = true;
      return;
    }
    invalid = false;
    await setManualRate(parsed);
    draft = undefined;
  }

  let fetching = $state(false);
  let outcome = $state<'done' | 'failed' | undefined>();

  async function fetchNow(): Promise<void> {
    fetching = true;
    outcome = undefined;
    const startedAt = Date.now();
    try {
      await refreshRate(true);
    } finally {
      fetching = false;
    }
    // refreshRate meldet Fehler nicht; ein neuer gemerkter Kurs zeigt den Erfolg.
    const fetchedAt = store.meta.rate?.fetchedAt ?? 0;
    outcome = fetchedAt >= startedAt ? 'done' : 'failed';
  }
</script>

<section class="group">
  <h2 class="type-display">{t('settings.rate.heading')}</h2>
  <div class="band">
    <div class="rate">
      <Medal icon="rate" />
      <div class="text">
        <p>{rateText}</p>
        {#if attribution}
          <a href={attribution.href} target="_blank" rel="noopener noreferrer">{attribution.label}</a>
        {/if}
      </div>
    </div>
    <TextField
      label={t('settings.rate.manual')}
      bind:value={() => manualText, (text: string) => (draft = text)}
      inputmode="decimal"
      autocomplete="off"
      maxlength={MAX_LENGTH.short}
      hint={t('settings.rate.manualHint')}
      error={invalid ? t('settings.rate.invalid', { min: formatNumber(RATE_RANGE.min), max: formatNumber(RATE_RANGE.max) }) : undefined}
      oninput={() => (invalid = false)}
      onchange={() => void saveManual()}
    />
    <Button block disabled={fetching} onclick={() => void fetchNow()}>{t('settings.rate.fetch')}</Button>
    {#if outcome}
      <p class="note" role="status">{t(outcome === 'done' ? 'settings.rate.fetched' : 'settings.rate.failed')}</p>
    {/if}
  </div>
</section>

<style>
  .group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  /* Weiße Bahn wie eine Liste (List.svelte), darin das Formular. */
  .band {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-inline: calc(-1 * var(--bleed-left)) calc(-1 * var(--bleed-right));
    padding: 14px var(--bleed-right) 18px var(--bleed-left);
    background: var(--c-surface);
    border-block: 1px solid var(--c-line);
  }

  .rate {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .text {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
    font-size: var(--fs-small);
    color: var(--c-accent);
  }

  .note {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
</style>
