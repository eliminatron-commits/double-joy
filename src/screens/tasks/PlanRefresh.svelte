<script lang="ts">
  // Sind viele Vorschläge liegen geblieben, hilft ein neuer Zeitplan mehr als eine lange Liste mit schlechtem Gewissen.
  import { clock } from '../../lib/clock.svelte';
  import { plannedTasks, refreshPlan, updateWedding, wedding, weddingDate } from '../../lib/data.svelte';
  import { formatNumber } from '../../lib/i18n/format';
  import { t, tn } from '../../lib/i18n/index.svelte';
  import { CATCH_UP } from '../../lib/model/focus';
  import { isTaskNow } from '../../lib/model/selectors';
  import Button from '../../lib/ui/Button.svelte';
  import { dismissToast, showToast } from '../../lib/ui/toast.svelte';

  const date = $derived(weddingDate());
  const behind = $derived(plannedTasks().filter((task) => isTaskNow(task, date, clock.today)).length);
  // Wer seinen Plan vor diesen Fristen begonnen hat, bekommt das Angebot beim ersten liegengebliebenen Vorschlag.
  const offered = $derived(
    date !== undefined && date > clock.today && behind >= (wedding()?.planFrom === undefined ? 1 : CATCH_UP),
  );

  async function refresh(): Promise<void> {
    const planFrom = wedding()?.planFrom;
    await refreshPlan();
    showToast(t('tasks.refresh.done'), t('common.undo'), () => {
      dismissToast();
      void updateWedding({ planFrom });
    });
  }
</script>

{#if offered}
  <aside>
    <h3>{tn('tasks.refresh.title', behind, { n: formatNumber(behind) })}</h3>
    <p>{t('tasks.refresh.text')}</p>
    <Button onclick={() => void refresh()}>{t('tasks.refresh.action')}</Button>
  </aside>
{/if}

<style>
  aside {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    padding: 14px 16px 16px;
    background: var(--c-gold-soft);
    border-left: 3px solid var(--c-gold);
    border-radius: var(--radius-small);
  }

  h3 {
    font-size: var(--fs-body);
    font-weight: 600;
  }

  p {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    text-wrap: pretty;
  }
</style>
