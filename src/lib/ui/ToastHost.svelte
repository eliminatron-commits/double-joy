<script lang="ts">
  import { dismissToast, toast } from './toast.svelte';

  /** Mit dem Tippen ist der Hinweis erledigt; die Aktion darf danach einen eigenen zeigen. */
  function act(): void {
    const action = toast.current?.action;
    dismissToast();
    action?.();
  }
</script>

<!-- Nimmt keinen Platz weg: Der Streifen selbst ist 0 px hoch, der Hinweis steht darüber. -->
<div class="host" role="status">
  {#if toast.current}
    {#key toast.current.id}
      <div class="toast">
        <span class="text">{toast.current.text}</span>
        {#if toast.current.action}
          <button type="button" onclick={act}>{toast.current.actionLabel}</button>
        {/if}
      </div>
    {/key}
  {/if}
</div>

<style>
  .host {
    position: relative;
    z-index: 3;
    height: 0;
  }

  .toast {
    position: absolute;
    bottom: 12px;
    left: calc(var(--gap) + var(--safe-left));
    right: calc(var(--gap) + var(--safe-right));
    display: flex;
    align-items: center;
    gap: 12px;
    max-width: 440px;
    margin-inline: auto;
    min-height: 52px;
    padding: 4px 6px 4px 20px;
    border-radius: 999px;
    background: var(--c-lack-deep);
    color: var(--c-on-lack);
    box-shadow: inset 0 0 0 1px var(--c-lack-line), var(--shadow);
    animation: toast-in 380ms var(--ease-spring);
  }

  @keyframes toast-in {
    from {
      transform: translateY(24px) scale(0.96);
      opacity: 0;
    }
  }

  .text {
    flex: 1;
    min-width: 0;
    font-size: var(--fs-small);
  }

  button {
    min-height: var(--tap);
    padding: 0 16px;
    border: 0;
    border-radius: 999px;
    background: none;
    color: var(--c-gilt);
    font-weight: 600;
  }
</style>
