<script lang="ts">
  import { untrack } from 'svelte';
  import { clock } from '../../lib/clock.svelte';
  import {
    categories,
    categoryName,
    head,
    itemTitle,
    obligations,
    paidPayments,
    plannedItems,
  } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatDistance, formatMoney, formatNumber, formatRate } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { effectivePlan } from '../../lib/model/headcount';
  import type { Obligation } from '../../lib/model/instalments';
  import { budgetProgress, categoryOf, inBoth, summarizeBudget } from '../../lib/model/selectors';
  import { isShare, plannedFrom } from '../../lib/model/shares';
  import type { PaymentRecord } from '../../lib/model/types';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryMark from '../../lib/ui/CategoryMark.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { pop, push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import { derivation, obligationNote } from './amounts';
  import DayLeaf from './DayLeaf.svelte';
  import Figures from './Figures.svelte';
  import InstalmentsSheet from './InstalmentsSheet.svelte';
  import ItemSheet from './ItemSheet.svelte';
  import { isOpenShare } from './open-part';
  import PaymentSheet from './PaymentSheet.svelte';
  import { canSettle, settle } from './settle';
  import { leadCurrency } from './view.svelte';

  interface Props {
    params: { id: string };
  }

  let { params }: Props = $props();

  const item = $derived(store.get('budgetItem', params.id));
  const vendor = $derived(item?.vendorId ? store.get('vendor', item.vendorId) : undefined);
  const category = $derived(categoryOf(item?.categoryId, categories()));
  /** Mit ausgerechnetem Planbetrag; das Formular bekommt den gespeicherten Posten. */
  const planned = $derived(plannedItems().filter((entry) => entry.id === params.id));
  const line = $derived(
    summarizeBudget(planned, paidPayments(), categories(), currentRate()).groups[0]?.lines[0],
  );
  const progress = $derived.by(() => {
    const compared = line && budgetProgress(line.plan, line.actual);
    return line && isOpenShare(line.item) && compared?.over ? null : compared;
  });
  /**
   * Was noch zu zahlen ist, steht als nächster Schritt am Ende der Zeitleiste, ohne Termin zuletzt. Der noch nicht
   * verplante Teil einer Kategorie ist keine Rechnung: Ohne Frist steht er dort nicht.
   */
  const open = $derived(
    obligations()
      .filter((entry) => entry.item.id === params.id && (entry.dueDate || entry.part || !isOpenShare(entry.item)))
      .sort((a, b) => (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9')),
  );
  /** „52 × 18,00 €“, oder wie viel eines Anteils schon in anderen Posten steckt. */
  const how = $derived.by(() => {
    // Ein ganz bezahlter Anteil steht mit festem Betrag da; „52 × 18,00 €“ stimmte nach der nächsten Absage nicht mehr.
    if (!item || !line || (isShare(item) && !isOpenShare(item))) return undefined;
    const used = isShare(item) ? plannedFrom(item, store.list('budgetItem'), head(), currentRate()) : 0;
    if (used === 0) return derivation(item, head());
    return t('budget.item.planned', {
      planned: formatMoney(used, item.currency),
      share: formatMoney(effectivePlan(item, head()), item.currency),
    });
  });

  let editing = $state(false);
  let parting = $state(false);
  // `payment` fehlt beim Anlegen; `due` belegt vor, was damit beglichen wird.
  let paymentSheet = $state<{ payment?: PaymentRecord; due?: Obligation }>();

  // Wurde der Posten gelöscht oder der Anteil ganz verplant (auch auf dem anderen Gerät), gibt es hier nichts mehr
  // zu zeigen. Ein offenes Blatt bleibt dabei stehen: Die Eingabe gilt noch, solange es den Datensatz gibt.
  $effect(() => {
    if (!item || (!line && !editing && !parting && !paymentSheet)) untrack(pop);
  });

  /** Womit die Zeile beginnt: „Rest: 4.000 €“, eine Rate oder eine schon eingetragene Zahlung. */
  function amountText({ rest, currency, part, payment }: Obligation): string {
    if (payment) return formatMoney(payment.amount, payment.currency);
    if (rest === undefined) return t('common.rateMissing');
    const amount = formatMoney(rest, currency);
    return part ? amount : t('budget.quick.rest', { amount });
  }

  /** Dasselbe für den Knopf „Bezahlt“: Zwei gleich hohe Raten müssen auch vorgelesen verschieden heißen. */
  function payName(entry: Obligation): string {
    const { rest, currency, payment } = entry;
    const amount = payment ? formatMoney(payment.amount, payment.currency) : formatMoney(rest ?? 0, currency);
    return [amount, obligationNote(entry)].filter(Boolean).join(', ');
  }

  /** Die Zahlung in der anderen Währung, zu ihrem fixierten Kurs, sonst zum geltenden. */
  function converted(payment: PaymentRecord): string | undefined {
    const both = inBoth(payment.amount, payment.currency, payment.fixedRate ?? currentRate());
    const other = payment.currency === 'EUR' ? 'VND' : 'EUR';
    return both ? formatMoney(both[other], other) : undefined;
  }
</script>

{#if item && line}
  <Screen title={itemTitle(item)} onback={pop}>
    {#snippet actions()}
      <button type="button" class="icon-button" onclick={() => (editing = true)} aria-label={t('common.edit')}>
        <Icon name="edit" />
      </button>
    {/snippet}

    {#snippet hero()}
      <div class="kind">
        <CategoryMark {category} size={36} />
        <span class="facts">
          <span>{categoryName(category)}</span>
          {#if how}<span class="how">{how}</span>{/if}
        </span>
        {#if progress?.percent !== undefined}
          <span class="share">{t('budget.share', { percent: formatNumber(progress.percent) })}</span>
        {/if}
      </div>
      {#if progress}
        <!-- Rein bildlich: Anteil und Rest stehen als Text dabei. -->
        <div class="bar" class:over={progress.over} aria-hidden="true">
          <span style:transform="translateX({(progress.share - 1) * 100}%)"></span>
        </div>
      {/if}
      <div role="group" aria-label={t('budget.summary')}>
        <Figures plan={line.plan} actual={line.actual} lead={leadCurrency()} share={isOpenShare(line.item)} />
      </div>
    {/snippet}

    {#if vendor}
      <List>
        <ListRow
          title={vendor.name}
          subtitle={t('budget.item.vendor')}
          onclick={() => push('vendor', { id: vendor.id })}
        >
          {#snippet leading()}<span class="vendor"><Icon name="vendors" /></span>{/snippet}
        </ListRow>
      </List>
    {/if}
    {#if item.note}
      <p class="note">{item.note}</p>
    {/if}

    <section class="payments">
      <h2 class="type-display">{t('budget.payments')}</h2>
      {#if line.payments.length > 0 || open.length > 0}
        <ol>
          {#each line.payments as payment (payment.id)}
            {@const other = converted(payment)}
            <li>
              <DayLeaf day={payment.date} />
              <span class="node" aria-hidden="true"></span>
              <button type="button" class="entry" onclick={() => (paymentSheet = { payment })}>
                <span class="text">
                  <span class="amount">{formatMoney(payment.amount, payment.currency)}</span>
                  <span class="sub">
                    {t('budget.payment.subtitle', {
                      date: formatDay(payment.date),
                      kind: t(`budget.kind.${payment.kind}`),
                    })}
                  </span>
                  {#if payment.fixedRate !== undefined}
                    <span class="sub">{t('budget.payment.fixedRateLine', { rate: formatRate(payment.fixedRate) })}</span>
                  {/if}
                </span>
                {#if other}<span class="sub other">{other}</span>{/if}
                <span class="chevron"><Icon name="chevron" size={18} /></span>
              </button>
            </li>
          {/each}
          {#each open as entry (entry.key)}
            {@const { dueDate, payment } = entry}
            {@const late = dueDate !== undefined && dueDate < clock.today}
            {@const note = obligationNote(entry)}
            <li class="due">
              {#if dueDate}<DayLeaf day={dueDate} {late} />{:else}<span class="undated"></span>{/if}
              <span class="node" aria-hidden="true"></span>
              <button type="button" class="entry" onclick={() => (paymentSheet = payment ? { payment } : { due: entry })}>
                <span class="text">
                  <span class="amount">{amountText(entry)}</span>
                  {#if note}<span class="sub">{note}</span>{/if}
                  <span class="sub">
                    {dueDate ? t('budget.due.on', { date: formatDay(dueDate) }) : t('budget.due.noDate')}
                  </span>
                  {#if dueDate}
                    <span class="sub">
                      {#if late}<strong>{t('budget.due.overdue')}</strong>{' · '}{/if}{formatDistance(clock.today, dueDate)}
                    </span>
                  {/if}
                </span>
              </button>
              {#if canSettle(entry)}
                <span class="settle">
                  <Button small onclick={() => void settle(entry)} aria-label={t('budget.due.payItem', { title: payName(entry) })}>
                    {t('budget.due.pay')}
                  </Button>
                </span>
              {/if}
            </li>
          {/each}
        </ol>
      {:else}
        <p class="empty">{t('budget.noPayments')}</p>
      {/if}
    </section>

    <div class="actions">
      <Button variant="primary" block onclick={() => (paymentSheet = {})}>{t('budget.addPayment')}</Button>
      {#if line.item.plan > 0 && open.length > 0}
        <Button block onclick={() => (parting = true)}>{t('budget.instalments.title')}</Button>
      {/if}
    </div>
  </Screen>
{/if}

{#if item && editing}
  <ItemSheet {item} onclose={() => (editing = false)} />
{/if}
{#if line && parting}
  <InstalmentsSheet item={line.item} onclose={() => (parting = false)} />
{/if}
{#if item && paymentSheet}
  <PaymentSheet
    item={line?.item ?? { ...item, plan: 0, per: undefined, extra: undefined }}
    payment={paymentSheet.payment}
    due={paymentSheet.due}
    onclose={() => (paymentSheet = undefined)}
  />
{/if}

<style>
  .kind {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: var(--fs-small);
  }

  .facts {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }

  .how {
    color: var(--c-on-lack-muted);
    font-variant-numeric: tabular-nums;
  }

  .share {
    flex: none;
    font-weight: 600;
  }

  .bar {
    height: 12px;
    margin: 14px 0 16px;
    overflow: hidden;
    background: var(--c-lack-well);
    border: 1px solid var(--c-lack-line);
    border-radius: 999px;
  }

  .bar span {
    display: block;
    height: 100%;
    background: var(--c-gilt) url('./blattgold.webp') center / 160px;
    transition: transform 600ms var(--ease);
  }

  .bar.over span {
    background: var(--c-lantern-core);
  }

  .vendor {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--c-accent-soft);
    color: var(--c-accent);
  }

  .note {
    color: var(--c-text-muted);
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .payments {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  ol {
    list-style: none;
    margin: 0 calc(-1 * var(--bleed-right)) 0 calc(-1 * var(--bleed-left));
    padding: 0;
    background: var(--c-surface);
    border-block: 1px solid var(--c-line);
  }

  li {
    display: flex;
    align-items: stretch;
    padding-left: var(--bleed-left);
  }

  li > :global(.leaf) {
    padding-top: 15px;
  }

  /* Der goldene Faden der Zeitleiste: vom ersten bis zum letzten Knoten. */
  .node {
    position: relative;
    flex: none;
    width: 12px;
    margin: 0 12px 0 10px;
  }

  .node::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 5px;
    border-left: 2px solid var(--c-gold);
  }

  li:first-child .node::before {
    top: 28px;
  }

  li:last-child .node::before {
    bottom: calc(100% - 28px);
  }

  .node::after {
    content: '';
    position: absolute;
    top: 22px;
    left: 0;
    width: 12px;
    height: 12px;
    background: var(--c-gold);
    border-radius: 50%;
  }

  /* Noch nicht gezahlt: ein offener Ring. */
  .due .node::after {
    background: var(--c-surface);
    border: 2px solid var(--c-gold);
  }

  /* So breit wie ein Kalenderblatt: Der Faden läuft auch ohne Termin gerade weiter. */
  .undated {
    flex: none;
    width: 40px;
  }

  .settle {
    display: flex;
    align-items: center;
    padding-right: var(--bleed-right);
  }

  .due .entry {
    padding-right: 8px;
  }

  .actions {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .entry {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--gap-small);
    min-height: 64px;
    padding: 12px var(--bleed-right) 12px 0;
    background: none;
    border: 0;
    text-align: left;
    color: inherit;
  }

  li + li .entry {
    border-top: 1px solid var(--c-line);
  }

  li:has(.entry:active) {
    background: var(--c-surface-2);
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .amount {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .sub {
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
  }

  .sub strong {
    font-weight: 600;
    color: var(--c-danger);
  }

  .other {
    font-variant-numeric: tabular-nums;
  }

  .chevron {
    display: flex;
    margin-right: -4px;
  }

  .chevron :global(svg) {
    stroke: var(--c-gold);
  }

  .empty {
    color: var(--c-text-muted);
  }
</style>
