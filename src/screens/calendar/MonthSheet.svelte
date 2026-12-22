<script lang="ts">
  // Das Monatsblatt auf Lack: Sonnentag groß, Mondtag klein darunter, Punkte für das Eingetragene.
  import { dayParts, formatDay, formatMonth } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { formatLunar } from '../../lib/lunar/format';
  import type { Day } from '../../lib/model/types';
  import Icon from '../../lib/ui/Icon.svelte';
  import { MARKS, type MonthCell } from './month';
  import { swipeMonth } from './swipe-month';

  interface Props {
    month: string;
    cells: readonly MonthCell[];
    selected: Day;
    today: Day;
    wedding: Day | undefined;
    onselect: (day: Day) => void;
    onturn: (delta: 1 | -1) => void;
  }

  let { month, cells, selected, today, wedding, onselect, onturn }: Props = $props();

  let grid = $state<HTMLElement>();
  let shown: string | undefined;

  // Die Zellen behalten ihre Knoten (und damit den Fokus); bewegt wird das Raster als Ganzes, und nur
  // beim Blättern, nicht beim Öffnen.
  $effect(() => {
    const before = shown;
    shown = month;
    if (!before || before === month || typeof grid?.animate !== 'function') return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    grid.animate(
      [{ transform: `translateX(${month > before ? 36 : -36}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }],
      { duration: 300, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' },
    );
  });

  const legend = $derived(MARKS.filter((mark) => cells.some((cell) => cell.marks.includes(mark))));

  /** Unter dem Sonnentag: der Mondtag, am Ersten mit Monat; Neujahr heißt beim Namen. */
  function lunarMark({ lunar }: MonthCell): string {
    if (lunar.day !== 1) return String(lunar.day);
    return lunar.month === 1 && !lunar.leap ? t('lunar.label.tet') : `1/${lunar.month}`;
  }

  function label(cell: MonthCell): string {
    return [
      formatDay(cell.day, 'full'),
      formatLunar(cell.day),
      cell.day === wedding ? t('calendar.kinds.wedding') : '',
      cell.good ? t('calendar.goodDay') : '',
      cell.entries > 0 ? tn('calendar.entries', cell.entries) : '',
    ]
      .filter(Boolean)
      .join(', ');
  }
</script>

<div class="sheet" use:swipeMonth={(delta) => onturn(delta)}>
  <div class="week" aria-hidden="true">
    {#each cells.slice(0, 7) as cell (cell.day)}<span>{dayParts(cell.day).weekday}</span>{/each}
  </div>
  <div class="grid" role="group" aria-label={formatMonth(month)} bind:this={grid}>
    {#each cells as cell (cell.day)}
      <button
        type="button"
        class="cell"
        class:outside={!cell.inMonth}
        class:selected={cell.day === selected}
        class:today={cell.day === today}
        class:wedding={cell.day === wedding}
        aria-pressed={cell.day === selected}
        aria-current={cell.day === today ? 'date' : undefined}
        onclick={() => onselect(cell.day)}
      >
        <span class="visually-hidden">{label(cell)}</span>
        <span class="disc" aria-hidden="true">
          <span class="day type-display">{Number(cell.day.slice(8))}</span>
          <span class="lunar" class:good={cell.good}>
            {lunarMark(cell)}
          </span>
        </span>
        {#if cell.moonDay}<span class="full"></span>{/if}
        {#if cell.day === wedding}<span class="heart"><Icon name="heart" size={12} filled /></span>{/if}
        <span class="marks">
          {#each cell.marks as mark (mark)}<span class="dot {mark}"></span>{/each}
        </span>
      </button>
    {/each}
  </div>
  <ul class="legend">
    <li><span class="full key"></span>{t('calendar.legend.moon')}</li>
    {#if cells.some((cell) => cell.good)}<li><span class="line key"></span>{t('calendar.legend.good')}</li>{/if}
    {#each legend as mark (mark)}<li><span class="dot key {mark}"></span>{t(`calendar.legend.${mark}`)}</li>{/each}
  </ul>
</div>

<style>
  /* Dunkle Bahn im Lack, vom Rand bis zur goldenen Kante des Kopfs: Sie hebt dessen Innenabstand auf. */
  .sheet {
    margin: 16px calc(-1 * (var(--gap) + var(--safe-right))) -22px calc(-1 * (var(--gap) + var(--safe-left)));
    padding: 10px calc(6px + var(--safe-right)) 18px calc(6px + var(--safe-left));
    background: var(--c-lack-well);
    border-top: 1px solid var(--c-lack-line);
    /* Senkrecht scrollt der Browser, waagerecht blättert das Blatt. */
    touch-action: pan-y;
  }

  .week,
  .grid {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
  }

  .week {
    padding-bottom: 4px;
    text-align: center;
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
  }

  .cell {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    height: 62px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--c-on-lack);
    touch-action: pan-y;
  }

  .cell:focus-visible {
    outline-offset: -3px;
    border-radius: var(--radius-small);
  }

  .disc {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 50px;
    height: 50px;
    padding-top: 4px;
    border-radius: 50%;
  }

  /* Die Goldscheibe wächst beim Antippen aus der Mitte. */
  .disc::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: var(--c-gilt);
    transform: scale(0.5);
    opacity: 0;
    transition:
      transform 280ms var(--ease-spring),
      opacity 120ms;
  }

  .selected .disc::before {
    transform: none;
    opacity: 1;
  }

  .day,
  .lunar {
    position: relative;
  }

  .day {
    font-size: 1.5rem;
    line-height: 24px;
  }

  .lunar {
    padding-bottom: 1px;
    font-size: var(--fs-small);
    line-height: 16px;
    color: var(--c-on-lack-muted);
    font-variant-numeric: tabular-nums;
  }

  .lunar.good {
    border-bottom: 1.5px solid var(--c-gold);
  }

  .outside {
    opacity: 0.62;
  }

  .today .disc {
    box-shadow: inset 0 0 0 1.5px var(--c-on-lack);
  }

  .wedding .disc {
    box-shadow: inset 0 0 0 2px var(--c-gold);
  }

  .selected .day,
  .selected .lunar {
    color: var(--c-lack-deep);
  }

  .selected .lunar.good {
    border-color: currentColor;
  }

  .selected.today .disc {
    box-shadow:
      0 0 0 2px var(--c-lack-deep),
      0 0 0 3.5px var(--c-on-lack);
  }

  .selected.wedding .disc {
    box-shadow:
      0 0 0 2px var(--c-lack-deep),
      0 0 0 4px var(--c-gold);
  }

  .full {
    position: absolute;
    /* Dicht an der Ziffer: Am Zellenrand läse er sich als Zeichen des Nachbartags. */
    top: 6px;
    left: calc(50% - 22px);
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--c-gilt);
  }

  .selected .full {
    background: var(--c-lack);
  }

  .heart {
    position: absolute;
    top: -3px;
    right: 0;
    display: grid;
    place-items: center;
    width: 19px;
    height: 19px;
    border-radius: 50%;
    background: var(--c-lack-deep);
    color: var(--c-gilt);
  }

  /* Dicht unter der Mondzahl: Mitten zwischen zwei Wochen läse sich der Punkt als Zeichen des Tags darunter. */
  .marks {
    display: flex;
    gap: 4px;
    margin-top: -2px;
  }

  /* Unter einem günstigen Tag liegt noch die goldene Linie. */
  .cell:has(.good) .marks {
    margin-top: 0;
  }

  /* Hier liegt er sonst unter der Goldscheibe oder auf dem Ring. */
  .cell.selected .marks,
  .cell.today .marks,
  .cell.wedding .marks {
    margin-top: 1px;
  }

  /* Der helle Rand trägt die dunklen Farben auf dem Lack. */
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    border: 1px solid var(--c-on-lack);
  }

  .event {
    background: var(--c-lantern);
  }

  .task {
    background: var(--c-on-lack);
  }

  .payment {
    background: var(--k-decoration);
  }

  .travel {
    background: var(--k-photoVideo);
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin: 12px 0 0;
    padding: 0 12px;
    list-style: none;
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
  }

  .legend li {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .key {
    position: static;
    flex: none;
  }

  .line {
    width: 14px;
    border-bottom: 1.5px solid var(--c-gold);
  }
</style>
