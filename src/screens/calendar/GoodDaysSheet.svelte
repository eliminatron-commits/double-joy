<script lang="ts">
  import { clock } from '../../lib/clock.svelte';
  import { formatDay, formatDistance } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { nextGoodDays, type BirthDays } from '../../lib/lunar/day-check';
  import { formatLunar } from '../../lib/lunar/format';
  import Moon from '../../lib/lunar/Moon.svelte';
  import type { Day } from '../../lib/model/types';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import Toggle from '../../lib/ui/Toggle.svelte';

  interface Props {
    from: Day;
    births: BirthDays;
    onpick: (day: Day) => void;
    onclose: () => void;
  }

  let { from, births, onpick, onclose }: Props = $props();

  const COUNT = 20;

  let weekendOnly = $state(false);
  const days = $derived(nextGoodDays(from, COUNT, births, { weekendOnly }));
</script>

<Sheet open title={t('calendar.find.title')} {onclose} closeLabel={t('common.close')}>
  <p class="intro">{t('calendar.find.intro')}</p>
  <Toggle label={t('calendar.find.weekend')} bind:checked={weekendOnly} />
  <List heading={t('calendar.find.from', { date: formatDay(from, 'long') })}>
    {#each days as { day } (day)}
      <ListRow
        title={formatDay(day, 'full')}
        subtitle={`${formatLunar(day, 'short')} · ${formatDistance(clock.today, day)}`}
        onclick={() => onpick(day)}
      >
        {#snippet leading()}<Moon {day} />{/snippet}
      </ListRow>
    {/each}
  </List>
</Sheet>

<style>
  .intro {
    color: var(--c-text-muted);
  }
</style>
