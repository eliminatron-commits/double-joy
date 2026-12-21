<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { eventTitle, wedding } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatOffset } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { eventDay } from '../../lib/model/program';
  import type { EventRecord } from '../../lib/model/types';
  import { CUSTOMS, type CustomKey } from '../../lib/template/culture';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import EventSheet from '../program/EventSheet.svelte';
  import Foldout from './Foldout.svelte';
  import { CUSTOM_SYMBOLS } from './symbols';
  import { eventsFor } from './view';

  interface Props {
    /** Dieser Brauch ist aufgeklappt und wird ins Bild geholt. */
    custom?: string;
  }

  let { custom }: Props = $props();

  const ORIGINS = ['vn', 'de'] as const;

  const opened = new SvelteSet<string>(untrack(() => (custom ? [custom] : [])));
  let root = $state<HTMLElement>();
  let eventId = $state<string>();

  onMount(() => {
    if (custom) root?.querySelector(`[data-custom="${custom}"]`)?.scrollIntoView?.({ block: 'start' });
  });

  function toggle(key: CustomKey): void {
    if (!opened.delete(key)) opened.add(key);
  }

  function when(event: EventRecord): string {
    const day = eventDay(event, wedding());
    const text = day ? formatDay(day) : 'offsetDays' in event.on ? formatOffset(event.on.offsetDays) : '';
    return [text, event.start].filter(Boolean).join(', ');
  }
</script>

<div class="customs" bind:this={root}>
  {#each ORIGINS as origin (origin)}
    <section>
      <h2 class="type-display">{t(`culture.origins.${origin}`)}</h2>
      <ul>
        {#each CUSTOMS.filter((entry) => entry.origin === origin) as { key } (key)}
          {@const points = eventsFor(key, store.list('event'), wedding())}
          <li data-custom={key}>
            <Foldout
              title={t(`culture.customs.${key}.title`)}
              summary={t(`culture.customs.${key}.summary`)}
              symbol={CUSTOM_SYMBOLS[key]}
              open={opened.has(key)}
              ontoggle={() => toggle(key)}
            >
              {#each t(`culture.customs.${key}.body`).split('\n') as paragraph, index (index)}<p>{paragraph}</p>{/each}
              <div class="tip">
                <h4>{t('culture.tip')}</h4>
                <p>{t(`culture.customs.${key}.tip`)}</p>
              </div>
              {#if points.length > 0}
                <div>
                  <h4>{t('culture.inProgram')}</h4>
                  <List plain>
                    {#each points as event (event.id)}
                      <ListRow title={eventTitle(event)} subtitle={when(event)} onclick={() => (eventId = event.id)} />
                    {/each}
                  </List>
                </div>
              {/if}
            </Foldout>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</div>

{#if eventId}
  <EventSheet {eventId} onclose={() => (eventId = undefined)} />
{/if}

<style>
  .customs {
    display: flex;
    flex-direction: column;
    gap: var(--gap-section);
  }

  section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  ul {
    list-style: none;
    margin: 0 calc(-1 * var(--bleed-right)) 0 calc(-1 * var(--bleed-left));
    padding: 0;
    background: var(--c-surface);
    border-block: 1px solid var(--c-line);
  }

  li {
    position: relative;
    scroll-margin-top: 8px;
  }

  li + li::before {
    content: '';
    position: absolute;
    top: 0;
    left: calc(var(--bleed-left) + 72px);
    right: 0;
    border-top: 1px solid var(--c-line);
  }

  .tip {
    padding: 14px 16px;
    border-radius: var(--radius-small);
    background: var(--c-gold-soft);
  }

  h4 {
    margin: 0;
    font-size: inherit;
    font-weight: 600;
  }
</style>
