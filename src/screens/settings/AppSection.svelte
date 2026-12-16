<script lang="ts">
  import { formatDateTime } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { checkForUpdate, update } from '../../lib/pwa/update.svelte';
  import Button from '../../lib/ui/Button.svelte';

  // Jeder Deploy ist eine neue Version: Build-Zeit und Commit stehen im Bundle.
  const built = Date.parse(__BUILD_TIME__);
  const versionLine = $derived(
    `${t('update.version')} ${__APP_VERSION__} · ${Number.isNaN(built) ? __BUILD_TIME__ : formatDateTime(built)} · ${__COMMIT__}`,
  );

  const resultKey = {
    idle: undefined,
    checking: 'update.checking',
    current: 'update.current',
    available: 'update.found',
    error: 'update.error',
    unsupported: 'update.unsupported',
  } as const;

  // Ob das System den Speicher dauerhaft zugesichert hat. Fehlt die Schnittstelle, bleibt die Zeile weg.
  let persisted = $state<boolean>();
  void navigator.storage
    ?.persisted?.()
    .then((value) => (persisted = value))
    .catch(() => undefined);

  let asked = $state(false);
  const result = $derived(asked ? resultKey[update.check] : undefined);
</script>

<section class="group">
  <h2>{t('settings.app')}</h2>
  <p class="version" data-testid="version-line">{versionLine}</p>
  {#if persisted !== undefined}
    <p class="note" data-testid="storage-status">
      {t(persisted ? 'settings.storage.persistent' : 'settings.storage.bestEffort')}
    </p>
  {/if}
  <Button
    block
    disabled={update.check === 'checking'}
    onclick={() => {
      asked = true;
      void checkForUpdate(true);
    }}
  >
    {t('update.check')}
  </Button>
  {#if result}
    <p class="note" role="status" data-testid="update-result">{t(result)}</p>
  {/if}
</section>

<style>
  .group {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  /* Abschnittsüberschrift: kräftiger als die Feldbeschriftungen darunter, auf derselben linken Kante. */
  h2 {
    font-size: var(--fs-body);
    font-weight: 600;
    color: var(--c-text);
    margin-top: 6px;
  }

  .version,
  .note {
    font-size: var(--fs-small);
    color: var(--c-text-muted);

    overflow-wrap: anywhere;
  }
</style>
