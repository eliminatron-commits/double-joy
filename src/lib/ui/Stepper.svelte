<script lang="ts">
  import { t } from '../i18n/index.svelte';

  interface Props {
    label: string;
    value: number;
    min?: number;
    max?: number;
  }

  let { label, value = $bindable(), min = 0, max = 99 }: Props = $props();
</script>

<div class="stepper" role="group" aria-label={label}>
  <span class="text">{label}</span>
  <button type="button" onclick={() => (value = Math.max(min, value - 1))} disabled={value <= min} aria-label={t('common.decrease')}>
    −
  </button>
  <output aria-live="polite">{value}</output>
  <button type="button" onclick={() => (value = Math.min(max, value + 1))} disabled={value >= max} aria-label={t('common.increase')}>
    +
  </button>
</div>

<style>
  .stepper {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: var(--tap);
  }

  .text {
    flex: 1;
  }

  button {
    width: var(--tap);
    height: var(--tap);
    border-radius: 50%;
    border: 1px solid var(--c-line);
    background: var(--c-surface);
    color: var(--c-accent);
    font-size: 1.375rem;
    line-height: 1;
    transition: transform 160ms var(--ease);
  }

  button:active:not(:disabled) {
    transform: scale(0.9);
  }

  button:disabled {
    opacity: 0.4;
  }

  output {
    min-width: 2ch;
    text-align: center;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
</style>
