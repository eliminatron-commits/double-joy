<script lang="ts">
  import { untrack } from 'svelte';
  import { eventTitle, paperTitle, weddingDeadline } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatDay } from '../../lib/i18n/format';
  import { i18n, inLocale, t, type TextKey } from '../../lib/i18n/index.svelte';
  import { changedFields } from '../../lib/model/changes';
  import { addMonths } from '../../lib/model/dates';
  import { OFFICE_ID, paperEventId } from '../../lib/model/ids';
  import { stepsToggled, VALID_MONTHS, type Paper } from '../../lib/model/papers';
  import { MAX_LENGTH, type Day } from '../../lib/model/types';
  import { LEGALISATION_LINKS, type PaperEventKey } from '../../lib/template/papers';
  import Button from '../../lib/ui/Button.svelte';
  import DateField from '../../lib/ui/DateField.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import TextArea from '../../lib/ui/TextArea.svelte';
  import TextField from '../../lib/ui/TextField.svelte';
  import { removeWithUndo } from '../../lib/ui/toast.svelte';
  import DayLeaf from '../budget/DayLeaf.svelte';
  import EventSheet from '../program/EventSheet.svelte';
  import { changePaper, skipPaper } from './edit';
  import { stepLabel } from './labels';
  import PaperMark from './PaperMark.svelte';
  import { familyText } from './share';
  import StepCheck from './StepCheck.svelte';

  interface Props {
    paper: Paper;
    onclose: () => void;
  }

  let { paper, onclose }: Props = $props();

  /** Schritte, zu denen es etwas zu erklären gibt. */
  const EXPLAINED: readonly string[] = ['precertified', 'legalised', 'translated'];

  // Haken gelten sofort; Titel und Notiz, sobald das Feld verlassen wird.
  let title = $state(untrack(() => paper.title));
  let note = $state(untrack(() => paper.note));
  let planning = $state(false);
  let copied = $state(false);

  const canShare = typeof navigator.share === 'function';
  const event = $derived(paper.event ? store.get('event', paperEventId(paper.event)) : undefined);
  const eventDay = $derived(event && 'date' in event.on ? event.on.date : undefined);
  const deadline = $derived(weddingDeadline());
  const heading = $derived(paperTitle(paper));
  /** Die Unterlage in der Sprache des anderen: So heißt sie bei der Behörde, von der sie kommt, oder beim Standesamt. */
  const other = $derived(i18n.locale === 'de' ? 'vi' : 'de');

  /** Der zuletzt übernommene Stand der Felder: Was das andere iPhone inzwischen geschrieben hat, bleibt sonst nicht stehen. */
  let kept = untrack(() => ({ title: paper.title, note: paper.note }));

  // Nach dem Schließen gibt es `paper` nicht mehr; das Feld mit dem Cursor meldet sein Verlassen aber erst dann.
  let closed = false;

  function keep(): void {
    if (closed) return;
    const entered = paper.key || title.trim() === '' ? kept.title : title.trim();
    const changes = changedFields(kept, { title: entered, note });
    if (Object.keys(changes).length > 0) void changePaper(paper, changes);
    kept = { title: entered, note };
  }

  function close(): void {
    keep();
    closed = true;
    onclose();
  }

  function setDay(day: Day | undefined): void {
    if (day === paper.day) return;
    // Wer das Datum abliest, hat das Schreiben in der Hand: Ohne den Haken gäbe es sonst keine Frist.
    void changePaper(paper, { day, ...(day && { steps: [...paper.steps] }) });
  }

  function skip(): void {
    skipPaper(paper);
    close();
  }

  function remove(): void {
    const record = store.get('paper', paper.id);
    close();
    if (record) void removeWithUndo(record);
  }

  async function share(): Promise<void> {
    try {
      await navigator.share({ text: familyText(paper) });
    } catch {
      // Teilen-Menü geschlossen: „Kopieren“ steht direkt darunter.
    }
  }

  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(familyText(paper));
    copied = true;
  }
</script>

<Sheet open title={heading} onclose={close} closeLabel={t('common.done')}>
  {#if paper.key}
    <div class="lead">
      <PaperMark paper={paper.key} size={56} />
      <div>
        {#if paper.need}<p class="need">{t(`papers.need.${paper.need}`)}</p>{/if}
        <p lang={other}>{inLocale(other, () => paperTitle(paper))}</p>
      </div>
    </div>
    <p>{t(`papers.items.${paper.key}.about` as TextKey)}</p>
    <p class="tip">{t(`papers.items.${paper.key}.tip` as TextKey)}</p>
  {:else}
    <div onfocusout={keep}>
      <TextField label={t('papers.name')} bind:value={title} maxlength={MAX_LENGTH.title} enterkeyhint="done" autocomplete="off" />
    </div>
  {/if}

  <ul class="steps">
    {#each paper.steps as step (step)}
      {@const done = paper.done.includes(step)}
      <li>
        <StepCheck
          done={done ? 1 : 0}
          total={1}
          label="{heading}: {t(done ? 'papers.undoStep' : 'papers.doStep', { step: stepLabel(step) })}"
          onclick={() => void changePaper(paper, { steps: stepsToggled(paper, step) })}
        />
        <div class="step">
          <h3>{stepLabel(step)}</h3>
          {#if EXPLAINED.includes(step)}<p>{t(`papers.how.${step}` as TextKey)}</p>{/if}
          {#if step === 'legalised'}
            <a href={LEGALISATION_LINKS[i18n.locale]} target="_blank" rel="noopener noreferrer">{t('papers.legalisationLink')}</a>
          {/if}
        </div>
      </li>
    {/each}
  </ul>

  {#if paper.expires}
    <DateField
      label={t(`papers.issued.${paper.key}` as TextKey)}
      bind:value={() => paper.day, setDay}
      hint={paper.day && t('papers.validUntil', { date: formatDay(addMonths(paper.day, VALID_MONTHS), 'long') })}
    />
  {/if}

  {#if paper.event}
    <section>
      <h3>{t('papers.event')}</h3>
      {#if paper.event === 'ceremony' && deadline}
        <p class="muted">{t('papers.deadline.until', { date: formatDay(deadline.until, 'long') })}</p>
      {/if}
      {#if event}
        <List plain>
          <ListRow
            title={eventTitle(event)}
            subtitle={[eventDay && formatDay(eventDay), event.start, event.place].filter(Boolean).join(' · ')}
            onclick={() => (planning = true)}
          >
            {#snippet leading()}{#if eventDay}<DayLeaf day={eventDay} />{/if}{/snippet}
          </ListRow>
        </List>
      {:else}
        <Button onclick={() => (planning = true)}><Icon name="calendar" size={18} />{t('papers.addEvent')}</Button>
      {/if}
    </section>
  {/if}

  {#if paper.abroad}
    <section>
      <h3>{t('papers.share.title')}</h3>
      <p class="muted">{t('papers.share.text')}</p>
      <div class="buttons">
        {#if canShare}<Button onclick={() => void share()}><Icon name="share" size={18} />{t('papers.share.action')}</Button>{/if}
        <Button onclick={() => void copy()}>{copied ? t('common.copied') : t('papers.share.copy')}</Button>
      </div>
    </section>
  {/if}

  <div onfocusout={keep}><TextArea label={t('common.note')} bind:value={note} /></div>

  {#if paper.group === 'own'}
    <Button variant="danger" block onclick={remove}>{t('common.delete')}</Button>
  {:else if paper.group !== 'office'}
    <Button variant="plain" onclick={skip}>{t('papers.skip')}</Button>
  {/if}
</Sheet>

{#if planning && paper.event}
  <EventSheet
    eventId={event?.id}
    tpl={paper.event as PaperEventKey}
    appointment
    place={store.get('paper', OFFICE_ID)?.title}
    onclose={() => (planning = false)}
  />
{/if}

<style>
  .lead {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .lead > div {
    flex: 1;
    min-width: 0;
  }

  .need {
    margin-bottom: 2px;
    font-weight: 600;
    color: var(--c-accent);
  }

  .tip {
    padding-left: 14px;
    border-left: 3px solid var(--c-gold);
    font-size: var(--fs-small);
    text-wrap: pretty;
  }

  .steps {
    margin: 0 calc(-1 * var(--bleed-right)) 0 calc(-1 * var(--bleed-left));
    padding: 4px var(--bleed-right) 4px calc(var(--bleed-left) - 6px);
    list-style: none;
    background: var(--c-surface);
    border-block: 1px solid var(--c-line);
  }

  li {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 6px 0;
  }

  .step {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    min-height: var(--tap);
  }

  /* Mit Erklärung darunter bleibt die Überschrift auf der Höhe ihres Hakens. */
  .step:has(p) {
    padding-top: 10px;
  }

  h3 {
    font-size: var(--fs-body);
    font-weight: 600;
  }

  .step p,
  .muted {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }

  a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-accent);
  }

  section {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  section :global(.group) {
    align-self: stretch;
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
</style>
