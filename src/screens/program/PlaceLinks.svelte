<script lang="ts">
  // Heißt ein Ort wie ein Dienstleister, sind Anruf, Zalo und Karte nur einen Tipp entfernt.
  import { store } from '../../lib/db/store.svelte';
  import { t } from '../../lib/i18n/index.svelte';
  import { vendorAt } from '../../lib/model/places';
  import { mapLink, phoneLink, zaloLink } from '../../lib/model/selectors';
  import Icon from '../../lib/ui/Icon.svelte';

  interface Props {
    place: string;
    /** Nennt den Ort davor; im Formular steht er schon im Feld darüber. */
    named?: boolean;
  }

  let { place, named = false }: Props = $props();

  const vendor = $derived(vendorAt(place, store.list('vendor')));
  const links = $derived.by(() => {
    if (!vendor) return [];
    const all = [
      { icon: 'phone' as const, label: t('vendors.call'), href: phoneLink(vendor.phone) },
      { icon: undefined, label: t('vendors.zalo'), href: zaloLink(vendor.zalo) },
      { icon: 'map' as const, label: t('vendors.map'), href: mapLink(vendor) },
    ];
    return all.filter((link) => link.href);
  });
</script>

{#if links.length > 0}
  <div class="place">
    {#if named}<p>{place}</p>{/if}
    <div class="links">
      {#each links as link (link.label)}
        <a href={link.href} target="_blank" rel="noopener noreferrer">
          {#if link.icon}<Icon name={link.icon} size={20} />{/if}{link.label}
        </a>
      {/each}
    </div>
  </div>
{/if}

<style>
  .place {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  p {
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .links {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-small);
  }

  a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: var(--tap);
    min-height: var(--tap);
    padding: 8px 16px;
    border: 1px solid var(--c-line);
    border-radius: 999px;
    background: var(--c-surface);
    color: var(--c-accent);
    font-size: var(--fs-small);
    font-weight: 600;
    text-decoration: none;
  }
</style>
