// Wo in der App eine Vorlagen-Aufgabe erledigt wird. Die Liste der Aufgaben ist der Leitfaden: Sie bringt
// das Paar an die Stelle, an der es die Aufgabe wirklich tut.

import type { TextKey } from '../../lib/i18n/index.svelte';
import type { IconName } from '../../lib/ui/Icon.svelte';
import type { TabId } from '../../lib/ui/nav.svelte';

export type Destination = { icon: IconName; label: TextKey } & ({ tab: TabId } | { page: string });

const GUESTS: Destination = { tab: 'guests', icon: 'guests', label: 'common.tabs.guests' };
const BUDGET: Destination = { tab: 'budget', icon: 'budget', label: 'common.tabs.budget' };
const VENDORS: Destination = { tab: 'vendors', icon: 'vendors', label: 'common.tabs.vendors' };
const SEATING: Destination = { page: 'seating', icon: 'seating', label: 'guests.views.seating' };
const CARDS: Destination = { page: 'cards', icon: 'cards', label: 'cards.title' };
const TRAVEL: Destination = { page: 'travel', icon: 'arrival', label: 'travel.title' };
const PROGRAM: Destination = { page: 'program', icon: 'program', label: 'program.title' };
const LISTS: Destination = { page: 'lists', icon: 'lists', label: 'lists.title' };
const GIFTS: Destination = { page: 'gifts', icon: 'envelope', label: 'guests.views.gifts' };
const PAPERS: Destination = { page: 'papers', icon: 'papers', label: 'papers.title' };
const CALENDAR: Destination = { page: 'calendar', icon: 'calendar', label: 'calendar.title' };

/** Je Schlüssel der Vorlagen-Aufgabe; was hier fehlt, richtet sich nach der Kategorie. */
export const TASK_DESTINATIONS: Readonly<Record<string, Destination>> = {
  seatingPlan: SEATING,
  guestListDraft: GUESTS,
  finalHeadcount: GUESTS,
  budgetFrame: BUDGET,
  finalPayments: BUDGET,
  saveTheDate: CARDS,
  invitationsDesign: CARDS,
  invitationsSend: CARDS,
  flightsInfo: TRAVEL,
  accommodation: TRAVEL,
  teaCeremony: PROGRAM,
  ceremonyProgram: PROGRAM,
  betrothalPlan: PROGRAM,
  betrothalGifts: LISTS,
  emergencyKit: LISTS,
  giftBox: GIFTS,
  thankYou: GIFTS,
  weddingDate: CALENDAR,
  marriagePaperwork: PAPERS,
  marriageRegistration: PAPERS,
};

/** Vorlagen-Kategorien, in denen man bei jemandem bucht oder kauft. */
const BOOKABLE: ReadonlySet<string> = new Set(['venue', 'catering', 'photoVideo', 'music', 'decoration', 'attire']);

/** `tpl` der Aufgabe und ihrer Kategorie; undefined, wenn die App keinen passenden Bereich hat. */
export function destinationOf(tpl: string | undefined, categoryTpl: string | undefined): Destination | undefined {
  if (tpl && Object.hasOwn(TASK_DESTINATIONS, tpl)) return TASK_DESTINATIONS[tpl];
  return categoryTpl && BOOKABLE.has(categoryTpl) ? VENDORS : undefined;
}
