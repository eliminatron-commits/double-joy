<script lang="ts">
  import { eventTitle } from '../../lib/data.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import type { LiveState } from '../../lib/model/program';
  import Meter from '../../lib/ui/Meter.svelte';
  import { durationText } from './labels';

  interface Props {
    live: LiveState;
  }

  let { live }: Props = $props();

  const next = $derived(
    live.next &&
      t(live.minutesToNext! <= 60 ? 'program.live.next' : 'program.live.later', {
        title: eventTitle(live.next),
        time: durationText(live.minutesToNext!),
      }),
  );
</script>

<div class="live">
  {#if live.current}
    <h2 class="type-display">{t('program.live.now', { title: eventTitle(live.current) })}</h2>
    {#if live.current.end}<p>{t('program.live.until', { time: live.current.end })}</p>{/if}
    <Meter value={live.progress!} />
    {#if next}<p class="next">{next}</p>{/if}
  {:else}
    <h2 class="type-display">{next}</h2>
  {/if}
</div>

<style>
  .live {
    --track: var(--c-lack-well);
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 20px;
  }

  h2 {
    font-size: var(--fs-display);
    color: var(--c-gilt);
    overflow-wrap: anywhere;
  }

  .next {
    margin-top: 6px;
    overflow-wrap: anywhere;
  }
</style>
