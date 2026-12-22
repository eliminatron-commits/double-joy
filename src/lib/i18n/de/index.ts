import { common } from './common';
import { settings } from './settings';
import { overview } from './overview';
import { tasks } from './tasks';
import { budget } from './budget';
import { vendors } from './vendors';
import { guests } from './guests';
import { gifts } from './gifts';
import { seating } from './seating';
import { sync } from './sync';
import { template } from './template';
import { exports } from './exports';
import { update } from './update';
import { install } from './install';
import { lunar } from './lunar';
import { program } from './program';
import { lists } from './lists';
import { culture } from './culture';
import { calendar } from './calendar';
import { cards } from './cards';
import { search } from './search';
import { travel } from './travel';
import { papers } from './papers';

export const de = {
  common,
  settings,
  overview,
  tasks,
  budget,
  vendors,
  guests,
  gifts,
  seating,
  sync,
  template,
  exports,
  update,
  install,
  lunar,
  program,
  lists,
  culture,
  calendar,
  cards,
  search,
  travel,
  papers,
};

/** Form aller Sprachdateien; Deutsch ist die Vorlage. */
export type Dict = typeof de;
