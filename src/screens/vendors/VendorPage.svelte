<script lang="ts">
  import { untrack } from 'svelte';
  import { clock } from '../../lib/clock.svelte';
  import { categoryName, eventTitle, wedding } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay, formatMoney } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t } from '../../lib/i18n/index.svelte';
  import { samePlace } from '../../lib/model/places';
  import { eventDay, sortEvents } from '../../lib/model/program';
  import { categoryOf, mailLink, mapLink, offersOf, phoneLink, statusOf, zaloLink } from '../../lib/model/selectors';
  import type { VendorStatus } from '../../lib/model/types';
  import { currentRate } from '../../lib/rates/rates.svelte';
  import Badge from '../../lib/ui/Badge.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import CategoryMark from '../../lib/ui/CategoryMark.svelte';
  import Icon, { type IconName } from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import { pop } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import EventSheet from '../program/EventSheet.svelte';
  import { announceBooked, announceUnbooked, booking, createBudgetItem } from './booking.svelte';
  import BookingPath from './BookingPath.svelte';
  import InquirySheet from './InquirySheet.svelte';
  import OfferSheet from './OfferSheet.svelte';
  import Price from './Price.svelte';
  import Stars from './Stars.svelte';
  import { cheapest } from './vendor-logic';
  import VendorBudget from './VendorBudget.svelte';
  import VendorSheet from './VendorSheet.svelte';

  interface Props {
    params: { id: string };
  }

  let { params }: Props = $props();

  const vendor = $derived(store.get('vendor', params.id));
  const category = $derived(categoryOf(vendor?.categoryId, store.list('category')));
  const offers = $derived(offersOf(params.id, store.list('offer'), INTL_LOCALE[i18n.locale]));
  const best = $derived(offers.length > 1 ? cheapest(offers, currentRate()) : []);

  const station = $derived(vendor && statusOf(vendor, offers));
  /** Eingetragen wird erst, wo es etwas zu buchen gibt – bei „Idee“ ohne Angebot käme der Knopf zu früh. */
  const bookable = $derived(station === 'offer');
  const inquirable = $derived(vendor?.status !== 'booked' && vendor?.status !== 'cancelled');
  /** Bis zum ersten Angebot ist die Anfrage der nächste Schritt; danach tritt sie zurück. */
  const inquireFirst = $derived(offers.length === 0 && !bookable);
  /** Schon Gebuchte im selben Bereich. Nur ein Hinweis: Mehrere Buchungen je Kategorie sind erlaubt. */
  const rivals = $derived(
    category && vendor?.status !== 'booked'
      ? store
          .list('vendor')
          .filter((entry) => entry.id !== params.id && entry.categoryId === category.id && entry.status === 'booked')
          .map((entry) => entry.name)
      : [],
  );

  /**
   * Kommende Termine dieses Dienstleisters; Programmpunkte des Fests gehören nicht dazu. Wer hier
   * angelegt wurde, bleibt hier, auch mit anderem Treffpunkt; alle übrigen zählen über den Ort.
   */
  const appointments = $derived.by(() => {
    const here = store
      .list('event')
      .filter(
        (event) =>
          event.appointment &&
          // Ein gelöschter Dienstleister hält seinen Termin nicht fest: Dann zählt wieder der Ort.
          (store.get('vendor', event.vendorId)
            ? event.vendorId === params.id
            : samePlace(event.place, vendor?.name ?? '')),
      );
    return sortEvents(here, wedding()).flatMap((event) => {
      const day = eventDay(event, wedding());
      return day && day >= clock.today ? [{ event, day }] : [];
    });
  });

  let editing = $state(false);
  let inquiring = $state(false);
  /** undefined = Formular zu; { id: undefined } = neuer Termin. */
  let appointmentSheet = $state<{ id: string | undefined }>();
  /** undefined = Formular zu; { id: undefined } = neues Angebot. */
  let offerSheet = $state<{ id: string | undefined }>();

  // Wurde der Dienstleister gelöscht (auch auf dem anderen Gerät), gibt es hier nichts mehr zu zeigen.
  $effect(() => {
    if (!vendor) untrack(pop);
  });

  /** Zum Antippen; undefined, wo nichts (oder keine Nummer bzw. Adresse) eingetragen ist. */
  const links = $derived.by(() => {
    if (!vendor) return [];
    const all: { icon: IconName | 'zalo'; label: string; href: string | undefined }[] = [
      { icon: 'phone', label: t('vendors.call'), href: phoneLink(vendor.phone) },
      { icon: 'zalo', label: t('vendors.zalo'), href: zaloLink(vendor.zalo) },
      { icon: 'mail', label: t('vendors.email'), href: mailLink(vendor.email) },
      { icon: 'map', label: t('vendors.map'), href: mapLink(vendor) },
    ];
    return all.filter((link) => link.href);
  });
  const details = $derived(
    (['phone', 'zalo', 'email', 'address'] as const)
      .map((key) => ({ label: t(`vendors.${key}`), value: vendor?.[key].trim() ?? '' }))
      .filter((detail) => detail.value !== ''),
  );

  async function setStatus(status: VendorStatus): Promise<void> {
    // Gegen den angezeigten Stand: Ein Tipp auf die markierte Station schreibt nichts.
    if (!vendor || station === status) return;
    const { id, status: before } = vendor;
    await store.update('vendor', id, { status });
    if (status === 'booked') announceBooked(id);
    else if (before === 'booked') announceUnbooked(id);
  }
</script>

{#if vendor}
  <Screen title={vendor.name} onback={pop}>
    {#snippet actions()}
      <button type="button" class="icon-button" aria-label={t('common.edit')} onclick={() => (editing = true)}>
        <Icon name="edit" />
      </button>
    {/snippet}

    {#snippet hero()}
      <div class="kind">
        <CategoryMark {category} />
        <span class="category">
          {categoryName(category)}
          {#if rivals.length > 0}
            <span class="rivals">{t('vendors.alreadyBooked', { name: rivals.join(', ') })}</span>
          {/if}
        </span>
        {#if vendor.rating}<Stars rating={vendor.rating} size={18} />{/if}
      </div>
      <BookingPath
        label={t('vendors.statusLabel')}
        value={station}
        offered={offers.length > 0}
        onselect={(status) => void setStatus(status)}
      />
    {/snippet}

    {#if links.length > 0}
      <div class="contacts">
        {#each links as link (link.icon)}
          <a href={link.href} target="_blank" rel="noopener noreferrer">
            <span class="disc">
              {#if link.icon === 'zalo'}
                <!-- Sprechblase mit Z, im Stil der übrigen Symbole. -->
                <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path
                    d="M12 4.5c-4.7 0-8.5 3-8.5 6.9 0 2.2 1.2 4.1 3.1 5.4L6 20l3.6-1.9c.8.1 1.6.2 2.4.2 4.7 0 8.5-3 8.5-6.9S16.7 4.5 12 4.5ZM9.7 9h4.6l-4.6 5h4.6"
                  />
                </svg>
              {:else}
                <Icon name={link.icon} />
              {/if}
            </span>
            <span>{link.label}</span>
          </a>
        {/each}
      </div>
    {/if}

    <section class="block">
      <h2 class="type-display">{t('vendors.offers')}</h2>
      {#if offers.length > 0}
        <ul class="offers">
          {#each offers as offer (offer.id)}
            <li>
              <button type="button" class="offer" onclick={() => (offerSheet = { id: offer.id })}>
                <span class="head">
                  <span class="title">{offer.title}</span>
                  {#if best.includes(offer)}<Badge label={t('vendors.cheapest')} tone="ok" />{/if}
                </span>
                <Price {offer} large />
                {#if offer.values.length > 0}
                  <span class="facts">
                    {#each offer.values as fact, index (index)}
                      <span class="fact">
                        <span class="label">{fact.label}</span>
                        <span class="value">{fact.value.trim() || t('vendors.noValue')}</span>
                      </span>
                    {/each}
                  </span>
                {/if}
                {#if offer.note.trim() !== ''}<span class="remark">{offer.note}</span>{/if}
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="empty">{t('vendors.noOffers')}</p>
      {/if}
      {#if bookable}
        <Button variant="primary" block onclick={() => void setStatus('booked')}>{t('vendors.book')}</Button>
      {/if}
      {#if inquirable && inquireFirst}
        <Button variant="primary" block onclick={() => (inquiring = true)}>{t('vendors.inquiry.write')}</Button>
      {/if}
      <Button block onclick={() => (offerSheet = { id: undefined })}>{t('vendors.addOffer')}</Button>
      {#if inquirable && !inquireFirst}
        <Button block onclick={() => (inquiring = true)}>{t('vendors.inquiry.write')}</Button>
      {/if}
    </section>

    {#if vendor.status === 'booked'}<VendorBudget vendorId={vendor.id} />{/if}

    <section class="block">
      <h2 class="type-display">{t('vendors.appointments')}</h2>
      {#if appointments.length > 0}
        <List>
          {#each appointments as { event, day } (event.id)}
            <ListRow
              title={eventTitle(event)}
              subtitle={[formatDay(day), event.start].filter(Boolean).join(' · ')}
              onclick={() => (appointmentSheet = { id: event.id })}
            />
          {/each}
        </List>
      {/if}
      <Button block onclick={() => (appointmentSheet = { id: undefined })}>{t('vendors.addAppointment')}</Button>
    </section>

    {#if vendor.notes.trim() !== ''}
      <section class="block">
        <h2 class="type-display">{t('vendors.notes')}</h2>
        <p class="notes">{vendor.notes}</p>
      </section>
    {/if}

    {#if details.length > 0}
      <section class="block">
        <h2 class="type-display">{t('vendors.contact')}</h2>
        <dl>
          {#each details as detail (detail.label)}
            <div>
              <dt>{detail.label}</dt>
              <dd>{detail.value}</dd>
            </div>
          {/each}
        </dl>
      </section>
    {/if}
  </Screen>

  {#if editing}
    <VendorSheet vendorId={vendor.id} onclose={() => (editing = false)} />
  {/if}
  {#if inquiring}
    <InquirySheet vendorId={vendor.id} onclose={() => (inquiring = false)} />
  {/if}
  {#if offerSheet}
    {#key offerSheet.id}
      <OfferSheet vendorId={vendor.id} offerId={offerSheet.id} onclose={() => (offerSheet = undefined)} />
    {/key}
  {/if}
  {#if appointmentSheet}
    <EventSheet
      eventId={appointmentSheet.id}
      appointment
      place={vendor.name}
      vendorId={vendor.id}
      onclose={() => (appointmentSheet = undefined)}
    />
  {/if}
  {#if booking.picking === vendor.id}
    <Sheet open title={t('vendors.budget.create')} onclose={() => (booking.picking = undefined)}>
      <p class="empty">{t('vendors.budget.pickText')}</p>
      <List>
        {#each offers as offer (offer.id)}
          <ListRow
            title={offer.title}
            subtitle={formatMoney(offer.price, offer.currency)}
            onclick={() => void createBudgetItem(params.id, offer)}
          />
        {/each}
        <ListRow title={t('vendors.budget.noAmount')} onclick={() => void createBudgetItem(params.id, undefined)} />
      </List>
    </Sheet>
  {/if}
{/if}

<style>
  .kind {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 14px;
  }

  .category {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .rivals {
    display: block;
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
  }

  .contacts {
    display: flex;
    justify-content: space-evenly;
    gap: 6px;
  }

  .contacts a {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    min-width: 64px;
    color: inherit;
    font-size: var(--fs-small);
    text-align: center;
    text-decoration: none;
    transition: transform 160ms var(--ease);
  }

  .contacts a:active {
    transform: scale(0.94);
  }

  .disc {
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: var(--c-accent);
    /* Feine Goldlinie im roten Lack, wie beim Hauptknopf. */
    box-shadow:
      inset 0 0 0 3px var(--c-accent),
      inset 0 0 0 4px var(--c-lack-line);
    color: var(--c-on-accent);
  }

  .disc svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 12px;
  }

  .offers {
    list-style: none;
    margin: 0 calc(-1 * var(--bleed-right)) 0 calc(-1 * var(--bleed-left));
    padding: 0;
    background: var(--c-surface);
    border-block: 1px solid var(--c-line);
  }

  .offers li + li {
    border-top: 1px solid var(--c-line);
  }

  .offer {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
    width: 100%;
    padding: 18px var(--bleed-right) 18px var(--bleed-left);
    background: none;
    border: 0;
    color: inherit;
    text-align: left;
  }

  .offer:active {
    background: var(--c-surface-2);
  }

  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px 12px;
  }

  .title {
    min-width: 0;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .facts {
    display: flex;
    flex-direction: column;
    margin-top: 6px;
    font-size: var(--fs-small);
  }

  .fact {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 7px 0;
    border-top: 1px solid var(--c-line);
  }

  .label {
    flex: 0 1 45%;
    min-width: 0;
    color: var(--c-text-muted);
    overflow-wrap: anywhere;
  }

  .value {
    flex: 0 1 auto;
    min-width: 0;
    text-align: right;
    overflow-wrap: anywhere;
  }

  .remark {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .notes {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .empty {
    color: var(--c-text-muted);
  }

  dl {
    margin: 0;
  }

  dl div {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 10px 0;
    border-top: 1px solid var(--c-line);
  }

  dt {
    flex: none;
    color: var(--c-text-muted);
  }

  dd {
    min-width: 0;
    margin: 0;
    text-align: right;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
</style>
