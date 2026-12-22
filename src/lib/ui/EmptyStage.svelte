<script lang="ts">
  // Leerer Bereich auf Lack, für den Kopf eines Bildschirms (`hero`): ein eigenes Bild statt weißer Fläche.
  import type { Snippet } from 'svelte';

  interface Props {
    title: string;
    text?: string;
    /** Rein bildlich; Hilfstechnik überspringt es. */
    art: Snippet;
    /** Knöpfe unter dem Text. */
    children?: Snippet;
    /** Füllt das Bild die ganze Seite, stehen unten die Berge der Startseite. */
    hills?: boolean;
    /** Steht am unteren Rand der ganzen Seite, z. B. weitere Wege. */
    foot?: Snippet;
  }

  let { title, text, art, children, hills = false, foot }: Props = $props();
</script>

<div class="empty-stage" class:hills>
  <div class="middle">
    <div class="art" aria-hidden="true">{@render art()}</div>
    <h2 class="type-display">{title}</h2>
    {#if text}<p>{text}</p>{/if}
    {#if children}<div class="action">{@render children()}</div>{/if}
  </div>
  {#if foot}<div class="foot">{@render foot()}</div>{/if}
</div>

<style>
  .empty-stage {
    flex: 1;
    display: flex;
    flex-direction: column;
  }

  /* Bis an die Ränder des Kopfbereichs, der 18 px (seitlich) und 22 px (unten) Abstand hält. */
  .hills::before {
    content: '';
    position: absolute;
    inset: auto 0 0;
    height: 250px;
    background: url('../../assets/lack/mid.webp') bottom / max(100%, 500px) auto no-repeat;
    mask-image: linear-gradient(transparent, black 40%);
  }

  .hills .middle {
    position: relative;
    padding-bottom: 96px;
  }

  .middle {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 6px 0 14px;
    text-align: center;
  }

  .art {
    align-self: stretch;
    display: grid;
    place-items: center;
    margin-bottom: 14px;
  }

  h2 {
    font-size: var(--fs-display);
    line-height: 1.15;
    color: var(--c-gilt);
    text-wrap: balance;
  }

  p {
    max-width: 34ch;
    text-wrap: pretty;
  }

  .action {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
    margin-top: 14px;
  }

  /* Auf Lack kehren sich die Knöpfe um: Der wichtigste ist hell, der zweite dunkler Lack mit goldener Kante. */
  .action :global(.button.primary) {
    background: var(--c-on-lack);
    color: var(--c-accent-strong);
    box-shadow: none;
  }

  .action :global(.button.secondary) {
    background: var(--c-lack-knob);
    border-color: var(--c-lack-line);
    color: var(--c-on-lack);
  }

  /* Kleine Geräte: Der Knopf soll ohne Scrollen zu sehen sein. */
  @media (max-height: 700px) {
    .hills .middle {
      padding-bottom: 14px;
    }
  }

  .foot {
    margin-top: 20px;
    padding-top: 22px;
    border-top: 1px solid var(--c-lack-line);
  }
</style>
