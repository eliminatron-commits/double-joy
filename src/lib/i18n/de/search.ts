export const search = {
  title: 'Suche',
  placeholder: 'Alles durchsuchen',
  hint: 'Findet Namen, Aufgaben, Notizen und Telefonnummern. Tonzeichen könnt ihr weglassen.',
  noResults: 'Keine Treffer für „{query}“',
  noResultsHint: 'Ein Teil des Worts genügt. Ohne Tonzeichen geht es auch.',
  recent: 'Zuletzt geändert',
  count: { one: '{n} Treffer', other: '{n} Treffer' },
  limited: 'Die ersten {shown} von {total}',
  seats: { one: '{n} Platz', other: '{n} Plätze' },
  /** Schlüssel entsprechen den Arten in `lib/model/search.ts`. */
  groups: {
    task: 'Aufgaben',
    guest: 'Gäste',
    gift: 'Geschenke',
    vendor: 'Dienstleister',
    offer: 'Angebote',
    budgetItem: 'Budgetposten',
    event: 'Programm',
    list: 'Listen',
    listItem: 'Listeneinträge',
    table: 'Tische',
  },
};
