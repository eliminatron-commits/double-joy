<script lang="ts">
  // Termine als Kalenderdatei weitergeben: iOS bietet im Teilen-Menü an, sie in den Kalender zu übernehmen.
  import { agendaInput, eventTitle, itemTitle, openPayments, taskTitle } from '../../lib/data.svelte';
  import { icsFile } from '../../lib/export/ics';
  import ShareButton from '../../lib/export/ShareButton.svelte';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import type { OpenPayment } from '../../lib/model/instalments';
  import { eventDay } from '../../lib/model/program';
  import { taskDay } from '../../lib/model/selectors';
  import Sheet from '../../lib/ui/Sheet.svelte';

  interface Props {
    onclose: () => void;
  }

  let { onclose }: Props = $props();

  const entries = $derived.by(() => {
    const { tasks, events, wedding } = agendaInput();
    return {
      wedding,
      tasks: tasks.filter((task) => !task.done && taskDay(task, wedding?.date)),
      events: events.filter((event) => eventDay(event, wedding)),
      payments: openPayments(),
    };
  });
  const count = $derived(
    (entries.wedding?.date ? 1 : 0) + entries.tasks.length + entries.events.length + entries.payments.length,
  );

  function paymentTitle({ item, part }: OpenPayment): string {
    const title = itemTitle(item);
    return part ? t('calendar.ics.part', { title, index: part.index + 1 }) : t('calendar.ics.payment', { title });
  }

  function make(): File {
    return icsFile({
      ...entries,
      texts: {
        eventTitle,
        taskTitle,
        paymentTitle,
        weddingTitle: t('calendar.kinds.wedding'),
      },
      now: new Date(),
    });
  }
</script>

<Sheet open title={t('calendar.ics.title')} {onclose} closeLabel={t('common.close')}>
  {#if count > 0}
    <p class="count type-display">{tn('calendar.ics.count', count)}</p>
    <p>{t('calendar.ics.text')}</p>
    <ShareButton variant="primary" label={t('calendar.ics.share')} {make} />
    <p class="later">{t('calendar.ics.later')}</p>
  {:else}
    <p>{t('calendar.ics.none')}</p>
  {/if}
</Sheet>

<style>
  .count {
    font-size: var(--fs-display);
    color: var(--c-accent);
  }

  .later {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
</style>
