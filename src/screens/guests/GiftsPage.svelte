<script lang="ts">
  import { store } from '../../lib/db/store.svelte';
  import { formatMoney } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t, tn } from '../../lib/i18n/index.svelte';
  import { giftsOf, sortGuests, sumGifts, totalsFromNative } from '../../lib/model/selectors';
  import { CURRENCIES, type Side } from '../../lib/model/types';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import Avatar from '../../lib/ui/Avatar.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import EmptyStage from '../../lib/ui/EmptyStage.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { pop } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import { guestsWithoutGift } from './gift-logic';
  import GiftEnvelope from './GiftEnvelope.svelte';
  import GiftSheet from './GiftSheet.svelte';
  import { sideLabel, sideTone } from './labels';
  import SideMarker from './seating/SideMarker.svelte';

  const SIDES: readonly Side[] = ['bride', 'groom', 'both'];
  /** Mehr Umschläge zeigt der Fächer im Kopf nicht. */
  const FAN = 5;

  /** undefined = Formular zu; ohne `gift` ein neues Geschenk, auf Wunsch schon für einen Gast. */
  let sheet = $state<{ gift?: string; guest?: string } | undefined>();
  let showWithout = $state(false);

  const guests = $derived(store.list('guest'));
  const gifts = $derived(store.list('gift'));
  const locale = $derived(INTL_LOCALE[i18n.locale]);
  const sums = $derived(sumGifts(gifts, guests));
  const totals = $derived(totalsFromNative(sums.total, currentRate()));
  // Geschenke ohne bestehenden Gast zählen nirgends (auch nicht in der Liste).
  const rows = $derived(sortGuests(guests, locale).flatMap((guest) => giftsOf(guest.id, gifts).map((gift) => ({ gift, guest }))));
  const without = $derived(guestsWithoutGift(guests, gifts, locale));
  // Sind nur Đồng gezählt, ist der Euro-Betrag die Umrechnung: Groß und ohne „≈“ steht, was gezählt wurde.
  const order = $derived(totals.native.EUR === 0 && totals.native.VND > 0 ? [...CURRENCIES].reverse() : CURRENCIES);
  /** Mit Kurs die Gesamtsumme in beiden Währungen, sonst die Summen, wie sie eingegeben sind. */
  const figures = $derived(
    order.filter((currency) => totals.total || totals.native[currency] > 0).map((currency) => ({
      currency,
      text: formatMoney((totals.total ?? totals.native)[currency], currency),
    })),
  );

  /** Jede Zeile nennt die Seite des Gasts, dazu die Notiz – so sind alle Zeilen gleich aufgebaut. */
  function subtitle(side: Side, note: string): string {
    return [sideLabel(side), note.trim()].filter((part) => part !== '').join(' · ');
  }
</script>

{#snippet sum()}
  <div class="sum">
    <div class="figures">
      {#each figures as figure, index (figure.currency)}
        <!-- Mit Kurs ist die zweite Zahl dieselbe Summe noch einmal; zwei große läsen sich wie zwei Beträge. -->
        {#if totals.total && index > 0}
          <p class="about">{t('gifts.about', { amount: figure.text })}</p>
        {:else}
          <p class="figure {figure.currency}">{figure.text}</p>
        {/if}
      {/each}
      {#if totals.total}<p class="converted">{t('gifts.converted')}</p>{/if}
      <p class="envelopes">{tn('gifts.envelopes', sums.count)}</p>
    </div>
    <div class="fan" aria-hidden="true">
      {#each { length: Math.min(FAN, sums.count) }, index (index)}
        <span style:--turn="{(index - (Math.min(FAN, sums.count) - 1) / 2) * 13}deg"><GiftEnvelope /></span>
      {/each}
    </div>
  </div>
{/snippet}

<!-- Auch ohne Gästeliste: Das Formular legt den Gast beim Zählen an. -->
{#snippet emptyHero()}
  <EmptyStage title={t('gifts.emptyTitle')} text={t('gifts.emptyText')} hills>
    {#snippet art()}
      <div class="fan large">
        {#each { length: FAN }, index (index)}
          <span style:--turn="{(index - (FAN - 1) / 2) * 14}deg"><GiftEnvelope /></span>
        {/each}
      </div>
    {/snippet}
    <Button variant="primary" onclick={() => (sheet = {})}>{t('common.add')}</Button>
  </EmptyStage>
{/snippet}

<Screen title={t('gifts.title')} onback={pop} hero={rows.length > 0 ? sum : emptyHero} full={rows.length === 0}>
  {#snippet actions()}
    <button class="icon-button" type="button" aria-label={t('gifts.add')} onclick={() => (sheet = {})}>
      <Icon name="plus" />
    </button>
  {/snippet}

  {#if rows.length > 0}
    <section class="sides">
      <h2 class="type-display">{t('gifts.bySide')}</h2>
      <div class="scroller">
        <table>
          <caption>{t('gifts.summary')}</caption>
          <thead>
            <tr>
              <th scope="col"><span class="visually-hidden">{t('gifts.sideColumn')}</span></th>
              {#each CURRENCIES as currency (currency)}
                <th scope="col" class="num">{currency}</th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each SIDES as side (side)}
              <tr>
                <th scope="row"><span class="side"><SideMarker {side} />{sideLabel(side)}</span></th>
                {#each CURRENCIES as currency (currency)}
                  {@const amount = sums.bySide[side][currency]}
                  <!-- Leere Felder zeigen einen Strich: Das Auge soll auf den Beträgen landen, die es gibt. -->
                  <td class="num" class:zero={amount === 0}>
                    {#if amount === 0}
                      <span aria-hidden="true">–</span><span class="visually-hidden">{formatMoney(0, currency)}</span>
                    {:else}
                      {formatMoney(amount, currency)}
                    {/if}
                  </td>
                {/each}
              </tr>
            {/each}
            <tr class="total">
              <th scope="row">{t('gifts.total')}</th>
              {#each CURRENCIES as currency (currency)}
                <td class="num">{formatMoney(sums.total[currency], currency)}</td>
              {/each}
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div class="section">
      <List large heading={t('gifts.list')}>
        {#each rows as { gift, guest } (gift.id)}
          <ListRow title={guest.name} subtitle={subtitle(guest.side, gift.note)} onclick={() => (sheet = { gift: gift.id })}>
            {#snippet leading()}<span class="envelope"><GiftEnvelope /></span>{/snippet}
            {#snippet trailing()}<span class="amount">{formatMoney(gift.amount, gift.currency)}</span>{/snippet}
          </ListRow>
        {/each}
      </List>
    </div>

    {#if without.length > 0}
      <div class="section">
        <button type="button" class="disclosure" aria-expanded={showWithout} onclick={() => (showWithout = !showWithout)}>
          <span class="label">{tn('gifts.without', without.length)}</span>
          <span class="arrow" class:open={showWithout}><Icon name="down" size={20} /></span>
        </button>
        {#if showWithout}
          <List>
            {#each without as guest (guest.id)}
              <ListRow title={guest.name} subtitle={sideLabel(guest.side)} chevron={false} onclick={() => (sheet = { guest: guest.id })}>
                {#snippet leading()}<Avatar name={guest.name} tone={sideTone(guest.side)} />{/snippet}
                {#snippet trailing()}
                  <span class="plus"><Icon name="plus" size={20} /></span>
                  <span class="visually-hidden">{t('gifts.add')}</span>
                {/snippet}
              </ListRow>
            {/each}
          </List>
        {/if}
      </div>
    {/if}
  {/if}
</Screen>

{#if sheet}
  {#key sheet}
    <GiftSheet giftId={sheet.gift} forGuest={sheet.guest} onclose={() => (sheet = undefined)} />
  {/key}
{/if}

<style>
  .sum {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .figures {
    min-width: 0;
  }

  /* Bewusst nicht in der Schmuckschrift: Ihr fehlt das Zeichen ₫. */
  .figure {
    font-size: 1.5rem;
    line-height: 1.25;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--c-gilt);
    overflow-wrap: anywhere;
  }

  /* Đồng-Beträge haben mehr Stellen und müssen neben dem Fächer in eine Zeile passen. */
  .figure.EUR {
    font-size: 1.875rem;
    line-height: 1.15;
  }

  .about {
    font-size: var(--fs-body);
    font-variant-numeric: tabular-nums;
    color: var(--c-on-lack-muted);
    overflow-wrap: anywhere;
  }

  .envelopes {
    margin-top: 8px;
    font-weight: 600;
  }

  .converted {
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
  }

  /* Der Fächer: so viele Umschläge, wie eingetragen sind, höchstens fünf. */
  .fan {
    position: relative;
    flex: none;
    width: 124px;
    height: 104px;
  }

  .fan span {
    position: absolute;
    left: calc(50% - 28px);
    bottom: 6px;
    width: 56px;
    transform: rotate(var(--turn));
    transform-origin: 50% 118%;
  }

  .fan.large {
    width: 250px;
    height: 196px;
    margin-bottom: 14px;
  }

  .fan.large span {
    left: calc(50% - 53px);
    width: 106px;
  }

  .sides,
  .section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .section {
    margin-top: 12px;
  }

  .scroller {
    overflow-x: auto;
  }

  table {
    width: 100%;
    border-collapse: collapse;
  }

  caption {
    padding-bottom: 6px;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-align: left;
  }

  th,
  td {
    padding: 9px 0 9px 10px;
    border-top: 1px solid var(--c-line);
    font-size: var(--fs-small);
    font-weight: 400;
    text-align: left;
    white-space: nowrap;
  }

  th:first-child {
    padding-left: 0;
  }

  thead th {
    border-top: 0;
    padding-block: 4px;
    color: var(--c-text-muted);
  }

  .side {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .zero {
    color: var(--c-text-muted);
  }

  /* Die Schlusszeile trägt das Ergebnis. */
  .total th,
  .total td {
    border-top: 2px solid var(--c-gold);
    font-size: var(--fs-body);
    font-weight: 600;
  }

  .envelope {
    width: 31px;
    margin-left: 4px;
  }

  .amount {
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--c-text);
    font-variant-numeric: tabular-nums;
  }

  .disclosure {
    width: 100%;
    min-height: var(--tap);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 0;
    background: none;
    border: 0;
    color: inherit;
    font-weight: 600;
    text-align: left;
  }

  .arrow {
    display: flex;
    transition: transform 240ms var(--ease);
  }

  .arrow.open {
    transform: rotate(180deg);
  }

  .arrow :global(svg) {
    stroke: var(--c-gold);
  }

  .plus {
    display: flex;
    color: var(--c-accent);
  }
</style>
