<script lang="ts">
  // Kamerabild mit Rahmen; meldet den ersten gelesenen Text. Wird nur bei Bedarf geladen.
  import { onMount } from 'svelte';

  interface Props {
    ontext: (text: string) => void;
    onerror: () => void;
  }

  let { ontext, onerror }: Props = $props();
  let video = $state<HTMLVideoElement>();

  onMount(() => {
    let stop: (() => void) | undefined;
    let closed = false;
    void (async () => {
      try {
        const { startScanner } = await import('../../../lib/sync/qr');
        const end = await startScanner(video!, ontext);
        if (closed) end();
        else stop = end;
      } catch {
        if (!closed) onerror();
      }
    })();
    return () => {
      closed = true;
      stop?.();
    };
  });
</script>

<div class="scanner">
  <!-- svelte-ignore a11y_media_has_caption -->
  <video bind:this={video} playsinline muted></video>
  <span class="frame" aria-hidden="true"></span>
</div>

<style>
  .scanner {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
    overflow: hidden;
    border-radius: var(--radius);
    background: var(--c-camera-ground);
  }

  video {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .frame {
    position: absolute;
    inset: 14%;
    border: 3px solid var(--c-gold);
    border-radius: var(--radius-small);
  }
</style>
