<script lang="ts">
  interface Props {
    label: string;
    tone?: 'neutral' | 'ok' | 'warn' | 'danger' | 'accent';
  }

  let { label, tone = 'neutral' }: Props = $props();
</script>

<span class="badge {tone}">{label}</span>

<style>
  .badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    border: 1px solid var(--c-line);
    background: var(--c-surface-2);
    color: var(--c-text);
    font-size: var(--fs-caption);
    font-weight: 600;
    line-height: 1.4;
    white-space: nowrap;
  }

  .ok {
    background: var(--c-ok-soft);
    border-color: transparent;
    color: var(--c-ok);
  }

  .warn {
    background: var(--c-warn-soft);
    border-color: transparent;
    color: var(--c-warn);
  }

  .danger {
    background: var(--c-danger-soft);
    border-color: transparent;
    color: var(--c-danger);
  }

  .accent {
    background: var(--c-accent);
    border-color: var(--c-accent);
    color: var(--c-on-accent);
  }
</style>
