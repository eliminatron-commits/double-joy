<script lang="ts">
  import { untrack } from 'svelte';
  import { papers, paperTitle } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatNumber } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { addMonths } from '../../lib/model/dates';
  import { OFFICE_ID, paperEventId } from '../../lib/model/ids';
  import { VALID_MONTHS, type Paper, type PaperGroup } from '../../lib/model/papers';
  import Button from '../../lib/ui/Button.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { currentPage, pop } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import { changePaper, tapLabel, tapPaper } from './edit';
  import { paperState } from './labels';
  import NewPaperSheet from './NewPaperSheet.svelte';
  import OfficeSheet from './OfficeSheet.svelte';
  import PaperMark from './PaperMark.svelte';
  import PaperSheet from './PaperSheet.svelte';
  import PapersHero from './PapersHero.svelte';
  import StepCheck from './StepCheck.svelte';

  interface Props {
    /** `paper` öffnet gleich diese Unterlage, z. B. einen Treffer der Suche. */
    params?: { paper?: string };
  }

  let { params = {} }: Props = $props();

  const DOCUMENTS: readonly PaperGroup[] = ['forms', 'german', 'vietnamese'];

  let opened = $state(untrack(() => params.paper));
  let adding = $state(false);
  let showSkipped = $state(false);

  const all = $derived(papers());
  const needed = $derived(all.filter(({ skipped }) => !skipped));
  const skipped = $derived(all.filter((paper) => paper.skipped));
  const paper = $derived(all.find(({ id }) => id === opened));
  const office = $derived(store.get('paper', OFFICE_ID));

  const inGroup = (group: PaperGroup): Paper[] => needed.filter((entry) => entry.group === group);

  // Wer später auf diese Seite zurückkommt, will nicht wieder dasselbe Formular sehen.
  const page = untrack(currentPage);
  function close(): void {
    opened = undefined;
    if (page?.name === 'papers') page.params = {};
  }

  /** Stand der Unterlage; steht ein Termin fest, zählt bis dahin nur der. */
  function detail(entry: Paper): string {
    const event = entry.event && store.get('event', paperEventId(entry.event));
    if (event && 'date' in event.on && entry.next !== undefined) {
      return t('papers.on', { date: [formatDay(event.on.date), event.start].filter(Boolean).join(', ') });
    }
    const until = entry.expires && entry.day && entry.next === undefined && t('papers.until', { date: formatDay(addMonths(entry.day, VALID_MONTHS)) });
    return [paperState(entry), until].filter(Boolean).join(' · ');
  }

  function tap(entry: Paper): void {
    tapPaper(entry);
    // Ohne das Datum der Befreiung lässt sich keine Frist nennen: gleich danach fragen.
    if (entry.expires && entry.next !== undefined && !entry.day) opened = entry.id;
  }
</script>

{#snippet rows(entries: readonly Paper[])}
  {#each entries as entry (entry.id)}
    <ListRow title={paperTitle(entry)} subtitle={detail(entry)} chevron={false} onclick={() => (opened = entry.id)}>
      {#snippet leading()}<PaperMark paper={entry.key} />{/snippet}
      {#snippet action()}
        <StepCheck done={entry.done.length} total={entry.steps.length} label={tapLabel(entry)} onclick={() => tap(entry)} />
      {/snippet}
    </ListRow>
  {/each}
{/snippet}

<Screen title={t('papers.title')} onback={pop}>
  {#snippet hero()}<PapersHero />{/snippet}

  {#each DOCUMENTS as group (group)}
    {#if inGroup(group).length > 0}
      <List large heading={t(`papers.groups.${group}`)}>{@render rows(inGroup(group))}</List>
    {/if}
  {/each}

  {#if inGroup('own').length > 0}
    <List large heading={t('papers.groups.own')}>{@render rows(inGroup('own'))}</List>
  {/if}
  <div class="add">
    <p>{t('papers.addHint')}</p>
    <Button small onclick={() => (adding = true)}><Icon name="plus" size={18} />{t('papers.add')}</Button>
  </div>

  <List large heading={t('papers.groups.office')}>
    <ListRow
      title={office?.title || t('papers.office.title')}
      subtitle={office?.note.split('\n')[0] || (office ? undefined : t('papers.office.empty'))}
      onclick={() => (opened = OFFICE_ID)}
    >
      {#snippet leading()}<PaperMark paper="office" />{/snippet}
    </ListRow>
    {@render rows(inGroup('office'))}
  </List>

  {#if skipped.length > 0}
    <Button block aria-expanded={showSkipped} onclick={() => (showSkipped = !showSkipped)}>
      {showSkipped ? t('papers.hideSkipped') : tn('papers.showSkipped', skipped.length, { n: formatNumber(skipped.length) })}
    </Button>
    {#if showSkipped}
      <List>
        {#each skipped as entry (entry.id)}
          <ListRow title={paperTitle(entry)} chevron={false}>
            {#snippet leading()}<PaperMark paper={entry.key} />{/snippet}
            {#snippet action()}
              <span class="back">
                <Button small aria-label="{t('papers.unskip')}: {paperTitle(entry)}" onclick={() => void changePaper(entry, { skipped: undefined })}>
                  {t('papers.unskip')}
                </Button>
              </span>
            {/snippet}
          </ListRow>
        {/each}
      </List>
    {/if}
  {/if}

  <p class="disclaimer">{t('papers.disclaimer')}</p>
</Screen>

{#if adding}
  <NewPaperSheet onclose={() => (adding = false)} />
{:else if opened === OFFICE_ID}
  <OfficeSheet onclose={close} />
{:else if paper}
  {#key paper.id}<PaperSheet {paper} onclose={close} />{/key}
{/if}

<style>
  .add {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
    margin-bottom: 8px;
  }

  .add p,
  .disclaimer {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }

  .back {
    margin-right: 8px;
  }
</style>
