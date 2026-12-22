<script lang="ts">
  interface Props {
    label: string;
    checked: boolean;
    onchange?: (checked: boolean) => void;
  }

  let { label, checked = $bindable(), onchange }: Props = $props();
  const id = $props.id();
</script>

<label class="toggle" for={id}>
  <span class="text">{label}</span>
  <input {id} type="checkbox" role="switch" bind:checked onchange={() => onchange?.(checked)} />
  <span class="track" aria-hidden="true"><span class="thumb"></span></span>
</label>

<style>
  .toggle {
    min-height: var(--tap);
    display: flex;
    align-items: center;
    gap: var(--gap);
    position: relative;
    isolation: isolate;
  }

  .text {
    flex: 1;
  }

  /* Liegt über dem Knopf, der durch sein „transform“ sonst vorn läge. */
  input {
    position: absolute;
    z-index: 1;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
  }

  .track {
    width: 52px;
    height: 32px;
    border-radius: 16px;
    background: var(--c-text-muted);
    padding: 3px;
    transition: background 150ms;
    flex-shrink: 0;
  }

  .thumb {
    display: block;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--c-surface);
    transition: transform 150ms;
  }

  input:checked + .track {
    background: var(--c-accent);
  }

  input:checked + .track .thumb {
    transform: translateX(20px);
  }

  input:focus-visible + .track {
    outline: 3px solid var(--c-gold);
    outline-offset: 2px;
  }
</style>
