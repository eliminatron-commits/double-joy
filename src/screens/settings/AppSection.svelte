<script lang="ts">
  // Alles zur App selbst: Version mit Update-Suche, Sprache, Anleitung zur Installation.
  import { setLocale } from '../../lib/app';
  import { formatDateTime } from '../../lib/i18n/format';
  import { i18n, LOCALES, t, type Locale } from '../../lib/i18n/index.svelte';
  import { checkForUpdate, update } from '../../lib/pwa/update.svelte';
  import Button from '../../lib/ui/Button.svelte';
  import List from '../../lib/ui/List.svelte';
  import ListRow from '../../lib/ui/ListRow.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import Sheet from '../../lib/ui/Sheet.svelte';
  import InstallSteps from '../install/InstallSteps.svelte';
  import Medal from './Medal.svelte';

  const languageOptions = $derived(
    LOCALES.map((value) => ({ value, label: t(`settings.languageNames.${value}`) })),
  );

  // Jeder Deploy ist eine neue Version: Build-Zeit und Commit stehen im Bundle.
  const built = Date.parse(__BUILD_TIME__);

  const resultKey = {
    idle: undefined,
    checking: 'update.checking',
    current: 'update.current',
    available: 'update.found',
    error: 'update.error',
    unsupported: 'update.unsupported',
  } as const;

  let asked = $state(false);
  const result = $derived(asked ? resultKey[update.check] : undefined);

  let guide = $state(false);
</script>

<List heading={t('settings.app')} large>
  <li class="update">
    <Medal icon="sync" />
    <div class="text">
      <p data-testid="version-line">
        {t('update.version')} {__APP_VERSION__}
        <span class="note">{Number.isNaN(built) ? __BUILD_TIME__ : formatDateTime(built)} · {__COMMIT__}</span>
      </p>
      <Button
        variant="secondary"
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
    </div>
  </li>
  <ListRow title={t('settings.language')}>
    {#snippet leading()}<Medal icon="globe" />{/snippet}
    {#snippet action()}
      <span class="language">
        <Segmented
          label={t('settings.language')}
          options={languageOptions}
          value={i18n.locale}
          onchange={(locale: Locale) => void setLocale(locale)}
        />
      </span>
    {/snippet}
  </ListRow>
  <ListRow title={t('install.guide')} onclick={() => (guide = true)}>
    {#snippet leading()}<Medal icon="iphone" />{/snippet}
  </ListRow>
</List>

{#if guide}
  <Sheet open title={t('install.guide')} onclose={() => (guide = false)} closeLabel={t('common.done')}>
    <InstallSteps />
  </Sheet>
{/if}

<style>
  .language {
    margin: 7px 8px 7px 0;
  }

  .update {
    position: relative;
    display: flex;
    gap: 12px;
    padding: 14px var(--bleed-right) 16px var(--bleed-left);
  }

  /* Dieselbe Haarlinie wie zwischen den Zeilen der Liste: ab dem Text. */
  .update::after {
    content: '';
    position: absolute;
    bottom: 0;
    left: calc(var(--bleed-left) + 52px);
    right: 0;
    border-top: 1px solid var(--c-line);
  }

  .text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
  }

  .note {
    font-size: var(--fs-small);
    color: var(--c-text-muted);
    overflow-wrap: anywhere;
  }

  p > .note {
    display: block;
  }
</style>
