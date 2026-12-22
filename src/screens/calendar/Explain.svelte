<script lang="ts">
  // Woher das Urteil kommt: zum Nachlesen am Ende, eine Erklärung zurzeit offen.
  import { slide } from 'svelte/transition';
  import { t } from '../../lib/i18n/index.svelte';
  import Icon from '../../lib/ui/Icon.svelte';

  const TOPICS = [
    { title: 'lunar.label.rating', texts: ['lunar.explain.rating', 'lunar.tradition'] },
    { title: 'lunar.label.lunarDate', texts: ['lunar.explain.calendar', 'lunar.explain.canChi'] },
    { title: 'lunar.label.star', texts: ['lunar.explain.star'] },
    { title: 'lunar.label.hours', texts: ['lunar.explain.hours'] },
    { title: 'lunar.label.clash', texts: ['lunar.explain.clash'] },
    { title: 'lunar.label.kimLau', texts: ['lunar.explain.kimLau'] },
  ] as const;

  let open = $state<string>();
  const id = $props.id();

  function unfold(node: Element): ReturnType<typeof slide> {
    const still = typeof node.animate !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    return still ? { duration: 0 } : slide(node, { duration: 280 });
  }
</script>

<ul>
  {#each TOPICS as { title, texts } (title)}
    <li class:open={open === title}>
      <button
        type="button"
        aria-expanded={open === title}
        aria-controls={open === title ? `${id}-text` : undefined}
        onclick={() => (open = open === title ? undefined : title)}
      >
        {t(title)}<Icon name="down" size={18} />
      </button>
      {#if open === title}
        <div id="{id}-text" class="text" transition:unfold>
          {#each texts as text (text)}<p>{t(text)}</p>{/each}
        </div>
      {/if}
    </li>
  {/each}
</ul>

<style>
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--c-line);
  }

  li {
    border-bottom: 1px solid var(--c-line);
  }

  button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-height: 52px;
    padding: 0;
    border: 0;
    background: none;
    font-weight: 600;
    text-align: left;
  }

  button :global(svg) {
    flex: none;
    stroke: var(--c-gold);
    transition: transform 280ms var(--ease);
  }

  .open button :global(svg) {
    transform: rotate(180deg);
  }

  .text p {
    max-width: 62ch;
    padding-bottom: 14px;
    line-height: 1.55;
    text-wrap: pretty;
  }
</style>
