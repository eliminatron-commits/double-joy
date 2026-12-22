import { describe, expect, it } from 'vitest';
import { addDays, diffDays } from '../../src/lib/model/dates';
import { FULL_PLAN_DAYS, suggestedDay } from '../../src/lib/model/plan-days';
import { TEMPLATE_TASKS } from '../../src/lib/template/template';

/** Alle Abstände der Vorlage, der früheste zuerst. */
const OFFSETS = TEMPLATE_TASKS.flatMap(({ offsetDays }) => (offsetDays === undefined ? [] : [offsetDays])).sort(
  (a, b) => a - b,
);

/** Verschiedene Tage, an denen ein Paar mit dem Planen beginnt: über Jahreswechsel und Schalttag. */
const STARTS = ['2026-12-22', '2027-03-10', '2027-12-31', '2028-02-28'];

/** So viele Tage bis zum Fest: jeder Fall bis weit über die volle Vorlaufzeit. */
const SPANS = Array.from({ length: 800 }, (_, index) => index + 1);

/** Die Vorschläge der ganzen Vorlage, wenn `span` Tage vor dem Fest mit dem Planen begonnen wird. */
function plan(planFrom: string, span: number): { wedding: string; days: string[] } {
  const wedding = addDays(planFrom, span);
  return { wedding, days: OFFSETS.map((offset) => suggestedDay(offset, wedding, planFrom)) };
}

/** Wie die Vorlage selbst rechnet: Abstand zum Fest. */
const unchanged = (wedding: string, offsets: readonly number[] = OFFSETS): string[] =>
  offsets.map((offset) => addDays(wedding, offset));

describe('volle Vorlaufzeit der Vorlage', () => {
  it('entspricht dem größten Abstand der Vorlage vor dem Fest', () => {
    expect(FULL_PLAN_DAYS).toBe(Math.max(...OFFSETS.map((offset) => -offset)));
  });

  it('lässt alle Abstände, wie sie sind, wenn so viel Zeit bleibt', () => {
    for (const span of [FULL_PLAN_DAYS, FULL_PLAN_DAYS + 1, 900]) {
      const { wedding, days } = plan('2027-03-10', span);
      expect(days, `${span} Tage`).toEqual(unchanged(wedding));
    }
  });

  it('lässt sie auch ohne Planbeginn, wie sie sind', () => {
    const wedding = '2027-06-01';
    expect(OFFSETS.map((offset) => suggestedDay(offset, wedding, undefined))).toEqual(unchanged(wedding));
  });

  it('rechnet für ein Fest heute oder in der Vergangenheit mit den Abständen der Vorlage', () => {
    for (const wedding of ['2027-03-10', '2027-01-01']) {
      expect(OFFSETS.map((offset) => suggestedDay(offset, wedding, '2027-03-10'))).toEqual(unchanged(wedding));
    }
  });
});

describe('gestauchter Plan (P8-A4)', () => {
  it('schlägt für kein künftiges Hochzeitsdatum einen Tag vor dem Planbeginn vor', () => {
    for (const planFrom of STARTS) {
      for (const span of SPANS) {
        const early = plan(planFrom, span).days.filter((day) => day < planFrom);
        expect(early, `${planFrom} und ${span} Tage`).toEqual([]);
      }
    }
  });

  it('behält die Reihenfolge der Vorlage', () => {
    for (const planFrom of STARTS) {
      for (const span of SPANS) {
        const { days } = plan(planFrom, span);
        expect(days, `${planFrom} und ${span} Tage`).toEqual([...days].sort());
      }
    }
  });

  it('staucht nur zum Fest hin: Kein Vorschlag liegt früher als in der Vorlage, keiner vorher hinter dem Fest', () => {
    for (const span of SPANS) {
      const { wedding, days } = plan('2027-03-10', span);
      for (const [index, offset] of OFFSETS.entries()) {
        const day = days[index]!;
        expect(day >= addDays(wedding, offset), `${span} Tage, Abstand ${offset}`).toBe(true);
        if (offset < 0) expect(day <= wedding, `${span} Tage, Abstand ${offset}`).toBe(true);
      }
    }
  });

  it('lässt, was nach dem Fest liegt, unverändert', () => {
    const after = OFFSETS.filter((offset) => offset >= 0);
    expect(after.length).toBeGreaterThan(0);
    for (const span of SPANS) {
      const wedding = addDays('2027-03-10', span);
      expect(after.map((offset) => suggestedDay(offset, wedding, '2027-03-10'))).toEqual(unchanged(wedding, after));
    }
  });

  it('verteilt bei einem Jahr Vorlauf die frühen Schritte auf die Zeit, die es gibt', () => {
    const planFrom = '2027-03-10';
    const wedding = addDays(planFrom, 365);
    const venue = suggestedDay(-540, wedding, planFrom);
    const rings = suggestedDay(-180, wedding, planFrom);
    // Der Saal läge nach der Vorlage ein halbes Jahr vor heute.
    expect(venue > planFrom).toBe(true);
    expect(venue < rings).toBe(true);
    // Gestaucht heißt: näher am Fest als in der Vorlage, nicht alles auf einen Tag.
    expect(diffDays(venue, wedding)).toBeLessThan(365);
    expect(diffDays(rings, wedding)).toBeGreaterThan(90);
    expect(diffDays(rings, wedding)).toBeLessThan(180);
  });

  it('lässt die letzten 90 Tage, wie sie sind, ab einem halben Jahr Vorlauf', () => {
    const last = OFFSETS.filter((offset) => offset >= -90);
    for (let span = 180; span <= 800; span += 1) {
      const wedding = addDays('2027-03-10', span);
      expect(last.map((offset) => suggestedDay(offset, wedding, '2027-03-10')), `${span} Tage`).toEqual(
        unchanged(wedding, last),
      );
    }
  });

  // PLAN.md Phase 8: Unter einem halben Jahr Vorlauf bleibt die zweite Hälfte der Zeit, wie sie ist.
  it('lässt mit weniger Vorlauf die zweite Hälfte der Zeit, wie sie ist, und verteilt den Rest auf die erste', () => {
    for (let span = 2; span < 180; span += 1) {
      const wedding = addDays('2027-03-10', span);
      const half = Math.floor(span / 2);
      const last = OFFSETS.filter((offset) => -offset <= half);
      expect(last.map((offset) => suggestedDay(offset, wedding, '2027-03-10')), `${span} Tage`).toEqual(
        unchanged(wedding, last),
      );
      for (const offset of OFFSETS.filter((entry) => -entry > half)) {
        const day = suggestedDay(offset, wedding, '2027-03-10');
        expect(day <= addDays(wedding, -half) && day >= '2027-03-10', `${span} Tage, ${offset}: ${day}`).toBe(true);
      }
    }
  });
});
