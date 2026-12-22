<script lang="ts">
  // Der gewählte Tag nach altem Brauch: Datum, Monddatum, Urteil und günstige Stunden.
  import { formatDay } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import type { BirthDays, DayCheck } from '../../lib/lunar/day-check';
  import { formatLunar, formatNamedCanChi } from '../../lib/lunar/format';
  import { CHI } from '../../lib/lunar/lunar';
  import Button from '../../lib/ui/Button.svelte';
  import WeddingSheet from '../settings/WeddingSheet.svelte';
  import AdoptSheet from './AdoptSheet.svelte';
  import Verdict from './Verdict.svelte';

  interface Props {
    check: DayCheck;
    births: BirthDays;
    isWedding: boolean;
    /**
     * Ein guter Tag in der Zukunft lässt sich als Hochzeitsdatum übernehmen. Solange noch keines gesetzt
     * ist, jeder künftige Tag: Die Familien einigen sich auch auf Tage mit Vorbehalt, und das Urteil
     * steht direkt über dem Knopf.
     */
    adoptable: boolean;
  }

  let { check, births, isWedding, adoptable }: Props = $props();

  let editing = $state(false);
  let adopting = $state(false);
</script>

<section class="panel" data-testid="day-panel">
  <div>
    {#if isWedding}<p class="wedding">{t('calendar.yourDay')}</p>{/if}
    <h2 class="type-display">{formatDay(check.day, 'full')}</h2>
    <p class="lunar">{formatLunar(check.day)}</p>
    <p class="lunar">{t('calendar.dayName', { name: formatNamedCanChi(check.canChi.day) })}</p>
  </div>

  <Verdict {check} {births} wholeYear={isWedding} />

  {#if adoptable}
    <Button block onclick={() => (adopting = true)}>{t('calendar.adopt.action')}</Button>
  {/if}

  {#if !births.birthA || !births.birthB}
    <div class="births">
      <p class="small">{t('calendar.birthsHint')}</p>
      <Button variant="plain" small onclick={() => (editing = true)}>{t('calendar.birthsAdd')}</Button>
    </div>
  {/if}

  <div class="hours">
    <h3>{t('lunar.label.hours')}</h3>
    <p class="small">{t('calendar.hoursHint')}</p>
    <ul>
      {#each check.hours.filter((hour) => hour.good) as hour (hour.chi)}
        <li>
          <span class="sign">{t(`lunar.chi.${CHI[hour.chi]!}`)}</span>
          <span class="time">{hour.start}–{hour.end}</span>
        </li>
      {/each}
    </ul>
  </div>

  <p class="small">{t('calendar.tradition')}</p>
</section>

{#if editing}
  <WeddingSheet onclose={() => (editing = false)} />
{/if}
{#if adopting}
  <AdoptSheet day={check.day} onclose={() => (adopting = false)} />
{/if}

<style>
  /* Weiße Bahn, die nahtlos an den Lackkopf anschließt. */
  .panel {
    display: flex;
    flex-direction: column;
    gap: 20px;
    margin: -22px calc(-1 * var(--bleed-right)) 0 calc(-1 * var(--bleed-left));
    padding: 24px var(--bleed-right) 26px var(--bleed-left);
    background: var(--c-surface);
    border-bottom: 1px solid var(--c-line);
  }

  .wedding {
    margin-bottom: 4px;
    font-weight: 600;
    color: var(--c-accent);
  }

  .lunar {
    margin-top: 4px;
    color: var(--c-text-muted);
  }

  /* Vietnamesisch beginnt das Monddatum klein („mùng 9 tháng 2“); allein in der Zeile gehört es groß. */
  .lunar::first-letter {
    text-transform: uppercase;
  }

  .small {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .births {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
  }

  .births :global(.button) {
    margin-left: -8px;
  }

  h3 {
    font-size: var(--fs-body);
    font-weight: 600;
  }

  .hours ul {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0 12px;
    margin: 10px 0 0;
    padding: 0;
    list-style: none;
  }

  .hours li {
    display: flex;
    flex-direction: column;
    padding: 8px 0;
    border-top: 1px solid var(--c-line);
  }

  .sign {
    font-weight: 600;
  }

  .time {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    font-variant-numeric: tabular-nums;
  }
</style>
