// Der Papierkram fürs Standesamt: was bereit ist, wo das Paar steht und bis wann es heiraten muss. Mitgelieferte
// Unterlagen gelten auch ohne Datensatz; erst die erste Änderung legt einen an.

import { addMonths, diffDays } from './dates';
import { OFFICE_ID, paperEventId, paperId } from './ids';
import type { Day, EventRecord, PaperRecord } from './types';

export type PaperGroup = 'forms' | 'german' | 'vietnamese' | 'own' | 'office';

/** Eine mitgelieferte Unterlage oder ein Schritt beim Standesamt (template/papers.ts). */
export interface PaperTemplate {
  key: string;
  group: Exclude<PaperGroup, 'own'>;
  steps: readonly string[];
  /** In welcher Form das Standesamt sie verlangt. */
  need?: 'original' | 'copy';
  /** Zu besorgen in Vietnam, oft durch die Familie. */
  abroad?: boolean;
  /** Gilt ab ihrem Tag nur sechs Monate. */
  expires?: boolean;
  /** Dazu gehört ein Termin mit fester Kennung. */
  event?: string;
}

/** Eine Unterlage mit ihrem Stand. */
export interface Paper extends Omit<PaperTemplate, 'key' | 'group'> {
  id: string;
  /** Fehlt bei eigenen Unterlagen. */
  key?: string;
  group: PaperGroup;
  title: string;
  done: readonly string[];
  /** Der erste offene Schritt; undefined, wenn alles erledigt ist. */
  next?: string;
  note: string;
  day?: Day;
  /** Das Paar braucht sie nicht; nur bei Unterlagen, die Schritte beim Standesamt gelten immer. */
  skipped: boolean;
}

/** Eigene Unterlagen kennen nur diesen Schritt: Ob ein Original nötig ist, weiß nur das Paar. */
export const OWN_STEPS = ['ready'];

/** So lange gelten die Befreiung (§ 1309 BGB) und die Mitteilung des Standesamts (§ 13 PStG). */
export const VALID_MONTHS = 6;
/** So kurz vor dem Ablauf klemmt es, wenn noch kein Trautermin feststeht. */
const PRESSING_DAYS = 60;

function paperOf(template: Omit<PaperTemplate, 'key' | 'group'> & Pick<Paper, 'id' | 'key' | 'group'>, record: PaperRecord | undefined): Paper {
  const done = template.steps.filter((step) => record?.steps.includes(step));
  return {
    ...template,
    title: record?.title ?? '',
    done,
    next: template.steps.find((step) => !done.includes(step)),
    note: record?.note ?? '',
    day: record?.day,
    skipped: record?.skipped === true,
  };
}

/** Alle Unterlagen in der Reihenfolge der Seite: erst die mitgelieferten, dann eigene, zuletzt das Standesamt. */
export function papersOf(templates: readonly PaperTemplate[], records: readonly PaperRecord[]): Paper[] {
  const byId = new Map(records.map((record) => [record.id, record]));
  const known = templates.map((template) => {
    const id = paperId(template.key);
    return paperOf({ ...template, id }, byId.get(id));
  });
  const own = records
    .filter(({ id, tpl }) => tpl === undefined && id !== OFFICE_ID)
    // Die Kennung ist zufällig: Nach ihr sortiert stehen sie auf beiden Geräten gleich, auch nach einer Änderung.
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((record) => paperOf({ id: record.id, group: 'own', steps: OWN_STEPS }, record));
  return [...known.filter(({ group }) => group !== 'office'), ...own, ...known.filter(({ group }) => group === 'office')];
}

/** Die Schritte nach einem Tipp auf den Haken: der nächste offene, bei fertigen fällt der letzte weg. */
export function stepsAfterTap(paper: Paper): string[] {
  return paper.next === undefined ? paper.done.slice(0, -1) : [...paper.done, paper.next];
}

/** Die Schritte, wenn genau `step` umgeschaltet wird. */
export function stepsToggled(paper: Paper, step: string): string[] {
  return paper.steps.filter((entry) => (entry === step ? !paper.done.includes(entry) : paper.done.includes(entry)));
}

/** Wo das Paar steht; die Sätze stehen unter `papers.stage`. */
export type PaperStage = 'start' | 'collect' | 'handIn' | 'waiting' | 'court' | 'clearance' | 'free' | 'married';

export interface PapersStanding {
  stage: PaperStage;
  /** Unterlagen, die bereitliegen, und wie viele es sind. Schritte beim Standesamt zählen nicht dazu. */
  ready: number;
  total: number;
  /** Die Unterlage, die als Nächstes dran ist; undefined, wenn alle bereitliegen. */
  upNext?: Paper;
  /** Einzelne Schritte aller Unterlagen. */
  stepsDone: number;
  stepsTotal: number;
}

/** Was der letzte erledigte Schritt beim Standesamt bedeutet. */
const STAGE_AFTER: Readonly<Record<string, PaperStage>> = {
  handIn: 'waiting',
  registration: 'court',
  exemption: 'clearance',
  clearance: 'free',
  ceremony: 'married',
};

/** Begonnenes zuerst, dann was in Vietnam zu besorgen ist, weil es am längsten braucht. */
function upNextOf(documents: readonly Paper[]): Paper | undefined {
  const open = documents.filter(({ next }) => next !== undefined);
  return open.find(({ done }) => done.length > 0) ?? open.find(({ abroad }) => abroad) ?? open[0];
}

export function papersStanding(papers: readonly Paper[]): PapersStanding {
  const documents = papers.filter(({ group, skipped }) => group !== 'office' && !skipped);
  const ready = documents.filter(({ next }) => next === undefined).length;
  const stepsDone = documents.reduce((sum, { done }) => sum + done.length, 0);
  const counts = {
    ready,
    total: documents.length,
    upNext: upNextOf(documents),
    stepsDone,
    stepsTotal: documents.reduce((sum, { steps }) => sum + steps.length, 0),
  };

  // Das Standesamt ist weiter als der Haken: Wer die Befreiung hat, hat auch abgegeben.
  const last = papers.filter(({ group, next }) => group === 'office' && next === undefined).at(-1)?.key;
  if (last) return { ...counts, stage: STAGE_AFTER[last]! };
  if (ready === documents.length) return { ...counts, stage: 'handIn' };
  // „Fangt mit Vietnam an“ rät zur Geburtsurkunde: nur, wenn sie wirklich gebraucht wird.
  return { ...counts, stage: stepsDone === 0 && counts.upNext?.key === 'birthVietnam' ? 'start' : 'collect' };
}

/** Die Frist für die Trauung und was mit ihr nicht stimmt. */
export interface Deadline {
  /** Der letzte Tag, an dem geheiratet werden kann. */
  until: Day;
  /** Der vereinbarte Trautermin. */
  ceremony?: Day;
  /** late: Der Termin liegt danach. past: Sie ist verstrichen. pressing: Sie läuft bald ab, und es gibt keinen Termin. */
  problem?: 'late' | 'past' | 'pressing';
}

/** Der Tag der standesamtlichen Trauung; undefined, solange kein Termin eingetragen ist. */
export function ceremonyDay(events: readonly EventRecord[]): Day | undefined {
  const event = events.find(({ id }) => id === paperEventId('ceremony'));
  return event && 'date' in event.on ? event.on.date : undefined;
}

/** undefined ohne Datum von Befreiung oder Mitteilung und nach der Trauung. */
export function deadlineOf(papers: readonly Paper[], events: readonly EventRecord[], today: Day): Deadline | undefined {
  if (papersStanding(papers).stage === 'married') return undefined;
  const ends = papers
    .filter(({ expires, next, day }) => expires && next === undefined && day)
    .map(({ day }) => addMonths(day!, VALID_MONTHS))
    .sort();
  const [until] = ends;
  if (!until) return undefined;
  const ceremony = ceremonyDay(events);
  // Ein Termin, der schon war, hat die Frist gehalten: Es fehlt nur der Haken.
  if (ceremony && ceremony <= until) return { until, ceremony };
  if (today > until) return { until, ceremony, problem: 'past' };
  if (ceremony) return { until, ceremony, problem: 'late' };
  return { until, ...(diffDays(today, until) <= PRESSING_DAYS && { problem: 'pressing' as const }) };
}
