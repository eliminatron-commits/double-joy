<script lang="ts">
  // An den Festtagen steht der Ablauf ganz oben: was läuft, was gleich kommt.
  import { wedding } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { useMinute } from '../../lib/minute.svelte';
  import { liveState } from '../../lib/model/program';
  import Button from '../../lib/ui/Button.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import PlaceLinks from '../program/PlaceLinks.svelte';
  import { dayRows, liveDayKey, programDays, upcomingRows } from '../program/timeline';
  import Timeline from '../program/Timeline.svelte';

  const minute = useMinute();
  const live = $derived(liveState(store.list('event'), wedding(), minute.day, minute.time));
  const rows = $derived.by(() => {
    const key = liveDayKey(live, wedding()?.date, minute.day);
    const shown = key && programDays(store.list('event'), wedding()).find((day) => day.key === key);
    return shown ? upcomingRows(dayRows(shown, live, minute), 3) : [];
  });
  /** Wohin es gerade geht: der laufende, sonst der nächste Punkt. */
  const point = $derived(live.current ?? live.next);
</script>

{#if rows.length > 0}
  <section data-testid="fest-day">
    <div class="heading">
      <h2 class="type-display">{t('overview.festDay')}</h2>
      <Button variant="secondary" small onclick={() => push('program')}>{t('overview.wholeProgram')}</Button>
    </div>
    <Timeline {rows} time={minute.time} onopen={() => push('program')} customs={false} />
    <PlaceLinks place={point?.place ?? ''} named />
  </section>
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 16px;
    margin-bottom: 14px;
  }

  .heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--gap-small);
  }
</style>
