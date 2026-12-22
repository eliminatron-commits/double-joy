<script lang="ts">
  // Der Topf am Ende jedes Monats als Balken auf Lack: Gold ist übrig, unter der Linie fehlt es. Ein Finger auf den
  // Balken liest einen Monat vor; dieselben Zahlen stehen als Text darüber und in der Liste darunter.
  import { formatMonth, formatRoughMoney } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import type { Forecast, ForecastMonth } from '../../lib/model/forecast';

  interface Props {
    forecast: Forecast;
    /** JJJJ-MM der Hochzeit. */
    wedding: string;
  }

  let { forecast, wedding }: Props = $props();

  const months = $derived(forecast.months);
  let chosen = $state<number>();
  /** Ohne Auswahl der Monat, auf den es ankommt: der engste. */
  const index = $derived(Math.min(chosen ?? months.indexOf(forecast.tightest), months.length - 1));
  const month = $derived(months[index]!);

  const top = $derived(Math.max(0, ...months.map(({ balance }) => balance)));
  const bottom = $derived(Math.max(0, ...months.map(({ balance }) => -balance)));
  const span = $derived(top + bottom || 1);

  const money = (amount: number): string => formatRoughMoney(amount, forecast.currency);

  function leftText({ balance }: ForecastMonth): string {
    return balance < 0
      ? t('budget.forecast.monthShort', { amount: money(-balance) })
      : t('budget.forecast.monthLeft', { amount: money(balance) });
  }

  function dueText({ due }: ForecastMonth): string {
    return due > 0 ? t('budget.forecast.monthDue', { amount: money(due) }) : t('budget.forecast.monthNothing');
  }

  function read(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const at = Math.floor(((event.clientX - box.left) / box.width) * months.length);
    chosen = Math.max(0, Math.min(months.length - 1, at));
  }
</script>

<figure>
  <p class="reading">
    <span class="month">{formatMonth(month.month)}</span>
    <span>{leftText(month)}, {dueText(month)}</span>
  </p>
  <div class="plot" role="presentation" onpointerdown={read} onpointermove={read}>
    <div class="bars" style:--n={months.length} aria-hidden="true">
      {#each months as entry, position (entry.month)}
        <span
          class="bar"
          class:short={entry.balance < 0}
          class:on={position === index}
          style:top="{((top - Math.max(0, entry.balance)) / span) * 100}%"
          style:height="{(Math.abs(entry.balance) / span) * 100}%"
          style:left="{(position / months.length) * 100}%"
        ></span>
      {/each}
      <span class="zero" style:top="{(top / span) * 100}%"></span>
    </div>
    <!-- Mit VoiceOver und Tastatur: derselbe Griff als Schieberegler. -->
    <input
      type="range"
      min="0"
      max={months.length - 1}
      value={index}
      oninput={(event) => (chosen = Number(event.currentTarget.value))}
      aria-label={t('budget.forecast.chart')}
      aria-valuetext={`${formatMonth(month.month)}: ${leftText(month)}, ${dueText(month)}`}
    />
  </div>
  <figcaption>
    <span>{formatMonth(months[0]!.month)}</span>
    {#if months.length > 1}
      <span>{formatMonth(months.at(-1)!.month)}{months.at(-1)!.month === wedding ? `, ${t('budget.forecast.wedding')}` : ''}</span>
    {/if}
  </figcaption>
</figure>

<style>
  figure {
    margin: 0;
  }

  .reading {
    display: flex;
    flex-direction: column;
    /* Platz für zwei Zeilen: Das Bild darunter springt beim Streichen nicht. */
    min-height: 4.2em;
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
    font-variant-numeric: tabular-nums;
    text-wrap: pretty;
  }

  .month {
    font-weight: 600;
    color: var(--c-on-lack);
  }

  /* Vietnamesisch beginnen Monatsnamen („tháng 3“) klein. */
  .month::first-letter,
  figcaption span::first-letter {
    text-transform: uppercase;
  }

  .plot {
    position: relative;
    height: 168px;
    touch-action: pan-y;
    cursor: pointer;
  }

  .bars {
    position: absolute;
    inset: 0;
  }

  /* Höchstens 24 Punkte breit, dazwischen zwei Punkte Lack. */
  .bar {
    position: absolute;
    width: min(24px, calc(100% / var(--n) - 2px));
    margin-left: calc((100% / var(--n) - min(24px, 100% / var(--n) - 2px)) / 2);
    background: var(--c-gilt);
    border-radius: 4px 4px 0 0;
    opacity: 0.6;
    transition: opacity 160ms var(--ease);
  }

  .bar.short {
    background: var(--c-lantern-core);
    border-radius: 0 0 4px 4px;
  }

  .bar.on {
    opacity: 1;
  }

  .zero {
    position: absolute;
    left: 0;
    right: 0;
    border-top: 1px solid var(--c-on-lack-muted);
  }

  /* Liegt unsichtbar über den Balken; den Finger liest die Fläche selbst, damit auch ein Tippen gilt. */
  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    pointer-events: none;
  }

  .plot:has(input:focus-visible) {
    outline: 2px solid var(--c-gilt);
    outline-offset: 4px;
  }

  figcaption {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 12px;
    margin-top: 8px;
    font-size: var(--fs-caption);
    color: var(--c-on-lack-muted);
  }
</style>
