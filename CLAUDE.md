# Double Joy – Konventionen

iPhone-App ohne App Store (PWA auf dem Home-Bildschirm) zur Hochzeitsplanung für zwei Personen:
Svelte 5 + Vite + TypeScript, Daten in IndexedDB, Ende-zu-Ende-verschlüsselter Abgleich über einen
Cloudflare Worker mit D1, Oberfläche Deutsch und Vietnamesisch. Der verbindliche Plan steht in
`PLAN.md`, der Stand in `PROGRESS.md`, die Akzeptanzkriterien mit Status in `tests.json`.

## Arbeitsweise

- Genau den Umfang der Phase bauen: keine zusätzlichen Features, Abstraktionen, Konfigurierbarkeit,
  Fehlerbehandlung für unmögliche Fälle oder Doku, die nicht verlangt ist. Ideen kommen in `PROGRESS.md`.
- Abweichungen vom Plan: anhalten, Problem und Optionen nennen, Entscheidung des Auftraggebers abwarten,
  `PLAN.md` anpassen und eine Zeile ins Änderungslog. Kleinigkeiten ohne Folgen nur ins Änderungslog.
- Tests prüfen die Lösung, sie definieren sie nicht: keine hartcodierten Werte für Testfälle; Tests
  werden nicht gelöscht oder abgeschwächt, um sie grün zu bekommen.
- Jede Änderung an ausführbarem Code mit einem echten Check prüfen (Abschnitt „Checks“).
- Vor schwer umkehrbaren oder nach außen sichtbaren Schritten fragen (Push auf `main`, Löschen, Deploy).
  Zwischenstände dürfen ohne Rückfrage auf den Sitzungs-Branch.
- Parallele Bauarbeit nur über die Subagenten `builder` und `fliessband`, nie über `general-purpose`.
- `PROGRESS.md`, `tests.json` und Git aktuell halten; temporäre Hilfsdateien am Phasenende entfernen.

## Öffentliches Repo: keine personenbezogenen Daten

Keine echten Namen, Adressen, Telefonnummern, E-Mail-Adressen, Konto-Kennungen oder Zugangsdaten –
auch nicht in Tests, Vorlagen, Screenshots, `PLAN.md` oder `PROGRESS.md`. Testdaten heißen
erkennbar erfunden („Gast Eins“, „Mẫu Ắng“). Secrets stehen nur in den Repo-Secrets von GitHub.
Die Adresse des Sync-Servers kommt als Build-Variable `VITE_SYNC_URL`, nicht aus dem Repo.

## Checks

| Befehl | Zweck |
|---|---|
| `npm run check` | svelte-check und TypeScript für App, Service Worker, Konfiguration, E2E |
| `npm test` | Vitest: `tests/unit` (node), `tests/component` (jsdom), `worker/test` (workerd) |
| `npm run e2e` | Playwright: `webkit-iphone` (Pflicht), `chromium-touch` (echte Touch-Eingabe) |
| `npm run build` | Produktions-Build nach `dist/` |
| `npm run check:webkit` | scheitert laut, wenn WebKit fehlt (`scripts/setup-webkit.sh` stellt es bereit) |
| `npm run check:tests-json` | jede Kriteriums-Kennung aus `PLAN.md` steht mit Status in `tests.json` |

Feste Versionen (`package.json`) werden nicht nebenbei angehoben: TypeScript bleibt 6.0.x
(7.0 bricht svelte-check), `@playwright/test` bleibt exakt 1.63.0 (passt zu den Browsern).

## Ordner

```
src/lib/model/    Typen, Kennungen, Geld, Kalendertage, Migration, Auswertungen (selectors.ts, focus.ts, pricing.ts,
                  instalments.ts, forecast.ts, papers.ts)
src/lib/db/       IndexedDB (idb.ts) und der reaktive Speicher (store.svelte.ts)
src/lib/i18n/     t(), Formate; de/<modul>.ts und vi/<modul>.ts je Namensraum
src/lib/ui/       Grundkomponenten und Navigation (nav.svelte.ts)
src/lib/pwa/      Update-Ablauf        src/lib/sync/   Code, Krypto, Abgleich
src/lib/rates/    Wechselkurs          src/lib/export/ JSON, CSV, Kalenderdatei, Teilen
src/lib/lunar/    Mondkalender         src/lib/template/ Vorlagen, Bräuche, Sätze
src/lib/pdf/      PDF (nachgeladen)    src/lib/seating/ Ziehen per Touch, Sitzvorschlag
src/lib/cards/    Einladungskarte      src/assets/lack/ Bildebenen (erzeugt aus assets-src/*.py)
src/screens/<modul>/   Bildschirme; index.ts meldet Startseite und Unterseiten an registry.ts
worker/           Cloudflare Worker, D1-Migrationen, eigene Tests
tests/unit · tests/component · e2e (helpers/ mit Layout-Prüfungen)
```

## Benennung und Stil

- Code-Bezeichner englisch, Kommentare und Testnamen deutsch. Dateien: Komponenten `PascalCase.svelte`,
  Module `kebab-case.ts`, Module mit Runen `*.svelte.ts`.
- Svelte 5 mit Runen (`$state`, `$derived`, `$props`, Snippets); keine Stores aus `svelte/store`.
- Kommentare erklären das Warum (iOS-Eigenheit, Abgleichsregel), nicht das Was.

## Daten

- Jeder Datensatz: `id`, `type`, `updatedAt`, `deleted`. Schreiben nur über `store` (`create`,
  `update`, `remove`, `createIfAbsent`); er speichert sofort und reiht für den Abgleich ein.
- Änderungen immer als Teil-Änderung (`update` mit den geänderten Feldern) – unbekannte Felder bleiben erhalten.
- Löschen in Formularen läuft über `removeWithUndo` (`toast.svelte.ts`): keine Rückfrage, dafür „Rückgängig“.
- Löschen setzt die Löschmarke ohne Inhalte. Kein Kaskadieren: Ein Datensatz zählt überall nur, wenn
  er und sein Elterndatensatz bestehen (Zahlung → Posten, Angebot → Dienstleister, Geschenk und
  Sitzplatz → Gast). Diese Regel steht einmal in `selectors.ts`; Bildschirme rechnen nicht selbst.
- Einzelstücke haben feste Kennungen (`ids.ts`) und entstehen erst durch eine Nutzeraktion; gelesen
  wird mit Vorgabewerten. Vorlagen-Einträge entstehen über `createIfAbsent` mit Zeitstempel 1.
- Ein Budgetposten ohne Titel ist der Anteil seiner Kategorie: Gezeigt wird immer der ausgerechnete Rest, und
  seine Frist gilt für jeden Posten darin ohne eigene (`shares.ts`). Nichts davon wird fortgeschrieben. Bildschirme und Exporte
  nehmen deshalb `plannedItems()`; den gespeicherten Posten braucht nur das Formular.
- Aufgaben zeigen Bildschirme über `plannedTasks()`: Stand (`task-standing.ts`) und Tag (`plan-days.ts`) sind abgeleitet und
  werden nie gespeichert. Es gibt eine Personenzahl (`head()`), Schätzung eingerechnet.
- Beantworten beide iPhones gleichzeitig verschiedene Fragen, gewinnt je Datensatz der spätere: Unabhängige Angaben sind
  deshalb eigene Einzelstücke (`estimate`, `savings`), nicht Felder von `wedding`.
- Mitgelieferte Unterlagen (`template/papers.ts`) gelten ohne Datensatz; er entsteht mit der ersten Änderung (`changePaper`). Gelesen wird
  über `papers()`, Stand und Frist stehen in `model/papers.ts`. Termine dazu haben feste Kennungen (`paperEventId`) und keinen Titel.
- „Bezahlt“ trägt über `settle.ts` ein: feste Kennung je Rate und `parts` (beglichene Raten). Beglichenes geht nie wieder auf.
- Beträge sind ganze Zahlen in kleinster Einheit (Cent, Đồng) in der eingegebenen Währung; umgerechnet
  wird nur für die Anzeige (`money.ts`). Kurs = VND je 1 EUR.
- Kalendertage sind Zeichenketten `JJJJ-MM-TT` (`dates.ts`), nie `Date` mit Uhrzeit.
- Schema geändert? Neues optionales Feld: nichts weiter. Neuer Typ, neuer Aufzählungswert oder geänderte
  Bedeutung: `SCHEMA_VERSION` erhöhen, Schritt in `migrations.ts`, Fixture und Test ergänzen.
- Texteingaben haben Längengrenzen (`MAX_LENGTH`), damit ein Datensatz die Servergrenze nie erreicht.

## Texte und Formate

- Kein sichtbarer Text in Komponenten oder Modulen: alles über `t('namensraum.schlüssel')` bzw. `tn()`.
  Deutsch ist die Vorlage, Vietnamesisch muss dieselben Schlüssel haben (Typecheck und Test prüfen das).
- Zahlen, Währungen und Datum nur über `src/lib/i18n/format.ts`; formatierte Texte nie zurücklesen.
- Texte werden beim Speichern nach NFC normalisiert (im Speicher), nie während des Tippens im Feld.
- Suche vergleicht ohne Groß/Klein und ohne Tonzeichen.
- Text in der jeweils anderen Sprache (Karten, Sätze) über `inLocale`, nie durch Umschalten der App-Sprache.

## Oberfläche

- App-Hülle: eine Flex-Spalte in `100dvh`, ein innerer Scrollbereich, Tab-Leiste als normales Kind.
- Hinter Uhr und Dynamic Island liegt auf jedem Bildschirm und Sheet das tiefrote Band (weiße Systemschrift).
- Safe Area nur über `--safe-top/-right/-bottom/-left`; `env(safe-area-inset-*)` steht allein in `app.css`.
- Farben nur über Tokens. Auf hellem Grund ist Gold Flächen und Linien vorbehalten; als Schrift gibt es `--c-gilt`
  nur auf Lack. Nur helles Farbschema. Kein Doppelglück-Zeichen als Bild.
- Schmuckschrift Viaoda Libre nur ab 24 px und nie für ₫; Lesetext Be Vietnam Pro. Keine Versalien-Labels, keine „→“.
- Bewegung nur als Antwort auf eine Aktion (Ausnahme: das Lackbild der Startseite, ruht außer Sicht). Beim Seitenwechsel
  ist nur die alte Seite eine View-Transition-Ebene.
- Die Scrollstellung je Seite merkt sich `nav.svelte.ts`; Zustand, der eine Rückkehr überleben soll (Tag, Auswahl), steht
  in den Parametern der Seite.
- Zeigt ein Knopf nur Kürzel, steht sein Name als `.visually-hidden`-Text darin und das Kürzel trägt `aria-hidden`;
  ein abweichendes `aria-label` besteht die Prüfung nicht.
- Eingaben mindestens 16 px, Tap-Ziele mindestens 44 px, Übergänge achten `prefers-reduced-motion`: Dort sind Animationen
  ganz aus, nie nur auf eine Dauer nahe null gekürzt (WebKit lässt Sheets sonst im Startbild stehen, also unsichtbar).
- Formulare liegen in `Sheet` (volle Höhe, Aktionen in der Kopfzeile, Formularbereich scrollt).
- Externe Adressen nur als `<a target="_blank" rel="noopener">`.
- Navigation ist Zustand (`nav.svelte.ts`); keine URL-Änderungen, keine Router-Bibliothek.

## Verbotene Ansätze

- `localStorage`/`sessionStorage` für Daten · `position: fixed` für die Tab-Leiste oder Leisten am unteren Rand
- `setPointerCapture`, `draggable`, dynamisch geändertes `touch-action` beim Ziehen
- WOFF2 als PDF-Schrift (ergibt leere Seiten) · `updateViaCache: 'all'` · automatisches `skipWaiting`
- `await` von Nicht-IndexedDB-Arbeit innerhalb einer Transaktion (erst ver-/entschlüsseln, dann schreiben)
- `window.open`/`location.href` für Dateien oder externe Adressen; das App-Fenster nie auf eine Blob-Adresse leiten
- Debug-Bildschirme oder `window`-Haken für Tests · Pixelvergleiche von Screenshots
- Den Paar-Code in Adressen, Anfragen, Protokollen oder Sicherungen

## Eingefroren ab der ersten Installation

Änderungen an diesen Werten können die installierte App von ihren Daten trennen und brauchen eine
Entscheidung des Auftraggebers: Repo-Name und Basispfad `/double-joy/`, Manifest `id`, `scope`,
`start_url`, der Name der Datenbank (`double-joy`), `apple-mobile-web-app-status-bar-style`,
`viewport`-Angabe, das Format der verschlüsselten Datensätze und die Ableitung aus dem Paar-Code.

## Tests in WebKit (Playwright 1.63, WebKit 26.6 unter Linux)

- Offline nie mit `setOffline` plus Neuladen (WebKit-Fehler), sondern über einen nicht erreichbaren Server.
- Standard ist `serviceWorkers: 'block'`: Sobald ein Service Worker die Seite steuert, greifen
  `page.route`-Attrappen nicht mehr. Nur die Update-Specs erlauben den Service Worker.
- Nach einem Update nie auf `controller.state === 'activated'` warten; WebKit sucht 1 s nach jeder
  Navigation selbst nach Updates.
- `navigator.share`, Kamera und Standalone-Modus fehlen und werden im Test ersetzt.
- Ziehen: in WebKit mit nachgebildeten Touch-Ereignissen, in Chromium (`@realtouch`) mit echter Eingabe über CDP.
- Jeder neue Bildschirm und jedes Sheet bekommt `expectScreenOk` (Überdeckung, Band, Tap-Ziele,
  abgeschnittener Text, Schriftgröße der Eingaben) in beiden Sprachen.
- Fristen hängen am Kalendertag des Geräts: Tests setzen Uhr und Zeitzone fest (`process.env.TZ`, `page.clock`).
- Auf Animationen nur über `settled` warten (`e2e/helpers/settled.ts`); das Lackbild läuft endlos.
- Feste Ports: Vorschau 4173, Pages-ähnlicher Server 4174, Worker 8787. Subagenten starten kein Playwright.
