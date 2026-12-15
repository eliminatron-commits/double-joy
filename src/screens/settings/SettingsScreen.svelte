<script lang="ts">
  import { setLocale } from '../../lib/app';
  import { i18n, LOCALES, t, type Locale } from '../../lib/i18n/index.svelte';
  import { pop } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import Segmented from '../../lib/ui/Segmented.svelte';
  import AppSection from './AppSection.svelte';
  import BackupSection from './BackupSection.svelte';
  import CategoriesSection from './CategoriesSection.svelte';
  import ExportSection from './ExportSection.svelte';
  import PairingSection from './pairing/PairingSection.svelte';
  import ProfilesSection from './ProfilesSection.svelte';
  import RateSection from './RateSection.svelte';
  import TemplateSection from './TemplateSection.svelte';
  import WeddingSection from './WeddingSection.svelte';

  const languageOptions = $derived(
    LOCALES.map((value) => ({ value, label: t(`settings.languageNames.${value}`) })),
  );
</script>

<Screen title={t('settings.title')} onback={pop}>
  <Segmented
    label={t('settings.language')}
    showLabel
    options={languageOptions}
    value={i18n.locale}
    onchange={(locale: Locale) => void setLocale(locale)}
  />
  <ProfilesSection />
  <WeddingSection />
  <RateSection />
  <CategoriesSection />
  <TemplateSection />
  <PairingSection />
  <BackupSection />
  <ExportSection />
  <AppSection />
</Screen>
