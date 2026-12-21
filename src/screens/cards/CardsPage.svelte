<script lang="ts">
  import { untrack } from 'svelte';
  import {
    CARD_LANGUAGES,
    cardFileName,
    cardText,
    COMPANY,
    MOTIFS,
    OCCASIONS,
    suggestCompany,
    suggestLanguage,
    type CardLanguage,
    type Company,
    type Motif,
    type Occasion,
  } from '../../lib/cards/card';
  import { cardFile, renderCard } from '../../lib/cards/render';
  import { clock } from '../../lib/clock.svelte';
  import { eventTitle, updateWedding, wedding } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import ShareButton from '../../lib/export/ShareButton.svelte';
  import { formatDay } from '../../lib/i18n/format';
  import { i18n, INTL_LOCALE, t, tn } from '../../lib/i18n/index.svelte';
  import { eventDay, sortEvents } from '../../lib/model/program';
  import { sortGuests } from '../../lib/model/selectors';
  import type { Day } from '../../lib/model/types';
  import Avatar from '../../lib/ui/Avatar.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Chip from '../../lib/ui/Chip.svelte';
  import DateField from '../../lib/ui/DateField.svelte';
  import { pop, push } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import { showToast } from '../../lib/ui/toast.svelte';
  import { sideTone } from '../guests/labels';
  import WeddingSheet from '../settings/WeddingSheet.svelte';
  import GuestPicker from './GuestPicker.svelte';
  import { withoutInvitation } from './invite-queue';

  interface Props {
    params?: { guest?: string };
  }

  let { params }: Props = $props();

  let motif = $state<Motif>('bay');
  let occasion = $state<Occasion>('invite');
  let guestId = $state(untrack(() => params?.guest));
  /** Selbst gewählte Sprache gilt für alle weiteren Karten; vorher schlägt der Gast sie vor. */
  let ownLanguage = $state<CardLanguage>();
  let ownCompany = $state<Company>();
  /** undefined = Vorschlag, null = bewusst ohne Uhrzeit. */
  let ownEvent = $state<string | null>();
  let choosing = $state(false);
  let editing = $state(false);

  const guests = $derived(sortGuests(store.list('guest'), INTL_LOCALE[i18n.locale]));
  const guest = $derived(store.get('guest', guestId));
  const language = $derived(ownLanguage ?? suggestLanguage(guest));
  const company = $derived(ownCompany ?? (guest ? suggestCompany(guest) : 'alone'));

  /** Geladen wird zu Punkten des Hochzeitstags mit Uhrzeit. */
  const events = $derived(
    wedding()?.date
      ? sortEvents(store.list('event'), wedding()).filter((event) => event.start && eventDay(event, wedding()) === wedding()!.date)
      : [],
  );
  const event = $derived.by(() => {
    if (ownEvent === null) return undefined;
    return (
      events.find((entry) => entry.id === ownEvent) ??
      events.find((entry) => entry.tpl === 'guestWelcome') ??
      events.find((entry) => entry.tpl === 'banquet') ??
      events[0]
    );
  });

  const text = $derived(
    cardText({
      occasion,
      language,
      names: [wedding()?.nameA ?? '', wedding()?.nameB ?? ''],
      date: wedding()?.date,
      place: wedding()?.place,
      event,
      guest: guest ? { name: guest.name, company } : undefined,
      replyBy: wedding()?.replyBy,
    }),
  );
  const complete = $derived(text.names.length === 2 && wedding()?.date !== undefined);
  const spoken = $derived(
    [text.intro.main, text.guest, text.lead.main, text.names.join(' & '), text.date?.main, text.when?.main, text.place]
      .filter(Boolean)
      .join(', '),
  );

  const waiting = $derived(withoutInvitation(guests));
  const next = $derived(withoutInvitation(guests, guestId)[0]);

  const canvases = $state<Partial<Record<Motif, HTMLCanvasElement>>>({});
  let rail = $state<HTMLElement>();

  // Die sichtbare Karte zuerst, die Nachbarn danach: So steht das Bild sofort.
  $effect(() => {
    const content = text;
    const order = untrack(() => [motif, ...MOTIFS.filter((entry) => entry !== motif)]);
    let live = true;
    void (async () => {
      for (const entry of order) {
        const canvas = canvases[entry];
        if (canvas) await renderCard(canvas, entry, content, () => live);
        if (!live) return;
      }
    })();
    return () => (live = false);
  });

  function onscroll(): void {
    if (!rail) return;
    const middle = rail.scrollLeft + rail.clientWidth / 2;
    const slots = [...rail.children] as HTMLElement[];
    const distance = (slot: HTMLElement) => Math.abs(slot.offsetLeft + slot.offsetWidth / 2 - middle);
    const nearest = slots.reduce((best, slot) => (distance(slot) < distance(best) ? slot : best));
    motif = MOTIFS[slots.indexOf(nearest)]!;
  }

  function show(entry: Motif): void {
    const slot = rail?.children[MOTIFS.indexOf(entry)] as HTMLElement | undefined;
    if (!rail || !slot) return;
    motif = entry;
    rail.scrollTo?.({ left: slot.offsetLeft + slot.offsetWidth / 2 - rail.clientWidth / 2, behavior: 'smooth' });
  }

  function choose(id: string | undefined): void {
    guestId = id;
    ownCompany = undefined;
  }

  /** Vermerkt die Einladung; erst danach rückt der nächste Gast nach. */
  async function sent(): Promise<void> {
    if (!guest || occasion !== 'invite') return;
    const { id, name, invited: before } = guest;
    await store.update('guest', id, { invited: clock.today });
    showToast(t('cards.marked', { name }), t('common.undo'), () => void store.update('guest', id, { invited: before }));
  }
</script>

<Screen title={t('cards.title')} onback={pop}>
  {#snippet hero()}
    <div class="rail" bind:this={rail} {onscroll}>
      {#each MOTIFS as entry (entry)}
        <div class="slot" role="img" aria-label={t('cards.preview', { text: spoken })} aria-hidden={entry !== motif}>
          <canvas bind:this={canvases[entry]} width="1080" height="1512"></canvas>
        </div>
      {/each}
    </div>
    <div class="motifs" role="group" aria-label={t('cards.title')}>
      {#each MOTIFS as entry (entry)}
        <button type="button" aria-pressed={entry === motif} onclick={() => show(entry)}>{t(`cards.motifs.${entry}`)}</button>
      {/each}
    </div>
  {/snippet}

  <ShareButton
    variant="primary"
    label={guest ? t('cards.shareFor', { name: guest.name }) : t('cards.share')}
    make={() => cardFile(motif, text, cardFileName(t('cards.file'), guest?.name))}
    ondone={() => void sent()}
  />

  {#if !complete}
    <div class="missing">
      <p>{t('cards.missing')}</p>
      <Button small onclick={() => (editing = true)}>{t('cards.details')}</Button>
    </div>
  {/if}

  <Segmented
    showLabel
    label={t('cards.occasion.label')}
    options={OCCASIONS.map((value) => ({ value, label: t(`cards.occasion.${value}`) }))}
    bind:value={occasion}
  />

  <div class="block">
    <h2>{t('cards.guest.label')}</h2>
    <button type="button" class="guest" onclick={() => (choosing = true)}>
      {#if guest}
        <Avatar name={guest.name} tone={sideTone(guest.side)} size={48} />
        <span class="who">
          <span class="name">{guest.name}</span>
          <span class="muted">
            {guest.invited ? t('cards.guest.invited', { date: formatDay(guest.invited) }) : t('cards.guest.change')}
          </span>
        </span>
      {:else}
        <span class="who">
          <span class="name">{t('cards.guest.choose')}</span>
          <span class="muted">{t('cards.guest.everyone')}</span>
        </span>
      {/if}
    </button>
    {#if guest}
      <Segmented
        label={t('cards.guest.company')}
        options={COMPANY.map((value) => ({ value, label: t(`cards.guest.companyOptions.${value}`) }))}
        bind:value={() => company, (value) => (ownCompany = value)}
      />
    {/if}
    {#if occasion === 'invite' && guests.length > 0}
      <p class="muted">
        {waiting.length > 0 ? tn('cards.guest.remaining', waiting.length) : t('cards.guest.allDone')}
      </p>
      {#if next}
        <div><Button small onclick={() => choose(next.id)}>{t('cards.guest.next', { name: next.name })}</Button></div>
      {/if}
    {/if}
  </div>

  <Segmented
    showLabel
    label={t('cards.language.label')}
    options={CARD_LANGUAGES.map((value) => ({ value, label: t(`cards.language.${value}`) }))}
    bind:value={() => language, (value) => (ownLanguage = value)}
  />

  {#if occasion === 'invite'}
    <div class="block">
      <h2>{t('cards.event.label')}</h2>
      {#if events.length > 0}
        <div class="chips">
          {#each events as entry (entry.id)}
            <Chip pressed={entry.id === event?.id} onclick={() => (ownEvent = entry.id)}>{eventTitle(entry)}, {entry.start}</Chip>
          {/each}
          <Chip pressed={!event} onclick={() => (ownEvent = null)}>{t('cards.event.none')}</Chip>
        </div>
        <p class="muted">{t('cards.event.hint')}</p>
      {:else}
        <p class="muted">{t('cards.event.empty')}</p>
        <div><Button small onclick={() => push('program')}>{t('cards.event.toProgram')}</Button></div>
      {/if}
    </div>
    <DateField
      label={t('cards.replyBy')}
      bind:value={() => wedding()?.replyBy, (value: Day | undefined) => void updateWedding({ replyBy: value })}
    />
  {/if}

  {#if complete}
    <div><Button variant="plain" onclick={() => (editing = true)}>{t('cards.details')}</Button></div>
  {/if}
  <p class="muted">{t('cards.hint')}</p>
</Screen>

{#if choosing}
  <GuestPicker onchoose={choose} onclose={() => (choosing = false)} />
{/if}
{#if editing}
  <WeddingSheet onclose={() => (editing = false)} />
{/if}

<style>
  /* Randlos: Die Nachbarkarten schauen links und rechts herein. */
  .rail {
    --card: min(64vw, 290px);
    display: flex;
    gap: 20px;
    margin-inline: calc(-1 * (var(--gap) + var(--safe-left))) calc(-1 * (var(--gap) + var(--safe-right)));
    /* 50 % beziehen sich auf den Kopfbereich ohne seine Seitenabstände. */
    padding: 6px calc(50% + var(--gap) - var(--card) / 2) 18px;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x mandatory;
    scrollbar-width: none;
  }

  .rail::-webkit-scrollbar {
    display: none;
  }

  .slot {
    flex: none;
    width: var(--card);
    aspect-ratio: 5 / 7;
    scroll-snap-align: center;
  }

  canvas {
    display: block;
    width: 100%;
    height: 100%;
    background: var(--c-lack-deep);
    border-radius: 6px;
    box-shadow:
      0 1px 0 var(--c-lack-line),
      0 18px 34px -10px var(--c-lack-deep);
  }

  /* Karten außerhalb der Mitte liegen leicht gedreht, wie aufgefächert auf dem Tisch. */
  @media (prefers-reduced-motion: no-preference) {
    @supports (animation-timeline: view(inline)) {
      .slot {
        animation: fan linear both;
        animation-timeline: view(inline);
      }
    }
  }

  @keyframes fan {
    from {
      transform: translateY(5%) rotate(5deg) scale(0.9);
    }

    50% {
      transform: none;
    }

    to {
      transform: translateY(5%) rotate(-5deg) scale(0.9);
    }
  }

  .motifs {
    display: flex;
    justify-content: center;
    gap: 6px;
  }

  .motifs button {
    min-height: var(--tap);
    min-width: var(--tap);
    padding: 0 14px;
    background: none;
    border: 0;
    border-bottom: 2px solid transparent;
    color: var(--c-on-lack-muted);
    font-size: var(--fs-small);
    transition:
      color 200ms var(--ease),
      border-color 200ms var(--ease);
  }

  .motifs button[aria-pressed='true'] {
    color: var(--c-on-lack);
    font-weight: 600;
    border-color: var(--c-gold);
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  h2 {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .muted {
    color: var(--c-text-muted);
    font-size: var(--fs-small);
  }

  .missing {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
    padding: 14px var(--bleed-right) 16px var(--bleed-left);
    margin-inline: calc(-1 * var(--bleed-left)) calc(-1 * var(--bleed-right));
    background: var(--c-gold-soft);
  }

  .guest {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 72px;
    margin-inline: calc(-1 * var(--bleed-left)) calc(-1 * var(--bleed-right));
    padding: 12px var(--bleed-right) 12px var(--bleed-left);
    background: var(--c-surface);
    border: 0;
    text-align: left;
  }

  .who {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .name {
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0 8px;
  }
</style>
