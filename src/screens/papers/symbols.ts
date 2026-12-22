// Ein Bild je Unterlage und je Schritt beim Standesamt, im 24er Raster der Icons.

const PAGE = 'M6 3.5h8.5l3.5 3.5v13.5H6v-17ZM14.3 3.7v3.6H18';

const PATHS: Readonly<Record<string, string>> = {
  // Blatt mit Zeilen und Stift
  application: 'M13 20.5H5.5v-17H14L17 6.5V10M8.5 9.5h5M8.5 13h3M13.5 17.5l6-6 2 2-6 6-2.5.5.5-2.5Z',
  // Blatt mit Unterschrift
  courtCosts: `${PAGE}M9 10h6M9 13h3M8.7 17.3c1.5-2.2 2.2-1.8 1.9-.3-.2 1 .8.9 1.4.1.5-.7 1.1-.6 1.2 0 .1.5 1 .4 2 .1`,
  idCard: 'M3.5 6h17v12.5h-17V6ZM8.3 11.8a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4ZM5.7 15.7a2.7 2.7 0 0 1 5.3 0M13.5 9.5h4.5M13.5 12.5h4.5M13.5 15.5h2.5',
  // Aufgeschlagenes Register
  birthGerman: 'M12 6.5C10 5 7 4.7 3.5 5v13.5c3.5-.3 6.5 0 8.5 1.5 2-1.5 5-1.8 8.5-1.5V5C17 4.7 14 5 12 6.5ZM12 6.5V20M6 9.3c1.2 0 2.2.1 3.3.5M6 12.5c1.2 0 2.2.1 3.3.5M14.7 9.8c1.1-.4 2.1-.5 3.3-.5M14.7 13c1.1-.4 2.1-.5 3.3-.5',
  passport: 'M5.5 3.5h13v17h-13v-17ZM12 14.2a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4ZM8.3 10.5h7.4M12 6.8c-1.9 2.1-1.9 5.3 0 7.4M12 6.8c1.9 2.1 1.9 5.3 0 7.4M9 17.5h6',
  residence: 'M3.5 6h17v12.5h-17V6ZM6.5 14.5v-3.3L9.3 9l2.7 2.2v3.3H6.5ZM14.5 9.5h3.5M14.5 12.5h3.5M6.5 16.3h11',
  // Urkunde mit Stern
  birthVietnam: `${PAGE}m-6 2.7 1.1 2.3 2.5.3-1.9 1.7.5 2.5-2.2-1.3-2.2 1.3.5-2.5-1.9-1.7 2.5-.3L12 10ZM9.5 18h5`,
  // Urkunde mit einem einzelnen Ring
  single: `${PAGE}M12 16.3a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM10.8 9l1.2-1.3L13.2 9 12 10.3 10.8 9`,
  // Vertretung mit Fahne
  consular: 'M4 20.5h16M5.5 20.5v-8h13v8M4.5 12.5h15M8.5 15v5.5M12 15v5.5M15.5 15v5.5M12 12.5v-9M12 4h5l-1.3 1.7L17 7.5h-5',
  // Amtsgebäude
  office: 'M3.5 20.5h17M5 20.5V10M19 20.5V10M3.5 10 12 4.5 20.5 10h-17ZM8.5 10v10.5M15.5 10v10.5M10.5 20.5v-5h3v5',
  // Hausbriefkasten
  handIn: 'M4.5 8.5h15v12h-15v-12ZM7.5 12h9M8.5 8.5v-5h7v5M10.5 6h3M9 16.5h6',
  registration: 'M5 6.5h14v13H5v-13ZM5 10.5h14M9 4v4M15 4v4M9 15l2 2 4-4',
  // Waage
  exemption: 'M12 4v16.5M8 20.5h8M5.5 7h13M12 4.5 12 7M5.5 7 3 13h5L5.5 7ZM18.5 7 16 13h5l-2.5-6M3 13a2.5 2.5 0 0 0 5 0M16 13a2.5 2.5 0 0 0 5 0',
  // Geöffneter Brief mit Haken
  clearance: 'M3.5 10v10h17V10L12 4 3.5 10ZM3.5 10l8.5 6 8.5-6M9.3 9.8l1.9 1.9 3.5-3.7',
  // Zwei Ringe
  ceremony: 'M9 18.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM15 18.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM7.5 5 9 3.5 10.5 5 9 6.5 7.5 5',
};

/** Eigene Unterlagen zeigen ein schlichtes Blatt. */
const PLAIN = `${PAGE}M9 11h6M9 14h6M9 17h3.5`;

export function paperSymbol(key: string | undefined): string {
  return (key && PATHS[key]) || PLAIN;
}
