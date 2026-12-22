<script lang="ts">
  // Der Einstieg ins Budget: eine Summe, ein Vorschlag zur Aufteilung, ein Tippen macht daraus den Plan.
  import { categoryName, estimate, head, updateWedding, wedding } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatMoney, formatNumber, formatWholeMoney } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { costPerPerson } from '../../lib/model/headcount';
  import { budgetIdForStart } from '../../lib/model/ids';
  import { growsWithGuests } from '../../lib/model/shares';
  import type { CategoryRecord } from '../../lib/model/types';
  import AmountField from '../../lib/ui/AmountField.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryMark from '../../lib/ui/CategoryMark.svelte';
  import Chip from '../../lib/ui/Chip.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { showToast } from '../../lib/ui/toast.svelte';
  import Toggle from '../../lib/ui/Toggle.svelte';
  import EstimateSheet from '../guests/EstimateSheet.svelte';
  import Medal from '../settings/Medal.svelte';
  import { includedCategory, splitPlan, STARTER_AMOUNTS, starterPercents } from './starter';
  import { budgetView } from './view.svelte';

  interface Props {
    /** Alle Kategorien mit Vorschlag. */
    offered: readonly CategoryRecord[];
    /** Davon die eingeschalteten. */
    chosen: readonly CategoryRecord[];
    /** Öffnet das Formular für einen einzelnen Posten. */
    onsingle: () => void;
  }

  let { offered, chosen, onsingle }: Props = $props();

  const input = budgetView.starter;
  // Sind alle Posten wieder gelöscht, steht der schon genannte Rahmen noch im Feld.
  const known = wedding()?.budget;
  if (input.amount === null && known) Object.assign(input, known);

  let box: HTMLElement;
  let busy = $state(false);
  let estimating = $state(false);

  /** Das Betragsfeld liest seinen Wert nur beim Aufbau; die Schnellwahl baut es deshalb neu auf. */
  let filled = $state(0);

  const currency = $derived(input.currency);
  const percents = $derived(starterPercents(chosen));
  const parts = $derived(input.amount === null ? [] : splitPlan(input.amount, currency, chosen));
  const persons = $derived(head().expected);
  const each = $derived(input.amount ? costPerPerson(input.amount, persons) : undefined);
  const venue = $derived(offered.find((category) => category.tpl === 'venue'));

  function pick(choice: number): void {
    input.amount = choice;
    filled += 1;
  }

  function toggle(id: string, on: boolean): void {
    input.off = on ? input.off.filter((entry) => entry !== id) : [...input.off, id];
  }

  async function adopt(): Promise<void> {
    const { amount } = input;
    if (busy || amount === null || parts.length === 0) return;
    busy = true;
    try {
      const plan = parts;
      const before = wedding()?.budget;
      // Nur eine Schätzung ist ein Maßstab: Eine Liste, die noch wächst, machte die Anteile mit jedem Namen größer.
      const guests = estimate() && persons > 0 ? persons : undefined;
      // Der Knopf steht unten, das fertige Budget beginnt oben.
      box.closest('[data-scroll]')!.scrollTop = 0;
      // Vorhandene Kategorien bleiben dabei, wie sie sind.
      await store.createIfAbsent(
        chosen.map(({ id, tpl, order }) => ({ id, type: 'category', data: { name: '', tpl, order } })),
      );
      await updateWedding({ budget: { amount, currency } });
      // Gleichzeitig: Alle Posten stehen im selben Bild da. Ohne Titel, damit jedes Gerät den Namen der
      // Kategorie in seiner Sprache zeigt.
      const items = await Promise.all(
        plan.map((part) => {
          const includes = includedCategory(part.categoryId, plan);
          return store.create(
            'budgetItem',
            {
              title: '',
              ...part,
              currency,
              note: '',
              includes,
              ...(guests && growsWithGuests(part.categoryId, includes) && { forGuests: guests }),
            },
            budgetIdForStart(part.categoryId),
          );
        }),
      );
      // Das fertige Budget zeigt zuerst die Währung, in der geplant wurde.
      budgetView.currency = currency;
      showToast(tn('budget.starter.created', items.length), t('common.undo'), () => {
        void store.removeMany(items.map((item) => item.id));
        void updateWedding({ budget: before });
      });
    } finally {
      busy = false;
    }
  }
</script>

<div class="starter" bind:this={box}>
  {#if offered.length > 0}
    <div class="frame">
      {#key filled}
        <AmountField label={t('budget.starter.amount')} bind:amount={input.amount} bind:currency={input.currency} optional />
      {/key}
      <div class="quick" role="group" aria-label={t('budget.starter.quick')}>
        {#each STARTER_AMOUNTS[currency] as choice (choice)}
          <Chip pressed={input.amount === choice} onclick={() => pick(choice)}>{formatWholeMoney(choice, currency)}</Chip>
        {/each}
      </div>
    </div>

    <List heading={t('budget.starter.askGuests')} large>
      <ListRow
        title={persons > 0
          ? tn('budget.starter.guests', persons, { n: formatNumber(persons) })
          : t('guests.estimate.set')}
        subtitle={each === undefined
          ? t('budget.starter.guestsHint')
          : tn('budget.perPerson', persons, { amount: formatMoney(each, currency) })}
        onclick={() => (estimating = true)}
      >
        {#snippet leading()}<Medal icon="guests" />{/snippet}
      </ListRow>
    </List>

    <div class="parts">
      <List heading={t('budget.starter.split')} large>
        {#each offered as category (category.id)}
          {@const on = !input.off.includes(category.id)}
          {@const plan = parts.find((part) => part.categoryId === category.id)?.plan}
          <ListRow
            title={categoryName(category)}
            subtitle={on
              ? t('budget.percent', { percent: formatNumber(percents.get(category.id)!) })
              : t('budget.starter.off')}
          >
            {#snippet leading()}<CategoryMark {category} />{/snippet}
            {#snippet trailing()}
              {#if plan !== undefined}<span class="amount">{formatWholeMoney(plan, currency)}</span>{/if}
            {/snippet}
            {#snippet action()}
              <span class="switch">
                <Toggle label={categoryName(category)} checked={on} onchange={(next) => toggle(category.id, next)} />
              </span>
            {/snippet}
          </ListRow>
        {/each}
      </List>
      <p>{t('budget.starter.hint')}</p>
      {#if venue}<p>{t('budget.starter.hintVenue', { category: categoryName(venue) })}</p>{/if}
    </div>
  {/if}

  <div class="actions">
    {#if offered.length > 0}
      <Button variant="primary" block disabled={busy || parts.length === 0} onclick={() => void adopt()}>
        {t('budget.starter.adopt')}
      </Button>
    {/if}
    <Button block onclick={onsingle}>{t('budget.starter.single')}</Button>
  </div>
</div>

{#if estimating}<EstimateSheet onclose={() => (estimating = false)} />{/if}

<style>
  .starter {
    display: flex;
    flex-direction: column;
    gap: var(--gap-section);
  }

  .frame,
  .parts,
  .actions {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  p {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
    font-variant-numeric: tabular-nums;
  }

  .quick {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  /* Drei gleich breite Pillen: Auch neunstellige Đồng-Beträge stehen so in einer Zeile. Nur mit Anzeigezoom
     rutscht die dritte darunter, statt dass die Beträge über den Rand laufen. */
  .quick :global(.chip) {
    flex: 1 0 auto;
  }

  .quick :global(.face) {
    flex: 1;
    padding: 0 6px;
    font-size: var(--fs-caption);
    font-variant-numeric: tabular-nums;
  }

  /* Mit Anzeigezoom bleiben neben neunstelligen Beträgen nur 50 Punkte: Passt das längste Wort des Namens nicht,
     rückt der Betrag darunter, statt das Wort zu zerhacken. */
  .parts :global(.main .text) {
    min-width: min-content;
  }

  .parts :global(.main .title),
  .parts :global(.main .subtitle) {
    overflow-wrap: break-word;
  }

  .amount {
    font-weight: 600;
    color: var(--c-text);
    font-variant-numeric: tabular-nums;
  }

  /* Hebt den Überstand auf, mit dem die Zeile sonst Haken an den Rand rückt. */
  .switch {
    margin: 0 8px 0 12px;
  }

  /* Der Name steht schon in der Zeile; am Schalter braucht ihn nur die Hilfstechnik. */
  .switch :global(.toggle) {
    gap: 0;
  }

  .switch :global(.text) {
    position: absolute;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .parts :global(.row:has(input:not(:checked)) .title) {
    color: var(--c-text-muted);
  }

  .parts :global(.leading) {
    transition: opacity 200ms var(--ease);
  }

  .parts :global(.row:has(input:not(:checked)) .leading) {
    opacity: 0.4;
  }
</style>
