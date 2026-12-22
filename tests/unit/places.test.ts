import { describe, expect, it } from 'vitest';
import { samePlace, vendorAt } from '../../src/lib/model/places';
import type { VendorRecord, VendorStatus } from '../../src/lib/model/types';

const vendor = (name: string, status: VendorStatus = 'booked'): VendorRecord => ({
  id: `${name}-${status}`, type: 'vendor', updatedAt: 1, deleted: false,
  name, status, phone: '', zalo: '', email: '', address: '', notes: '',
});

describe('Gleicher Ort', () => {
  it('sieht über Groß/Klein, Tonzeichen und Leerraum am Rand hinweg', () => {
    expect(samePlace('Saal Süd', ' saal sud ')).toBe(true);
    expect(samePlace('Nhà hàng Mẫu', 'nha hang mau')).toBe(true);
    expect(samePlace('Saal Süd', 'saal sued')).toBe(false);
    expect(samePlace('Saal Süd', 'Saal Süd 2')).toBe(false);
  });

  it('trifft nie mit leerem Ort', () => {
    expect(samePlace('', '')).toBe(false);
    expect(samePlace('  ', ' ')).toBe(false);
  });
});

describe('Dienstleister zum Ort', () => {
  it('findet ihn am Namen', () => {
    const vendors = [vendor('Studio Eins'), vendor('Saal Süd')];
    expect(vendorAt('Saal Sud', vendors)).toBe(vendors[1]);
    expect(vendorAt('Saal Süd', vendors)).toBe(vendors[1]);
    expect(vendorAt('saal sued', vendors)).toBeUndefined();
  });

  it('übergeht abgesagte und namenlose Dienstleister', () => {
    expect(vendorAt('Saal Süd', [vendor('Saal Süd', 'cancelled')])).toBeUndefined();
    const second = vendor('Saal Süd', 'idea');
    expect(vendorAt('Saal Süd', [vendor('Saal Süd', 'cancelled'), second])).toBe(second);
    expect(vendorAt('', [vendor('')])).toBeUndefined();
  });
});
