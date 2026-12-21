<script lang="ts">
  interface Props {
    name: string;
    size?: number;
    /** Farbfamilie, z. B. je Seite: rot (Braut), Jade (Bräutigam) oder neutral. */
    tone?: 'red' | 'jade' | 'gold' | 'neutral';
    /** Matt, z. B. für abgesagte Gäste. */
    dim?: boolean;
  }

  let { name, size = 40, tone = 'neutral', dim = false }: Props = $props();

  // Bei vietnamesischen Namen steht der Rufname am Ende, deshalb erster und letzter Bestandteil.
  const initials = $derived.by(() => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    const first = parts[0]?.[0] ?? '';
    const last = parts.length > 1 ? (parts.at(-1)![0] ?? '') : '';
    return (first + last).toLocaleUpperCase();
  });
</script>

<span class="avatar {tone}" class:dim style:--size="{size}px" aria-hidden="true">{initials}</span>

<style>
  .avatar {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: var(--size);
    height: var(--size);
    border-radius: 50%;
    font-size: calc(var(--size) * 0.36);
    font-weight: 600;
    line-height: 1;
    background: var(--c-surface-2);
    color: var(--c-text-muted);
  }

  .red {
    background: var(--c-accent-soft);
    color: var(--c-accent);
  }

  .jade {
    background: var(--c-ok-soft);
    color: var(--c-ok);
  }

  .gold {
    background: var(--c-gold-soft);
    color: var(--c-warn);
  }

  .dim {
    background: var(--c-surface-2);
    color: var(--c-text-muted);
  }
</style>
