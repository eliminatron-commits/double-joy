<script lang="ts">
  import { t } from '../../lib/i18n/index.svelte';
  import { pop } from '../../lib/ui/nav.svelte';
  import Screen from '../../lib/ui/Screen.svelte';
  import AppSection from './AppSection.svelte';
  import BackupSection from './BackupSection.svelte';
  import CoupleHero from './CoupleHero.svelte';
  import ExportSection from './ExportSection.svelte';
  import PairingSection from './pairing/PairingSection.svelte';
  import PlanningSection from './PlanningSection.svelte';
  import RateSection from './RateSection.svelte';
</script>

<Screen title={t('settings.title')} onback={pop}>
  {#snippet hero()}
    <CoupleHero />
    <PairingSection />
  {/snippet}

  <!-- Die App steht zuerst: Der Update-Knopf soll ohne langes Scrollen zu finden sein. -->
  <div class="sections">
    <AppSection />
    <RateSection />
    <PlanningSection />
    <BackupSection />
    <ExportSection />
  </div>
</Screen>

<style>
  .sections {
    display: flex;
    flex-direction: column;
    gap: var(--gap-section);
  }
</style>
