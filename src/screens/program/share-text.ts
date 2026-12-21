// Das Programm als Nachricht für Zalo und andere. Die Texte kommen von außen, damit die Aufbereitung
// ohne Speicher und Sprachzustand prüfbar bleibt. Notizen sind für das Paar und fehlen deshalb.

import type { EventRecord } from '../../lib/model/types';
import type { ProgramDay } from './timeline';

export interface ProgramTexts {
  /** Zeilen über dem ersten Tag, z. B. Titel und Namen. */
  heading: readonly string[];
  dayTitle: (day: ProgramDay) => string;
  eventTitle: (event: EventRecord) => string;
  dress: (dress: string) => string;
}

function eventLines(event: EventRecord, texts: ProgramTexts): string[] {
  const time = event.start && event.end ? `${event.start}–${event.end}` : event.start;
  const lines = [[time, texts.eventTitle(event)].filter(Boolean).join(' ')];
  if (event.place.trim()) lines.push(event.place.trim());
  if (event.dress.trim()) lines.push(texts.dress(event.dress.trim()));
  return lines;
}

export function programText(days: readonly ProgramDay[], texts: ProgramTexts): string {
  return [
    texts.heading.join('\n'),
    ...days.map((day) => [texts.dayTitle(day), ...day.events.flatMap((event) => eventLines(event, texts))].join('\n')),
  ].join('\n\n');
}
