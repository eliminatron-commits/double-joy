<script lang="ts">
  import { onDestroy, setContext, untrack, type Snippet } from 'svelte';
  import { t } from '../i18n/index.svelte';
  import { SHEET, type SheetContext } from './sheet-context';

  interface Props {
    open: boolean;
    title: string;
    /** Wird bei „Abbrechen“ und beim Schließen über die Tastatur aufgerufen. */
    onclose: () => void;
    /** Beschriftung des Hauptknopfs rechts oben; ohne Angabe gibt es keinen. */
    primaryLabel?: string;
    /** Liefert die Aktion eine Zusage, bleibt der Knopf bis zu ihrem Ende gesperrt (kein doppeltes Speichern). */
    onprimary?: () => void | Promise<void>;
    primaryDisabled?: boolean;
    /** Beschriftung links; Standard „Abbrechen“. */
    closeLabel?: string;
    children: Snippet;
  }

  let {
    open,
    title,
    onclose,
    primaryLabel,
    onprimary,
    primaryDisabled = false,
    closeLabel,
    children,
  }: Props = $props();

  let dialog = $state<HTMLDialogElement>();
  // Die Aufrufer entfernen das Sheet per {#if}; der modale Dialog wird dabei nie geschlossen und gibt
  // den Fokus deshalb nicht zurück. Er fiele auf <body>.
  let opener: Element | null = untrack(() => (open ? document.activeElement : null));
  let busy = $state(false);

  // Was ein Feld erst mit dem Speichern festschreiben will (z. B. eine getippte neue Kategorie):
  // Beim Abbrechen oder Löschen des Formulars entsteht davon nichts.
  const steps = new Set<() => void>();
  setContext<SheetContext>(SHEET, {
    beforePrimary(step) {
      steps.add(step);
      return () => steps.delete(step);
    },
  });

  async function primary(): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      for (const step of steps) step();
      await onprimary?.();
    } finally {
      busy = false;
    }
  }

  $effect(() => {
    const el = dialog;
    if (!el) return;
    if (open && !el.open) {
      opener ??= document.activeElement;
      if (typeof el.showModal === 'function') el.showModal();
      else el.setAttribute('open', '');
    } else if (!open && el.open) {
      opener = null;
      if (typeof el.close === 'function') el.close();
      else el.removeAttribute('open');
    }
  });

  onDestroy(() => {
    if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) opener.focus();
  });

  function oncancel(event: Event): void {
    event.preventDefault();
    onclose();
  }
</script>

<!-- Sheet in voller Höhe: Eingaben bleiben über der iOS-Tastatur erreichbar. -->
<dialog bind:this={dialog} class="sheet" aria-label={title} {oncancel}>
  {#if open}
    <div class="frame">
      <!-- Auch über Sheets liegt hinter Uhr und Dynamic Island das tiefrote Band (weiße Systemschrift). -->
      <div class="band"></div>
      <header class="head">
        <button type="button" class="text-button" onclick={onclose}>
          {closeLabel ?? t('common.cancel')}
        </button>
        <!-- Der Titel erhält beim Öffnen den Fokus: Hilfstechnik liest ihn vor, und kein Knopf
             trägt ungefragt einen Fokusrahmen. Die Tastatur öffnet sich erst beim Antippen eines Felds. -->
        <!-- svelte-ignore a11y_autofocus -->
        <h2 tabindex="-1" autofocus>{title}</h2>
        {#if primaryLabel}
          <button
            type="button"
            class="text-button primary"
            onclick={() => void primary()}
            disabled={primaryDisabled || busy}
          >
            {primaryLabel}
          </button>
        {:else}
          <span></span>
        {/if}
      </header>
      <div class="body" data-scroll>
        {@render children()}
      </div>
    </div>
  {/if}
</dialog>

<style>
  .sheet {
    position: fixed;
    inset: 0;
    width: 100%;
    max-width: none;
    height: 100%;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: var(--c-bg);
    color: var(--c-text);
  }

  .sheet::backdrop {
    background: var(--c-scrim);
  }

  .sheet[open] {
    animation: sheet-in 220ms ease-out;
  }

  @keyframes sheet-in {
    from {
      transform: translateY(24px);
      opacity: 0;
    }
  }

  .frame {
    height: 100%;
    display: flex;
    flex-direction: column;
    /* Der Formularbereich endet über dem Home-Indikator: Unter ihm liegt nie ein Eingabefeld. */
    padding-bottom: var(--safe-bottom);
  }

  .band {
    height: var(--safe-top);
    flex-shrink: 0;
    background: var(--c-accent);
    border-bottom: 2px solid var(--c-gold);
  }

  .head {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 4px;
    padding: 0 calc(6px + var(--safe-right)) 0 calc(6px + var(--safe-left));
    background: var(--c-surface);
    border-bottom: 1px solid var(--c-line);
  }

  h2 {
    font-size: var(--fs-body);
    font-weight: 600;
    text-align: center;
    padding: 0 4px;
    overflow-wrap: anywhere;
  }

  h2:focus {
    outline: none;
  }

  .text-button {
    min-height: var(--tap);
    min-width: var(--tap);
    padding: 8px 10px;
    background: none;
    border: 0;
    color: var(--c-accent);
    justify-self: start;
    text-align: left;
  }

  .text-button.primary {
    font-weight: 600;
    justify-self: end;
    text-align: right;
  }

  .text-button:disabled {
    opacity: 0.4;
  }

  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
    padding: var(--gap);
    padding-left: calc(var(--gap) + var(--safe-left));
    padding-right: calc(var(--gap) + var(--safe-right));
    padding-bottom: calc(var(--gap) * 2);
    display: flex;
    flex-direction: column;
    gap: var(--gap);
  }
</style>
