<script lang="ts">
  // Zugänge zu allem, was keinen eigenen Tab hat – jeder mit seinem aktuellen Stand.
  import { clock } from '../../lib/clock.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { formatLunar } from '../../lib/lunar/format';
  import Moon from '../../lib/lunar/Moon.svelte';
  import { listProgress } from '../../lib/model/lists';
  import { partySize, seatingPlan, sumGifts } from '../../lib/model/selectors';
  import { CUSTOMS, PHRASES } from '../../lib/template/culture';
  import Icon, { type IconName } from '../../lib/ui/Icon.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import PapersCard from '../papers/PapersCard.svelte';

  const guests = $derived(store.list('guest'));
  const lists = $derived(store.list('list'));

  const progress = $derived.by(() => {
    const items = store.list('listItem');
    return lists.reduce(
      (sum, list) => {
        const { done, total } = listProgress(list.id, items, lists);
        return { done: sum.done + done, total: sum.total + total };
      },
      { done: 0, total: 0 },
    );
  });
  const travellers = $derived(
    guests.filter((guest) => guest.fromGermany && guest.status !== 'no').reduce((sum, guest) => sum + partySize(guest), 0),
  );
  const seating = $derived.by(() => {
    const plan = seatingPlan(guests, store.list('seat'), store.list('table'));
    return { tables: plan.tables.length, seated: plan.occupied, total: plan.occupied + plan.unassignedPersons };
  });
  const gifts = $derived(sumGifts(store.list('gift'), guests).count);
  const events = $derived(store.list('event').filter((event) => !event.appointment).length);

  interface Tool {
    page: string;
    icon: IconName;
    title: string;
    fact: string;
    /** Farbton des Medaillons aus der Lackpalette. */
    tone: string;
  }

  const tools = $derived<Tool[]>([
    {
      page: 'program',
      icon: 'program',
      title: t('program.title'),
      fact: events > 0 ? tn('overview.facts.program', events) : t('overview.facts.programNone'),
      tone: 'venue',
    },
    {
      page: 'calendar',
      icon: 'moon',
      title: t('calendar.title'),
      fact: formatLunar(clock.today, 'short'),
      tone: 'photoVideo',
    },
    {
      page: 'cards',
      icon: 'cards',
      title: t('cards.title'),
      fact: t('overview.facts.cards'),
      tone: 'attire',
    },
    {
      page: 'lists',
      icon: 'lists',
      title: t('lists.title'),
      fact: progress.total > 0 ? t('overview.facts.lists', progress) : t('overview.facts.listsNone'),
      tone: 'decoration',
    },
    {
      page: 'seating',
      icon: 'seating',
      title: t('guests.views.seating'),
      fact: seating.tables > 0 ? t('overview.facts.seating', { seated: seating.seated, total: seating.total }) : t('overview.facts.seatingNone'),
      tone: 'catering',
    },
    {
      page: 'travel',
      icon: 'arrival',
      title: t('travel.title'),
      fact: travellers > 0 ? tn('overview.facts.travel', travellers) : t('overview.facts.travelNone'),
      tone: 'travel',
    },
    {
      page: 'gifts',
      icon: 'envelope',
      title: t('guests.views.gifts'),
      fact: gifts > 0 ? tn('overview.facts.gifts', gifts) : t('overview.facts.giftsNone'),
      tone: 'traditions',
    },
    {
      page: 'culture',
      icon: 'culture',
      title: t('culture.title'),
      fact: t('overview.facts.culture', { customs: CUSTOMS.length, phrases: PHRASES.length }),
      tone: 'music',
    },
  ]);
</script>

<section class="tools">
  <h2 class="type-display">{t('overview.tools')}</h2>
  <PapersCard />
  <div class="grid">
    {#each tools as tool (tool.page)}
      <button type="button" class="tool" style:--k="var(--k-{tool.tone})" onclick={() => push(tool.page)}>
        {#if tool.page === 'calendar'}
          <span class="medal" style:--k="var(--c-lack-deep)"><Moon day={clock.today} size="30px" /></span>
        {:else}
          <span class="medal"><Icon name={tool.icon} size={24} /></span>
        {/if}
        <span class="title">{tool.title}</span>
        <span class="fact">{tool.fact}</span>
      </button>
    {/each}
  </div>
</section>

<style>
  .tools {
    display: flex;
    flex-direction: column;
    gap: 14px;
    margin-top: 14px;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }

  .tool {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    padding: 14px;
    border: 0;
    border-radius: var(--radius);
    background: var(--c-surface);
    box-shadow: inset 0 0 0 1px var(--c-line);
    color: inherit;
    text-align: left;
    transition: transform 160ms var(--ease);
  }

  .tool:active {
    transform: scale(0.97);
  }

  .medal {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    margin-bottom: 10px;
    border-radius: 50%;
    background: var(--k);
    color: var(--c-on-accent);
    box-shadow: inset 0 0 0 2px var(--k), inset 0 0 0 3px var(--c-lack-line);
  }


  .title {
    font-weight: 600;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }

  .fact {
    font-size: var(--fs-caption);
    line-height: 1.35;
    color: var(--c-text-muted);
    overflow-wrap: anywhere;
  }
</style>
