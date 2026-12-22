<script lang="ts">
  import { coupleNames, eventTitle, wedding } from '../../lib/data.svelte';
  import { icsFile } from '../../lib/export/ics';
  import ShareButton from '../../lib/export/ShareButton.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import { dayTitle } from './labels';
  import { programText } from './share-text';
  import type { ProgramDay } from './timeline';

  interface Props {
    days: readonly ProgramDay[];
    selected: ProgramDay;
    onclose: () => void;
  }

  let { days, selected, onclose }: Props = $props();

  let scope = $state<'day' | 'all'>('day');
  let copied = $state('');

  const shown = $derived(scope === 'all' ? days : [selected]);
  const dated = $derived(shown.some((day) => day.day));
  const text = $derived(
    programText(shown, {
      heading: [t('program.title'), coupleNames() ?? ''].filter(Boolean),
      dayTitle: (day) => dayTitle(day, true),
      eventTitle,
      dress: (dress) => t('program.share.dress', { dress }),
    }),
  );
  const canShareText = typeof navigator.share === 'function';

  async function shareText(): Promise<void> {
    try {
      await navigator.share({ text });
    } catch {
      // Teilen-Menü geschlossen oder abgelehnt: „Kopieren“ steht direkt darunter.
    }
  }

  async function copy(): Promise<void> {
    await navigator.clipboard.writeText(text);
    copied = text;
  }

  function calendar(): File {
    return icsFile({
      // Notizen sind für das Paar, die Datei geht an andere.
      events: shown.flatMap((day) => day.events).map((event) => ({ ...event, note: '' })),
      tasks: [],
      payments: [],
      wedding: wedding(),
      texts: { eventTitle, taskTitle: () => '', paymentTitle: () => '' },
      now: new Date(),
    });
  }
</script>

<Sheet open title={t('program.share.title')} {onclose} closeLabel={t('common.done')}>
  {#if days.length > 1}
    <Segmented
      label={t('program.share.scope')}
      options={[
        { value: 'day', label: t('program.share.oneDay') },
        { value: 'all', label: t('program.share.allDays') },
      ]}
      bind:value={scope}
    />
  {/if}

  <div class="actions">
    {#if canShareText}
      <Button variant="primary" block onclick={() => void shareText()}>{t('program.share.asText')}</Button>
    {/if}
    <Button block onclick={() => void copy()}>{copied === text ? t('common.copied') : t('common.copy')}</Button>
    {#if dated}
      <ShareButton label={t('program.share.asCalendar')} make={calendar} />
    {:else}
      <p class="muted">{t('program.share.needsDate')}</p>
    {/if}
    <p class="muted">{t('program.share.notesStay')}</p>
  </div>

  <section class="preview">
    <h3>{t('program.share.preview')}</h3>
    <p class="text">{text}</p>
  </section>
</Sheet>

<style>
  .actions,
  .preview {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .preview {
    margin: 6px calc(-1 * var(--bleed-right)) 0 calc(-1 * var(--bleed-left));
    padding: 18px var(--bleed-right) 24px var(--bleed-left);
    background: var(--c-surface);
    border-block: 1px solid var(--c-line);
  }

  h3 {
    font-size: var(--fs-body);
    font-weight: 600;
  }

  .text {
    white-space: pre-line;
    overflow-wrap: anywhere;
    font-size: var(--fs-small);
    user-select: text;
    -webkit-user-select: text;
  }

  .muted {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
</style>
