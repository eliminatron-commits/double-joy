import { describe, expect, it } from 'vitest';
import { headcount, type Headcount } from '../../src/lib/model/headcount';
import { endPrice, isPlainPrice, needsHeadcount, priceCount, pricingOf } from '../../src/lib/model/pricing';
import type { OfferRecord, Pricing } from '../../src/lib/model/types';

const head = (expected: number, tables = Math.ceil(expected / 10)): Headcount => ({
  confirmed: expected, open: 0, missing: 0, expected, tables,
});
const nobody = head(0);

/** Kleiner fester Zufallsgenerator (mulberry32), damit jeder Lauf dieselben Zahlen prüft. */
function random(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4_294_967_296) * below);
  };
}

describe('Womit ein Preis malgenommen wird', () => {
  it('ist bei einem Gesamtpreis 1, auch ohne Gäste', () => {
    expect(priceCount({}, head(120))).toBe(1);
    expect(priceCount({}, nobody)).toBe(1);
  });

  it('sind je Person die erwarteten Personen, je Tisch die Tische', () => {
    expect(priceCount({ per: 'person' }, head(115))).toBe(115);
    expect(priceCount({ per: 'table' }, head(115))).toBe(12);
  });

  it('ist mindestens die vereinbarte Zahl, sonst die tatsächliche', () => {
    expect(priceCount({ per: 'table', min: 20 }, head(150))).toBe(20);
    expect(priceCount({ per: 'table', min: 20 }, head(250))).toBe(25);
    expect(priceCount({ per: 'person', min: 150 }, head(120))).toBe(150);
    expect(priceCount({ per: 'person', min: 150 }, head(151))).toBe(151);
    expect(priceCount({ per: 'person', min: 150 }, nobody)).toBe(150);
  });

  it('beachtet ohne Bezugsgröße keine Mindestzahl', () => {
    expect(priceCount({ min: 20 }, head(150))).toBe(1);
  });

  it('rechnet mit der Schätzung, solange die Liste noch leer ist', () => {
    const estimated = headcount([], { total: 101 });
    expect(priceCount({ per: 'person' }, estimated)).toBe(101);
    expect(priceCount({ per: 'table' }, estimated)).toBe(11);
  });
});

describe('Fehlende Gästezahl', () => {
  it('fehlt nur bei Preisen je Person oder Tisch ohne Gäste und ohne Mindestzahl', () => {
    expect(needsHeadcount({ per: 'person' }, nobody)).toBe(true);
    expect(needsHeadcount({ per: 'table', extra: 500, service: 5 }, nobody)).toBe(true);
    expect(needsHeadcount({ per: 'table', min: 15 }, nobody)).toBe(false);
    expect(needsHeadcount({ per: 'person' }, head(1))).toBe(false);
    expect(needsHeadcount({ per: 'table' }, head(1))).toBe(false);
    expect(needsHeadcount({ extra: 500 }, nobody)).toBe(false);
  });
});

describe('Endpreis', () => {
  it('ist ohne weitere Angaben der genannte Preis', () => {
    expect(endPrice(500_000, {}, head(120))).toBe(500_000);
    expect(endPrice(45_000_000, {}, nobody)).toBe(45_000_000);
  });

  it('nimmt je Person und je Tisch mal', () => {
    expect(endPrice(45_00, { per: 'person' }, head(120))).toBe(5_400_00);
    expect(endPrice(6_000_000, { per: 'table' }, head(115))).toBe(72_000_000);
  });

  it('rechnet in VND (Preis × Zahl + Einmaliges) × (1 + Service) × (1 + Steuer)', () => {
    // (5.500.000 × 15 + 10.000.000) = 92.500.000; × 1,05 = 97.125.000; × 1,1 = 106.837.500
    const pricing: Pricing = { per: 'table', extra: 10_000_000, service: 5, tax: 10 };
    expect(endPrice(5_500_000, pricing, head(150))).toBe(106_837_500);
  });

  it('rechnet in Cent ebenso und rundet auf den Cent', () => {
    // (8.999 × 83 + 35.000) = 781.917; × 1,07 × 1,19 = 995.614,9161
    const pricing: Pricing = { per: 'person', extra: 350_00, service: 7, tax: 19 };
    expect(endPrice(89_99, pricing, head(83))).toBe(995_615);
  });

  it('rechnet die Zuschläge mit der Mindestzahl, wenn weniger Gäste kommen', () => {
    // (200 € × 20 + 1.000 €) × 1,1 = 5.500 €
    expect(endPrice(200_00, { per: 'table', min: 20, extra: 1_000_00, service: 10 }, head(90))).toBe(5_500_00);
  });

  it('erhebt die Steuer auch auf den Service („++“), nicht beides addiert', () => {
    expect(endPrice(100_00, { service: 10, tax: 10 }, nobody)).toBe(121_00);
    expect(endPrice(100_00, { service: 10 }, nobody)).toBe(110_00);
    expect(endPrice(100_00, { tax: 8 }, nobody)).toBe(108_00);
  });

  it('rundet erst am Ende, nicht nach jedem Zuschlag', () => {
    // 105 × 1,1 × 1,1 = 127,05; mit Zwischenrundung käme 128 heraus.
    expect(endPrice(105, { service: 10, tax: 10 }, nobody)).toBe(127);
    // Genau die Hälfte wird aufgerundet.
    expect(endPrice(50, { service: 1 }, nobody)).toBe(51);
  });

  it('nimmt Prozente mit Nachkommastellen', () => {
    // 80.000.000 × 1,055 × 1,081 = 91.236.400
    expect(endPrice(80_000_000, { service: 5.5, tax: 8.1 }, nobody)).toBe(91_236_400);
  });

  it('enthält ohne Gästezahl nur das Einmalige samt Zuschlägen', () => {
    expect(endPrice(45_00, { per: 'person', extra: 1_000_00, tax: 10 }, nobody)).toBe(1_100_00);
  });

  it('stimmt für viele Preise mit der exakten ganzzahligen Rechnung überein', () => {
    const next = random(8);
    const percents = [0, 3.3, 5, 5.5, 5.7, 7, 8, 8.1, 8.25, 10, 10.1, 15, 19, 100];
    for (let round = 0; round < 20_000; round += 1) {
      const price = next(2) === 0 ? next(100_000) : next(200_000_000);
      const persons = 1 + next(600);
      const extra = next(3) === 0 ? next(50_000_000) : 0;
      const service = percents[next(percents.length)]!;
      const tax = percents[next(percents.length)]!;
      // In Hundertstel-Prozent gerechnet, halb wird aufgerundet.
      const exact =
        (BigInt(price) * BigInt(persons) + BigInt(extra)) *
        BigInt(10_000 + Math.round(service * 100)) *
        BigInt(10_000 + Math.round(tax * 100));
      const expected = Number((exact + 50_000_000n) / 100_000_000n);
      expect(
        endPrice(price, { per: 'person', extra, service, tax }, head(persons)),
        `${price} × ${persons} + ${extra}, ${service} %, ${tax} %`,
      ).toBe(expected);
    }
  });
});

describe('Preisform', () => {
  it('ist schon der Endpreis, wenn nichts dazukommt und nichts malgenommen wird', () => {
    expect(isPlainPrice({})).toBe(true);
    expect(isPlainPrice({ extra: 0, service: 0, tax: 0 })).toBe(true);
    expect(isPlainPrice({ min: 10 })).toBe(true);
    for (const pricing of [{ per: 'table' }, { per: 'person' }, { extra: 1 }, { service: 5 }, { tax: 8 }] as Pricing[]) {
      expect(isPlainPrice(pricing), JSON.stringify(pricing)).toBe(false);
    }
  });

  it('geht vom Angebot vollständig und ohne fremde Felder in den Posten über', () => {
    const offer: OfferRecord = {
      id: 'o', type: 'offer', updatedAt: 1, deleted: false, vendorId: 'v', title: 'Mẫu Ắng', price: 5_000_000,
      currency: 'VND', values: [], note: '', per: 'table', min: 20, extra: 3_000_000, service: 5, tax: 8,
    };
    expect(pricingOf(offer)).toEqual({ per: 'table', min: 20, extra: 3_000_000, service: 5, tax: 8 });
  });

  it('lässt leere Angaben weg und die Mindestzahl ohne Bezugsgröße', () => {
    expect(pricingOf({})).toStrictEqual({});
    expect(pricingOf({ min: 20, extra: 0, service: 0, tax: 0 })).toStrictEqual({});
    expect(pricingOf({ per: 'person', min: 0 })).toStrictEqual({ per: 'person' });
    expect(pricingOf({ per: undefined, service: 5 })).toStrictEqual({ service: 5 });
  });
});
