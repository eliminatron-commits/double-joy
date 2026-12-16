import type { VendorStatus } from '../../lib/model/types';

/** Farbton der Status-Marke: „Angebot“ und „Gebucht“ heben sich von den offenen Stufen ab. */
export const STATUS_TONE: Record<VendorStatus, 'neutral' | 'warn' | 'ok'> = {
  idea: 'neutral',
  requested: 'neutral',
  offer: 'warn',
  booked: 'ok',
  cancelled: 'neutral',
};
