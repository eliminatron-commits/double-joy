<script lang="ts">
  import { papersStand, weddingDeadline } from '../../lib/data.svelte';
  import { formatDay } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import { paperCount, stageText, stageTitle } from './labels';
  import Rosette from './Rosette.svelte';

  const stand = $derived(papersStand());
  const deadline = $derived(weddingDeadline());
  const count = $derived(paperCount(stand));
  const text = $derived(stageText(stand, deadline));
</script>

<!-- Ein Bogen Urkundenpapier auf dem Lack. -->
<div class="sheet">
  <div class="top">
    <Rosette done={stand.stepsDone} total={stand.stepsTotal} married={stand.stage === 'married'} />
    <div class="words">
      <p class="title type-display">{stageTitle(stand, deadline)}</p>
      {#if count}<p class="count">{count}</p>{/if}
    </div>
  </div>
  {#if text}<p class="text">{text}</p>{/if}
  {#if deadline}
    <div class="deadline" class:problem={deadline.problem}>
      <span class="icon"><Icon name={deadline.problem ? 'warn' : 'calendar'} size={20} /></span>
      <p>
        <strong>{t('papers.deadline.until', { date: formatDay(deadline.until, 'long') })}</strong>
        {#if deadline.problem}
          <span>{t(`papers.deadline.${deadline.problem}`, { day: deadline.ceremony ? formatDay(deadline.ceremony) : '' })}</span>
        {:else if deadline.ceremony}
          <span>{t('papers.deadline.ceremony', { date: formatDay(deadline.ceremony, 'long') })}</span>
        {/if}
      </p>
    </div>
  {/if}
</div>

<style>
  .sheet {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin-top: 2px;
    padding: 16px 18px 18px;
    border-radius: 4px;
    background: var(--c-surface);
    color: var(--c-text);
    /* Doppelte Goldlinie wie am Rand einer Urkunde. */
    box-shadow:
      inset 0 0 0 5px var(--c-surface),
      inset 0 0 0 6px var(--c-gold),
      inset 0 0 0 8px var(--c-surface),
      inset 0 0 0 8.5px var(--c-gold),
      var(--shadow);
  }

  /* Eigene Titel dürfen lang sein. */
  .text {
    overflow-wrap: anywhere;
  }

  .top {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .words {
    flex: 1;
    min-width: 0;
  }

  .title {
    font-size: 1.75rem;
    color: var(--c-accent-strong);
    overflow-wrap: anywhere;
    hyphens: auto;
  }

  .count {
    margin-top: 6px;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .deadline {
    display: flex;
    gap: 10px;
    padding-top: 12px;
    border-top: 1px solid var(--c-line);
    font-size: var(--fs-small);
  }

  .deadline .icon {
    display: flex;
    color: var(--c-accent);
  }

  .deadline strong,
  .deadline span:not(.icon) {
    display: block;
  }

  .deadline strong {
    text-wrap: balance;
  }

  .deadline.problem strong,
  .deadline.problem .icon {
    color: var(--c-danger);
  }
</style>
