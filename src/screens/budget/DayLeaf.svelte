<script lang="ts">
  // Kalenderblatt vor einer Zeile: Tag groß, Monat darunter.
  import { dayParts } from '../../lib/i18n/format';
  import type { Day } from '../../lib/model/types';

  interface Props {
    day: Day;
    late?: boolean;
  }

  let { day, late = false }: Props = $props();
  const parts = $derived(dayParts(day));
</script>

<span class="leaf" class:late>
  <span class="day type-display">{parts.day}</span>
  <span class="month">{parts.month}</span>
</span>

<style>
  .leaf {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 40px;
    /* Nicht rot: Sonst hebt sich das überfällige Blatt kaum von den übrigen ab. */
    color: var(--c-text);
    line-height: 1;
  }

  .leaf.late {
    color: var(--c-danger);
  }

  .day {
    font-size: 1.75rem;
    line-height: 1;
  }

  .month {
    white-space: nowrap;
    font-size: var(--fs-caption);
    color: var(--c-text-muted);
    text-align: center;
  }
</style>
