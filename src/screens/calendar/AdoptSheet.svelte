<script lang="ts">
  // Rückfrage vor einem neuen Hochzeitsdatum: Daran hängen alle Fristen, die sich nach der Hochzeit richten.
  import { setWeddingDate, updateWedding, wedding, weddingDate } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { kimLau } from '../../lib/lunar/day-check';
  import { formatLunar } from '../../lib/lunar/format';
  import { solarToLunar } from '../../lib/lunar/lunar';
  import Moon from '../../lib/lunar/Moon.svelte';
  import { isRelativeDue } from '../../lib/model/dates';
  import type { Day } from '../../lib/model/types';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import { dismissToast, showToast } from '../../lib/ui/toast.svelte';

  interface Props {
    day: Day;
    onclose: () => void;
  }

  let { day, onclose }: Props = $props();

  const before = $derived(weddingDate());
  const bride = $derived(wedding()?.birthA);
  const brideAge = $derived(bride ? kimLau(bride, day) : undefined);
  const moving = $derived(
    store.list('task').filter((task) => !task.done && isRelativeDue(task.due)).length +
      store.list('event').filter((event) => isRelativeDue(event.on)).length,
  );

  async function adopt(): Promise<void> {
    const previous = { date: before, planFrom: wedding()?.planFrom };
    await setWeddingDate(day);
    showToast(t('calendar.adopt.done'), t('common.undo'), () => {
      void updateWedding(previous);
      dismissToast();
    });
    onclose();
  }
</script>

<Sheet open title={t('calendar.adopt.title')} {onclose} primaryLabel={t('calendar.adopt.primary')} onprimary={adopt}>
  <div class="day">
    <Moon {day} size="72px" />
    <div>
      <p class="type-display">{formatDay(day, 'full')}</p>
      <p class="muted lunar">{formatLunar(day)}</p>
    </div>
  </div>
  {#if brideAge?.affected}
    <div>
      <p class="title">{t('lunar.label.kimLau')}</p>
      <p>{t('lunar.kimLau.affected', { year: solarToLunar(day).year, n: brideAge.age })}</p>
    </div>
  {:else if brideAge}
    <p>{t('lunar.kimLau.free', { n: brideAge.age })}</p>
  {/if}
  {#if before}<p>{t('calendar.adopt.before', { date: formatDay(before, 'full') })}</p>{/if}
  {#if moving > 0}
    <p>{tn('calendar.adopt.moves', moving)}</p>
    <p class="muted">{t('calendar.adopt.fixed')}</p>
  {/if}
</Sheet>

<style>
  .day {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .muted {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .day .muted {
    margin-top: 4px;
  }

  .lunar::first-letter {
    text-transform: uppercase;
  }

  .title {
    font-weight: 600;
  }
</style>
