import { describe, expect, it } from 'vitest';
import { samePlace, vendorAt } from '../../src/lib/model/places';
import type { VendorRecord, VendorStatus } from '../../src/lib/model/types';

const vendor = (name: string, status: VendorStatus = 'booked', data: Partial<VendorRecord> = {}): VendorRecord => ({
  id: `${name}-${status}`, type: 'vendor', updatedAt: 1, deleted: false,
  name, status, phone: '', zalo: '', email: '', address: '', notes: '', ...data,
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

  it('zieht die genaue Schreibweise vor: Hà und Hạ sind verschiedene Namen', () => {
    const idea = vendor('Hoa Cưới Hà', 'idea', { phone: '+84 000 0000001' });
    const booked = vendor('Hoa Cưới Hạ', 'booked');
    // Auch zerlegt geschrieben (NFD) und mit Leerraum ist es derselbe Name.
    expect(vendorAt(' hoa cưới hạ '.normalize('NFD'), [idea, booked])).toBe(booked);
    expect(vendorAt('Hoa Cưới Hà', [booked, idea])).toBe(idea);
    // Ohne Tonzeichen getippt trifft weiterhin.
    expect(vendorAt('Hoa Cuoi Ha', [idea, booked])).toBe(idea);
  });

  it('lässt einen Eintrag ohne Kontakt keinen mit Kontakt verdecken, auch als gebuchter nicht', () => {
    const bare = vendor('Hotel Eins', 'booked');
    for (const contact of [{ phone: '+84 000 0000001' }, { zalo: '0000000001' }, { address: 'Beispielstraße 1' }]) {
      const reachable = vendor('Hotel Eins', 'idea', contact);
      expect(vendorAt('Hotel Eins', [bare, reachable])).toBe(reachable);
    }
  });

  it('nimmt bei sonst gleichen Einträgen den gebuchten', () => {
    const idea = vendor('Hotel Eins', 'idea');
    const booked = vendor('Hotel Eins', 'booked');
    expect(vendorAt('Hotel Eins', [idea, booked])).toBe(booked);
  });
});
