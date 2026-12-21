<script lang="ts">
  // Die drei Schritte des ersten iPhones: Code erzeugen, zweites iPhone öffnen, scannen.
  import { t } from '../../../lib/i18n/index.svelte';
  import Step from './Step.svelte';

  interface Props {
    /** Der Code steht schon da. */
    created?: boolean;
  }

  let { created = false }: Props = $props();
</script>

<ol class="steps">
  <Step n={1} title={t(created ? 'sync.create.steps.created' : 'sync.create.steps.create')} done={created} />
  <Step n={2} title={t('sync.create.steps.open')}>
    <p class="note">{t('sync.create.steps.openHint')}</p>
  </Step>
  <Step n={3} title={t('sync.create.steps.scan')}>
    <p class="note">{t('sync.create.steps.scanHint')}</p>
  </Step>
</ol>

<style>
  .steps {
    display: flex;
    flex-direction: column;
    gap: var(--gap);
    margin: 0;
    padding: 0;
  }

  .note {
    margin-top: -6px;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
</style>
