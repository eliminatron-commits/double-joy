<script lang="ts">
  import { formatDay } from '../../lib/i18n/format';
  import { t } from '../../lib/i18n/index.svelte';
  import { formatLunar } from '../../lib/lunar/format';
  import type { Day } from '../../lib/model/types';
  import Icon from '../../lib/ui/Icon.svelte';

  interface Props {
    day: Day;
  }

  let { day }: Props = $props();
</script>

<div class="band">
  <span class="knot"><Icon name="heart" size={22} /></span>
  <div>
    <h2 class="type-display">{t('calendar.kinds.wedding')}</h2>
    <p>{formatDay(day, 'full')}</p>
    <p class="lunar">{formatLunar(day, 'long')}</p>
  </div>
</div>

<style>
  .band {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-inline: calc(-1 * var(--bleed-left)) calc(-1 * var(--bleed-right));
    padding: 22px var(--bleed-right) 22px var(--bleed-left);
    background: var(--c-lack) url('../../assets/lack/lack.webp') top right / max(100%, 440px) auto no-repeat;
    border-block: 1.5px solid var(--c-gold);
    color: var(--c-on-lack);
  }

  /* Sitzt auf der Linie des Zeitstrahls: dieselbe 40-Pixel-Spalte wie die Kalenderblätter. */
  .knot {
    flex: none;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: 1.5px solid var(--c-gold);
    border-radius: 50%;
    background: var(--c-lack-well);
    color: var(--c-gilt);
  }

  h2 {
    margin-bottom: 4px;
    color: var(--c-gilt);
  }

  .lunar {
    font-size: var(--fs-small);
    color: var(--c-on-lack-muted);
  }

  /* Vietnamesisch beginnt das Monddatum klein („ngày 9 …“); hier steht es für sich. */
  .lunar::first-letter {
    text-transform: uppercase;
  }
</style>
