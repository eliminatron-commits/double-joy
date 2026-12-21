// Wer als Nächstes eine Einladung bekommt: Gäste ohne Vermerk, die nicht schon abgesagt haben.

import type { GuestRecord } from '../../lib/model/types';

/** Reihenfolge wie übergeben; wer schon eingeladen ist, geantwortet hat oder gerade an der Reihe ist, entfällt. */
export function withoutInvitation(guests: readonly GuestRecord[], currentId?: string): GuestRecord[] {
  return guests.filter((guest) => !guest.invited && guest.status === 'open' && guest.id !== currentId);
}
