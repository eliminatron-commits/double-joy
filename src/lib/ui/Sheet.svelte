<script lang="ts">
  import { onDestroy, setContext, untrack, type Snippet } from 'svelte';
  import { t } from '../i18n/index.svelte';
  import { SHEET, type SheetContext } from './sheet-context';

  /** Beim Schließen gleitet das Sheet nach unten weg. Dauer 0 überspringt die Animation ganz. */
  function slideAway(node: Element): { duration: number; easing?: (t: number) => number; css?: (t: number) => string } {
    if (typeof node.animate !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches) return { duration: 0 };
    return { duration: 230, easing: (t) => t * t, css: (t) => `transform: translateY(${(1 - t) * 100}%)` };
  }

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

  /** Schreibt fest, was Felder bis zum Speichern zurückhalten; für eigene Knöpfe wie „Speichern und weitere“. */
  export function commit(): void {
    for (const step of steps) step();
  }

  async function primary(): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      commit();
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
<dialog bind:this={dialog} class="sheet" aria-label={title} {oncancel} out:slideAway|global>
  {#if open}
    <div class="frame">
      <!-- Auch über Sheets liegt hinter Uhr und Dynamic Island der Lack (weiße Systemschrift). -->
      <header class="band">
        <div class="status-area"></div>
        <div class="head">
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
        </div>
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
    animation: sheet-in 380ms var(--ease);
  }

  .sheet[open]::backdrop {
    animation: scrim-in 380ms var(--ease);
  }

  @keyframes sheet-in {
    from {
      transform: translateY(100%);
    }
  }

  @keyframes scrim-in {
    from {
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
    position: relative;
    flex-shrink: 0;
    background: var(--c-lack) url('../../assets/lack/lack.webp') top right / max(100%, 440px) auto no-repeat;
    color: var(--c-on-lack);
    border-bottom: 1.5px solid var(--c-gold);
  }

  .status-area {
    height: var(--safe-top);
  }

  .head {
    display: grid;
    /* Die Knöpfe behalten ihre Breite; ein langer Titel bricht zwischen ihnen um. */
    grid-template-columns: minmax(min-content, 1fr) minmax(0, auto) minmax(min-content, 1fr);
    align-items: center;
    gap: 4px;
    min-height: 68px;
    padding: 14px calc(12px + var(--safe-right)) 10px calc(8px + var(--safe-left));
  }

  h2 {
    font-size: var(--fs-body);
    font-weight: 600;
    line-height: 1.25;
    text-align: center;
    text-wrap: balance;
    padding: 0 4px;
    overflow-wrap: anywhere;
  }

  @media (max-width: 359px) {
    h2 {
      padding: 0;
      font-size: var(--fs-small);
    }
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
    color: inherit;
    justify-self: start;
    text-align: left;
  }

  /* Die Hauptaktion ist ein heller Knopf: Auf dem Blattgold darunter bliebe reine Schrift nicht lesbar. */
  .text-button.primary {
    padding-inline: 16px;
    border-radius: 999px;
    background: var(--c-on-lack);
    color: var(--c-accent-strong);
    font-weight: 600;
    justify-self: end;
    text-align: center;
    transition: transform 160ms var(--ease);
  }

  .text-button.primary:active {
    transform: scale(0.95);
  }

  .text-button.primary:disabled {
    background: var(--c-lack-well);
    color: var(--c-on-lack-muted);
  }

  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
    --bleed-left: calc(var(--gap) + var(--safe-left));
    --bleed-right: calc(var(--gap) + var(--safe-right));
    padding: 20px var(--bleed-right) 48px var(--bleed-left);
    display: flex;
    flex-direction: column;
    gap: var(--gap);
  }
</style>
