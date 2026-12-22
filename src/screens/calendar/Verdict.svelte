<script lang="ts">
  // Das Urteil über einen Tag in einem Satz, darunter jeder Grund mit einer Erklärung.
  import { t } from '../../lib/i18n/index.svelte';
  import { birthChi, kimLau, type BirthDays, type DayCheck } from '../../lib/lunar/day-check';
  import { formatSign } from '../../lib/lunar/format';
  import type { Day } from '../../lib/model/types';
  import Icon from '../../lib/ui/Icon.svelte';

  interface Props {
    check: DayCheck;
    births: BirthDays;
    /** Auch nennen, was für das ganze Mondjahr gilt (Kim Lâu): nur beim Hochzeitstag, nicht an jedem Tag. */
    wholeYear?: boolean;
  }

  let { check, births, wholeYear = false }: Props = $props();

  interface Reason {
    good: boolean;
    title: string;
    text?: string;
  }

  const clashText = (birth: Day) =>
    t('calendar.clashText', { day: formatSign(check.canChi.day.chi), birth: formatSign(birthChi(birth)) });

  const reasons = $derived.by((): Reason[] => {
    const { flags, star, auspicious } = check;
    const { birthA, birthB } = births;
    const list: Reason[] = [
      {
        good: auspicious,
        title: t('calendar.star', { star: t(`lunar.star.${star}`) }),
        text: t(auspicious ? 'calendar.starGood' : 'calendar.starBad'),
      },
    ];
    if (flags.tamNuong) list.push({ good: false, title: t('lunar.label.tamNuong'), text: t('lunar.explain.tamNuong') });
    if (flags.nguyetKy) list.push({ good: false, title: t('lunar.label.nguyetKy'), text: t('lunar.explain.nguyetKy') });
    if (flags.tet) list.push({ good: false, title: t('lunar.label.tet'), text: t('lunar.explain.tet') });
    if (flags.month7) list.push({ good: false, title: t('lunar.label.month7'), text: t('lunar.explain.month7') });
    if (birthA && flags.clashA) list.push({ good: false, title: t('calendar.clashBride'), text: clashText(birthA) });
    if (birthB && flags.clashB) list.push({ good: false, title: t('calendar.clashGroom'), text: clashText(birthB) });
    if ((birthA || birthB) && !flags.clashA && !flags.clashB) {
      list.push({ good: true, title: t(birthA && birthB ? 'calendar.noClash' : 'calendar.noClashOne') });
    }
    if (wholeYear && birthA) {
      const { age, affected } = kimLau(birthA, check.day);
      list.push(
        affected
          ? {
              good: false,
              title: t('lunar.label.kimLau'),
              text: t('lunar.kimLau.affected', { year: check.lunar.year, n: age }),
            }
          : { good: true, title: t('lunar.kimLau.free', { n: age }) },
      );
    }
    return list;
  });
</script>

<div class="verdict">
  <div>
    <p class="rating {check.rating}">{t(`lunar.rating.${check.rating}`)}</p>
    <p>{t(`lunar.ratingHint.${check.rating}`)}</p>
  </div>
  <ul>
    {#each reasons as reason (reason.title)}
      <li>
        <span class="mark" class:good={reason.good}><Icon name={reason.good ? 'check' : 'warn'} size={20} /></span>
        <span>
          <span class="title">{reason.title}</span>
          {#if reason.text}<span class="text">{reason.text}</span>{/if}
        </span>
      </li>
    {/each}
  </ul>
</div>

<style>
  .verdict {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .rating {
    font-size: var(--fs-title);
    font-weight: 600;
    line-height: 1.3;
  }

  .rating.good {
    color: var(--c-ok);
  }

  .rating.mixed {
    color: var(--c-warn);
  }

  .rating.avoid {
    color: var(--c-danger);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  li {
    display: flex;
    gap: 10px;
  }

  .mark {
    flex: none;
    display: flex;
    padding-top: 1px;
    color: var(--c-warn);
  }

  .mark.good {
    color: var(--c-ok);
  }

  .title,
  .text {
    display: block;
  }

  .title {
    font-weight: 600;
    line-height: 1.3;
  }

  .text {
    margin-top: 2px;
    font-size: var(--fs-small);
    color: var(--c-text-muted);
  }
</style>
