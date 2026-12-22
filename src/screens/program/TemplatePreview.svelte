<script lang="ts">
  // Was die Vorlage mitbringt, Tag für Tag – damit niemand blind auf „Vorlage laden“ tippt.
  import { wedding } from '../../lib/data.svelte';
  import { formatDayHeading } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { addDays } from '../../lib/model/dates';
  import { PROGRAM_TEMPLATE } from '../../lib/template/program';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { offsetLabel } from './labels';
  import ProgramSymbol from './ProgramSymbol.svelte';
  import { SYMBOL_OF } from './symbols';

  /** So viele Namen nennt eine Zeile; der Hochzeitstag hat sechzehn. */
  const NAMED = 4;

  const days = [...new Set(PROGRAM_TEMPLATE.map((entry) => entry.offsetDays))].map((offset) => {
    const entries = PROGRAM_TEMPLATE.filter((entry) => entry.offsetDays === offset);
    // Der Hochzeitstag beginnt mit Frisur und Make-up; sein Zeichen ist die Teezeremonie.
    return { offset, entries, symbol: SYMBOL_OF[offset === 0 ? 'tea' : entries[0]!.key] };
  });

  function names(entries: (typeof days)[number]['entries']): string {
    // Ein einzelner verschwiegener Punkt lohnt den Zusatz nicht.
    const shown = entries.length > NAMED + 1 ? entries.slice(0, NAMED) : entries;
    const text = shown.map((entry) => t(`program.events.${entry.key}.title`)).join(', ');
    return shown === entries ? text : tn('program.preview.more', entries.length - shown.length, { names: text });
  }

  function heading(offset: number): string {
    const date = wedding()?.date;
    return date ? formatDayHeading(addDays(date, offset)) : offsetLabel(offset);
  }
</script>

<section>
  <h2 class="type-display">{t('program.preview.title')}</h2>
  <List>
    {#each days as { offset, entries, symbol } (offset)}
      <ListRow title={heading(offset)} subtitle={names(entries)}>
        {#snippet leading()}<span class="disc"><ProgramSymbol name={symbol} /></span>{/snippet}
      </ListRow>
    {/each}
  </List>
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .disc {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--c-lack);
    box-shadow:
      inset 0 0 0 2px var(--c-lack),
      inset 0 0 0 3px var(--c-gold);
    color: var(--c-gilt);
  }
</style>
