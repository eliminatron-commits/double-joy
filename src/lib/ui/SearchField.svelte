<script lang="ts">
  import Icon from './Icon.svelte';

  interface Props {
    /** Beschriftung für Hilfstechnik und Platzhalter. */
    label: string;
    value: string;
    /** Gesucht wird nach Namen, aus der Eingabe kann ein neuer Eintrag werden: Wortanfänge groß. */
    names?: boolean;
  }

  let { label, value = $bindable(), names = false }: Props = $props();
</script>

<label class="search">
  <span class="icon"><Icon name="search" size={20} /></span>
  <span class="visually-hidden">{label}</span>
  <input
    type="search"
    placeholder={label}
    bind:value
    autocomplete="off"
    autocapitalize={names ? 'words' : 'off'}
    spellcheck="false"
    enterkeyhint="search"
  />
</label>

<style>
  .search {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: var(--tap);
    padding: 0 16px;
    background: var(--c-surface);
    /* Im Lackkopf erbt das Feld sonst dessen helle Schrift: weiß auf weiß. */
    color: var(--c-text);
    border: 1px solid var(--c-line);
    border-radius: 999px;
  }

  .icon {
    display: flex;
    color: var(--c-text-muted);
  }

  input {
    flex: 1;
    min-width: 0;
    min-height: var(--tap);
    border: 0;
    background: none;
    outline: none;
    -webkit-appearance: none;
    appearance: none;
  }

  .search:focus-within {
    outline: 3px solid var(--c-gold);
    outline-offset: 2px;
  }
</style>
