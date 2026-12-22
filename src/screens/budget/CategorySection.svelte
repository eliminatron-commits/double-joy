<script lang="ts">
  // Eine Kategorie als aufklappbare Zeile; aufgeklappt stehen darunter ihre Posten.
  import { categoryName, head, itemTitle } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatMoney } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { effectivePlan } from '../../lib/model/headcount';
  import {
    budgetProgress,
    type BudgetGroup,
    type BudgetLine,
    type BudgetProgress,
  } from '../../lib/model/selectors';
  import { isShare } from '../../lib/model/shares';
  import type { Currency } from '../../lib/model/types';
  import CategoryMark from '../../lib/ui/CategoryMark.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import Meter from '../../lib/ui/Meter.svelte';
  import { push } from '../../lib/ui/nav.svelte';
  import { derivation, planAndPaid, restText } from './amounts';
  import { isOpenShare } from './open-part';

  interface Props {
    group: BudgetGroup;
    lead: Currency;
    open: boolean;
    /** Im Lacktablett gewählt. */
    selected: boolean;
    ontoggle: () => void;
  }

  let { group, lead, open, selected, ontoggle }: Props = $props();

  const uid = $props.id();
  let section: HTMLElement;
  /** Die Bewegung beim Aufklappen antwortet auf das Tippen; schon offene Kategorien stehen einfach da. */
  let unfolding = $state(false);

  const texts = $derived(planAndPaid(group.plan, group.actual, lead));
  const progress = $derived(budgetProgress(group.plan, group.actual));

  function toggle(): void {
    unfolding = !open;
    ontoggle();
  }

  /** Holt die Kategorie in den sichtbaren Bereich, ohne mehr zu verschieben als nötig. */
  export function reveal(): void {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    section.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  }

  function subtitle(line: BudgetLine, progress: BudgetProgress | null): string {
    const { native } = line.actual;
    let { main } = planAndPaid(line.plan, line.actual, lead).paid;
    // Der Balken misst einen VND-Posten in VND. Sagt EUR wegen fixierter Kurse etwas anderes, steht
    // das Bezahlte in VND dabei – vergleichbar mit dem Plan in VND daneben.
    const measured = progress?.split && progress.rest[0]!.currency;
    if (measured && measured !== lead) main += ` (${formatMoney(native[measured], measured)})`;
    const nothing = isShare(line.item) ? t('budget.unallocated') : t('budget.nothingPaid');
    const paid = native.EUR === 0 && native.VND === 0 ? nothing : t('budget.paid', { paid: main });
    const stored = store.get('budgetItem', line.item.id);
    // Ist vom Anteil schon etwas verplant, ergibt „52 × 18 €“ den gezeigten Betrag nicht mehr.
    const how = stored && effectivePlan(stored, head()) === line.item.plan ? derivation(stored, head()) : undefined;
    return how ? `${how} · ${paid}` : paid;
  }
</script>

<section class="category" class:selected bind:this={section}>
  <h3>
    <!-- Der Name bleibt kurz (Überschriften-Rotor); Anzahl und Stand folgen als Beschreibung. -->
    <button type="button" class="head" aria-expanded={open} aria-describedby="{uid}-count {uid}-facts" onclick={toggle}>
      <CategoryMark category={group.category} />
      <span class="text">
        <span class="line">
          <span class="name">{categoryName(group.category)}</span>
          <span class="count" id="{uid}-count" aria-hidden="true">{tn('budget.items', group.lines.length)}</span>
        </span>
        <span class="facts" id="{uid}-facts" aria-hidden="true">
          {t('budget.paidOf', { paid: texts.paid.main, plan: texts.plan.main })}
          {#if progress?.over}
            <span class="over">{t('budget.overBy', { amount: restText(progress, lead).main })}</span>
          {/if}
        </span>
        {#if progress}<Meter value={progress.share} over={progress.over} />{/if}
      </span>
      <span class="fold" class:open><Icon name="down" size={18} /></span>
    </button>
  </h3>
  {#if open}
    <div class="panel" class:unfolding>
      <ul>
        {#each group.lines as line (line.item.id)}
          {@const compared = budgetProgress(line.plan, line.actual)}
          <!-- Mehr bezahlt als noch offen heißt beim Anteil nur, dass das Geld zu anderen Posten der Kategorie gehört. -->
          {@const own = isOpenShare(line.item) && compared?.over ? null : compared}
          {@const plan = planAndPaid(line.plan, line.actual, lead).plan}
          <ListRow
            title={itemTitle(line.item)}
            subtitle={subtitle(line, own)}
            onclick={() => push('budgetItem', { id: line.item.id })}
          >
            {#snippet trailing()}
              <span class="main">{plan.main}</span>
              {#if plan.sub}<span class="sub">{plan.sub}</span>{/if}
            {/snippet}
            {#snippet below()}
              {#if own}<Meter value={own.share} over={own.over} />{/if}
              {#if own?.over}<span class="over under">{t('budget.overBy', { amount: restText(own, lead).main })}</span>{/if}
            {/snippet}
          </ListRow>
        {/each}
      </ul>
    </div>
  {/if}
</section>

<style>
  .category {
    position: relative;
    /* Die Posten stehen auf der Textkante der Kategorie. */
    --indent: calc(var(--bleed-left) + 52px);
  }

  .category + :global(.category)::before {
    content: '';
    position: absolute;
    top: 0;
    left: var(--indent);
    right: 0;
    border-top: 1px solid var(--c-line);
  }

  /* Dieselbe Hervorhebung wie das gewählte Fach im Tablett. */
  .category::after {
    content: '';
    position: absolute;
    inset: 0 auto 0 0;
    width: 4px;
    background: var(--c-gold);
    opacity: 0;
    transition: opacity 220ms var(--ease);
  }

  .category.selected::after {
    opacity: 1;
  }

  h3 {
    margin: 0;
    font: inherit;
  }

  .head {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 74px;
    padding: 12px var(--bleed-right) 12px var(--bleed-left);
    background: none;
    border: 0;
    text-align: left;
    color: inherit;
  }

  .head:active {
    background: var(--c-surface-2);
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .line {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
  }

  .name {
    min-width: 0;
    font-weight: 600;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .count {
    flex: none;
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }

  .facts {
    margin-bottom: 2px;
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
    font-variant-numeric: tabular-nums;
  }

  .over {
    display: block;
    font-size: var(--fs-caption);
    font-weight: 600;
    color: var(--c-danger);
  }

  .over.under {
    margin-top: 4px;
  }

  .fold {
    display: flex;
    margin-right: -4px;
    transition: transform 260ms var(--ease);
  }

  .fold.open {
    transform: rotate(180deg);
  }

  .fold :global(svg) {
    stroke: var(--c-gold);
  }

  .panel {
    display: grid;
    grid-template-rows: 1fr;
  }

  .panel.unfolding {
    animation: unfold 280ms var(--ease);
  }

  @keyframes unfold {
    from {
      grid-template-rows: 0fr;
      opacity: 0;
    }
  }

  ul {
    --bleed-left: var(--indent);
    min-height: 0;
    overflow: hidden;
    list-style: none;
    margin: 0;
    padding: 0 0 6px;
  }

  .main {
    font-weight: 600;
    color: var(--c-text);
    font-variant-numeric: tabular-nums;
  }

  .sub {
    font-size: var(--fs-caption);
    font-variant-numeric: tabular-nums;
  }
</style>
