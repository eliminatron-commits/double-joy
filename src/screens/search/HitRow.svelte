<script lang="ts">
  import type { SearchKind } from '../../lib/model/search';
  import Icon, { type IconName } from '../../lib/ui/Icon.svelte';
  import { contextOf } from './context';
  import Highlight from './Highlight.svelte';
  import { excerpt, type SearchTarget } from './view';

  interface Props {
    target: SearchTarget;
    /** Leer bei den zuletzt geänderten Einträgen. */
    query: string;
    onclick: () => void;
  }

  let { target, query, onclick }: Props = $props();

  /** Symbol und Farbton je Art, wie auf der Übersicht. */
  const MARKS: Record<SearchKind, { icon: IconName; tone: string }> = {
    task: { icon: 'tasks', tone: 'venue' },
    guest: { icon: 'guests', tone: 'music' },
    gift: { icon: 'envelope', tone: 'traditions' },
    vendor: { icon: 'vendors', tone: 'invitations' },
    offer: { icon: 'mail', tone: 'invitations' },
    budgetItem: { icon: 'budget', tone: 'traditions' },
    event: { icon: 'program', tone: 'venue' },
    list: { icon: 'lists', tone: 'decoration' },
    listItem: { icon: 'lists', tone: 'decoration' },
    table: { icon: 'seating', tone: 'catering' },
    paper: { icon: 'papers', tone: 'other' },
    custom: { icon: 'culture', tone: 'music' },
    phrase: { icon: 'culture', tone: 'music' },
  };

  const mark = $derived(MARKS[target.kind]);
  const context = $derived(contextOf(target));
</script>

<li>
  <button type="button" {onclick}>
    <span class="mark" style:--k="var(--k-{mark.tone})" aria-hidden="true"><Icon name={mark.icon} size={22} /></span>
    <span class="text">
      <span class="title"><Highlight text={target.title} {query} /></span>
      {#if context}<span class="detail">{context}</span>{/if}
      {#if target.detail}<span class="detail"><Highlight text={excerpt(target.detail, query)} {query} /></span>{/if}
    </span>
    <span class="chevron"><Icon name="chevron" size={18} /></span>
  </button>
</li>

<style>
  li {
    position: relative;
  }

  li + :global(li)::before {
    content: '';
    position: absolute;
    top: 0;
    left: calc(var(--bleed-left) + 52px);
    right: 0;
    border-top: 1px solid var(--c-line);
  }

  button {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 60px;
    padding: 10px var(--bleed-right) 10px var(--bleed-left);
    border: 0;
    background: none;
    text-align: left;
  }

  button:active {
    background: var(--c-surface-2);
  }

  .mark {
    flex: none;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--k) 13%, var(--c-surface));
    color: var(--k);
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
    overflow-wrap: anywhere;
  }

  .title {
    line-height: 1.3;
  }

  .detail {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }

  .chevron {
    display: flex;
    margin-right: -4px;
  }

  .chevron :global(svg) {
    stroke: var(--c-gold);
  }
</style>
