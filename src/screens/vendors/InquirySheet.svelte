<script lang="ts">
  import { untrack } from 'svelte';
  import { coupleNames, head, wedding } from '../../lib/data.svelte';
  import { store } from '../../lib/db/store.svelte';
  import { formatNumber } from '../../lib/i18n/format';
  import { t, tn, type Locale } from '../../lib/i18n/index.svelte';
  import { categoryOf, statusOf, zaloLink } from '../../lib/model/selectors';
  import { DEFAULT_TABLE_SEATS } from '../../lib/model/types';
  import type { InquiryQuestion } from '../../lib/template/inquiry';
  import Button from '../../lib/ui/Button.svelte';
  import Chip from '../../lib/ui/Chip.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import { inquiryMail, inquiryText, preselectedFor, questionsFor } from './inquiry';

  interface Props {
    vendorId: string;
    onclose: () => void;
  }

  let { vendorId, onclose }: Props = $props();

  const vendor = $derived(store.get('vendor', vendorId));
  const area = $derived(categoryOf(vendor?.categoryId, store.list('category'))?.tpl);
  const questions = $derived(questionsFor(area));

  let language = $state<Locale>('vi');
  let chosen = $state<InquiryQuestion[]>(untrack(() => preselectedFor(area)));
  let inGermany = $state(false);
  // Eine angefangene Gästeliste sagt dem Saal eine falsche Zahl; unter einem vollen Tisch bleibt sie weg.
  let withGuests = $state(untrack(() => head().expected >= DEFAULT_TABLE_SEATS));
  let copied = $state('');
  /** Kopiert, geteilt oder als E-Mail geöffnet: Erst dann ist „angefragt“ eine sinnvolle Frage. */
  let sent = $state(false);
  let marked = $state(false);

  const text = $derived(
    inquiryText({
      language,
      names: coupleNames(),
      both: Boolean(wedding()?.nameA && wedding()?.nameB),
      date: wedding()?.date,
      place: wedding()?.place,
      head: withGuests ? head() : { expected: 0, tables: 0 },
      questions: questions.filter((key) => chosen.includes(key)),
      inGermany,
    }),
  );
  const zalo = $derived(zaloLink(vendor?.zalo ?? ''));
  const mail = $derived(inquiryMail(vendor?.email ?? '', text, language));
  const markable = $derived(sent && vendor !== undefined && statusOf(vendor, store.list('offer')) === 'idea');
  const canShare = typeof navigator.share === 'function';

  function toggle(key: InquiryQuestion): void {
    chosen = chosen.includes(key) ? chosen.filter((entry) => entry !== key) : [...chosen, key];
  }

  async function share(): Promise<void> {
    try {
      await navigator.share({ text });
      sent = true;
    } catch {
      // Teilen-Menü geschlossen oder abgelehnt: Es ging nichts hinaus, „Kopieren“ steht direkt darunter.
    }
  }

  async function copy(): Promise<void> {
    const current = text;
    await navigator.clipboard.writeText(current);
    copied = current;
    sent = true;
  }

  async function markRequested(): Promise<void> {
    await store.update('vendor', vendorId, { status: 'requested' });
    marked = true;
  }
</script>

<Sheet open title={t('vendors.inquiry.write')} {onclose} closeLabel={t('common.done')}>
  <Segmented
    label={t('vendors.inquiry.language')}
    showLabel
    options={[
      { value: 'vi', label: t('settings.languageNames.vi') },
      { value: 'de', label: t('settings.languageNames.de') },
    ]}
    bind:value={language}
  />

  <section class="questions">
    <h3 id="inquiry-questions">{t('vendors.inquiry.ask')}</h3>
    <div class="chips" role="group" aria-labelledby="inquiry-questions">
      {#each questions as key (key)}
        <Chip pressed={chosen.includes(key)} onclick={() => toggle(key)}>{t(`vendors.inquiry.questions.${key}.label`)}</Chip>
      {/each}
      <Chip pressed={inGermany} onclick={() => (inGermany = !inGermany)}>{t('vendors.inquiry.inGermany')}</Chip>
      {#if head().expected > 0}
        <Chip pressed={withGuests} onclick={() => (withGuests = !withGuests)}>
          {tn('vendors.inquiry.withGuests', head().expected, { n: formatNumber(head().expected) })}
        </Chip>
      {/if}
    </div>
  </section>

  <div class="actions">
    {#if canShare}
      <Button variant="primary" block onclick={() => void share()}>{t('vendors.inquiry.share')}</Button>
    {/if}
    <Button block onclick={() => void copy()}>{copied === text ? t('common.copied') : t('common.copy')}</Button>
    {#if zalo || mail}
      <div class="links">
        {#if zalo}
          <a href={zalo} target="_blank" rel="noopener noreferrer">{t('vendors.inquiry.openZalo')}</a>
        {/if}
        {#if mail}
          <a href={mail} target="_blank" rel="noopener noreferrer" onclick={() => (sent = true)}>
            {t('vendors.inquiry.asEmail')}
          </a>
        {/if}
      </div>
    {/if}
    <!-- iOS kann Zalo keinen Text mitgeben. -->
    {#if zalo}<p class="hint">{t('vendors.inquiry.zaloHint')}</p>{/if}
    {#if markable}
      <Button block onclick={() => void markRequested()}>{t('vendors.inquiry.markRequested')}</Button>
    {/if}
    <p class="marked" role="status">{marked ? t('vendors.inquiry.marked') : ''}</p>
  </div>

  <section class="preview">
    <h3>{t('vendors.inquiry.preview')}</h3>
    <p class="text" lang={language}>{text}</p>
  </section>
</Sheet>

<style>
  .questions,
  .actions,
  .preview {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  h3 {
    font-size: var(--fs-body);
    font-weight: 600;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0 8px;
  }

  /* Manche Fragen sind mit großer Schrift länger als eine Zeile: Dann bricht die Pille um, statt hinauszulaufen. */
  .chips :global(.chip) {
    max-width: 100%;
  }

  .chips :global(.chip .face) {
    padding-block: 6px;
    white-space: normal;
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  /* Aussehen wie `Button`, aber Links: Zalo und E-Mail öffnen außerhalb der App. */
  .links a {
    flex: 1 1 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 50px;
    padding: 10px 20px;
    border: 1px solid var(--c-line);
    border-radius: 999px;
    background: var(--c-surface);
    color: var(--c-accent);
    font-weight: 600;
    text-align: center;
    text-decoration: none;
    transition: transform 160ms var(--ease);
  }

  .links a:active {
    transform: scale(0.96);
  }

  .hint {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .marked {
    font-size: var(--fs-small);
    font-weight: 600;
    color: var(--c-ok);
  }

  .marked:empty {
    /* Bleibt für die Ansage im Dokument, nimmt aber keinen Platz ein. */
    margin-top: -10px;
  }

  .preview {
    margin: 6px calc(-1 * var(--bleed-right)) 0 calc(-1 * var(--bleed-left));
    padding: 18px var(--bleed-right) 24px var(--bleed-left);
    background: var(--c-surface);
    border-block: 1px solid var(--c-line);
  }

  .text {
    white-space: pre-line;
    overflow-wrap: anywhere;
    font-size: var(--fs-small);
    user-select: text;
    -webkit-user-select: text;
  }
</style>
