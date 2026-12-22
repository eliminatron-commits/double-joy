# PROGRESS

Stand: 22.12.2026 · Phase 9 „Papierkram fürs Standesamt“ ist gebaut, geprüft und ausgeliefert (Version 1.2.0). Gearbeitet wird auf dem Sitzungs-Branch
`claude/pensive-tesla-o5685p`, von dort geht jeder geprüfte Stand auf `main`; jeder Push auf `main` liefert aus.

## Kurzfassung

Aus der schlichten Listen-App ist ein Planungsbuch geworden: eigene Gestaltung nach der vietnamesischen Lackmalerei,
eine lebende Startseite, dazu Mondkalender mit guten Tagen, Festprogramm mit Live-Ansicht, Termine mit Dienstleistern,
Listen, Bräuche und Sätze, Anreise und Essen, Sitzvorschlag, Suche über alles, Budget je Person und je Tisch,
Budgetvorschlag aus einer Summe mit dauerhaft sichtbarem Rahmen und fertige Anfragen an Dienstleister auf Vietnamesisch oder Deutsch.
Seit Phase 8 führt die App: Die Startseite sagt, ob das Paar im Plan liegt und was diese Woche dran ist, Aufgaben haken
sich selbst ab, eine geschätzte Gästezahl trägt Budget und Tische, Angebote zeigen den Endpreis, Posten haben Raten,
und „Reicht das Geld?“ bekommt Monat für Monat eine Antwort.
Mit Phase 9 kommt der Papierkram für die Trauung in Deutschland dazu: jede Unterlage mit ihren Schritten, die Frist nach der
Befreiung und eine Nachricht an die Familie in Vietnam.
Unverändert: Daten auf dem Gerät, Abgleich Ende-zu-Ende-verschlüsselt, alles offline, Deutsch und Vietnamesisch.
Was nur ein iPhone oder ein Mensch prüfen kann, steht im nächsten Abschnitt.

## Wartet auf den Auftraggeber (in dieser Reihenfolge)

1. **Beide iPhones aktualisieren** (Hinweis „Neue Version“ antippen; danach steht in den
   Einstellungen „Version 1.2.0“), erst dann koppeln. Das Datenformat hat mit Phase 9 Version 6: Solange nur
   ein Gerät aktualisiert ist, zeigt das andere „Update nötig“ und wartet; Daten gehen dabei nicht verloren.
2. **Gerätelisten Phase 7, 8 und 9** in `GERAETELISTE.md` durchgehen, dazu die Listen der Phasen 2 bis 5, soweit noch offen
   (Koppeln der beiden iPhones: Phase 3).
3. **Vietnamesische Texte und die Vorlage gegenlesen** (Tabelle unten; Bräuche, Sätze, Programm und Kalender in der App).
4. **Kalender vergleichen:** drei bekannte Tage mit einem gedruckten vietnamesischen Kalender (Tagesstern, gute Stunden).
5. Modell, iOS-Version und Anzeigezoom des zweiten iPhones nennen (bestimmt die Startbild-Klassen).
6. Nutzungsbedingungen von open.er-api.com lesen (zweite Kursquelle, Quellenhinweis steht in der App).
7. Optional: Setup-Skript für die Cloud-Umgebung „double-joy“ (Teilschritt 1.13).
8. **Definition of Done bestätigen.**

## Bericht Phase 9

Anlass war der Wunsch des Auftraggebers mit dem Merkblatt eines Standesamts. Erinnerungen aufs iPhone hat er abgelehnt; sie
bleiben Nicht-Ziel.

### Checks des letzten Laufs

Lokal auf dem ausgelieferten Stand (22.12.2026); der Workflow auf `main` war ebenfalls grün, und die Live-App lief in WebKit ohne Fehler
bis ins Formular einer Unterlage:

| Check | Ergebnis |
|---|---|
| `npm run check` | 0 Fehler, 0 Warnungen |
| `npm test` | 2.168 bestanden (Modell, Oberfläche, Worker) |
| `npm run build` und `scripts/check-build.mjs` | in Ordnung, 29 Dateien im Precache, 2.247 KiB |
| `npm run e2e` | 228 bestanden (WebKit im iPhone-Maß, Chromium mit echter Touch-Eingabe), keiner übersprungen |
| `scripts/check-secrets.mjs` | keine Zugangsdaten oder personenbezogenen Angaben, auch nicht in der Historie |
| `scripts/check-tests-json.mjs` | 100 Kriterien: 92 erfüllt, 3 offen, 5 beim Auftraggeber |

### Was geprüft wurde und wie

- **Vier unabhängige Prüfer** (Verhalten, Fachinhalt, vietnamesische Texte, Gestaltung), jeder Fund von einem zweiten
  gegengeprüft: 42 Funde, 37 bestätigt, einer unklar, vier widerlegt. Die bestätigten sind behoben;
  14 neue Tests dazu scheitern am alten Stand. Eine Nachprüfung der Korrekturen brachte zwölf weitere Funde (drei wichtige, alle in
  Texten), auch sie sind behoben; diese letzte Runde ist nur durch die Tests geprüft, nicht noch einmal unabhängig.
- **Die wichtigsten Funde:** Die deutsche Vertretung verlangt schon für die Legalisation eine Übersetzung; eine Apostille aus Vietnam
  gilt in Deutschland nicht (Einspruch von 2026); die Ledigkeitsbescheinigung muss die Heirat und die andere Person nennen und verfällt
  nach sechs Monaten; wer sie für das Paar beantragt, braucht eine Vollmacht; die Befreiung läuft vor der Mitteilung ab. Ein nur geöffnetes und geschlossenes Formular überschrieb die
  neue Notiz des anderen iPhones.
- **Quellen:** Merkblatt des Standesamts, Seiten der deutschen und vietnamesischen Vertretungen, Merkblätter zweier
  Oberlandesgerichte, § 1309 BGB, § 13 PStG. Die Amtsseiten ließen sich aus der Cloud-Umgebung nicht öffnen und wurden nur
  über Suchergebnisse gelesen.

### Offene Punkte aus Phase 9

- Haken beide iPhones vor dem nächsten Abgleich dieselbe Unterlage ab, gewinnt die spätere Änderung ganz (Regel wie überall).
- Die sechs Monate der Ledigkeits- und der Konsulatsbescheinigung stehen im Text; die App rechnet nur mit Befreiung und Mitteilung.
- Der Link zum Merkblatt der deutschen Vertretung ist je Sprache einmal am iPhone zu öffnen. Dabei nachsehen, wo vorbeglaubigt wird:
  Seit Mai 2026 dürfen das wohl auch Ämter in weiteren Städten; die App nennt nur Hanoi und Ho-Chi-Minh-Stadt.

## Bericht Phase 8

Anlass waren fünf unabhängige Kritiker, die den Nutzen der App bewertet haben; der Auftraggeber hat daraus Paket 1
(„Die App führt euch“) und Paket 2 („Saal und Geld“) freigegeben.

### Checks des letzten Laufs

Lokal auf dem ausgelieferten Stand (22.12.2026):

| Check | Ergebnis |
|---|---|
| `npm run check` | 0 Fehler, 0 Warnungen |
| `npm test` | 2.103 bestanden (Modell, Oberfläche, Worker) |
| `npm run build` und `scripts/check-build.mjs` | in Ordnung, 29 Dateien im Precache, 2.195 KiB |
| `npm run e2e` | 221 bestanden (WebKit im iPhone-Maß, Chromium mit echter Touch-Eingabe), keiner übersprungen |
| `scripts/check-secrets.mjs` | keine Zugangsdaten oder personenbezogenen Angaben, auch nicht in der Historie |
| `scripts/check-tests-json.mjs` | jede Kennung aus `PLAN.md` steht mit Status in `tests.json` |

### Was geprüft wurde und wie

- **Drei Prüfrunden** mit unabhängigen Prüfern nach dem Bau (Geld, Abgleich, Führung); die zweite brachte 18 Funde, die
  dritte 7. Alle sind behoben und haben einen eigenen Test, bis auf den ersten der offenen Punkte unten.
  Die wichtigsten Funde: Beantworteten beide iPhones gleichzeitig verschiedene Fragen, ging eine Antwort verloren
  (Schätzung und Rücklage sind jetzt eigene Datensätze); eine bezahlte Rate stand nach einer neuen Gästezahl wieder als
  überfällig da (Zahlungen merken sich, welche Raten sie tragen); zweimal „Bezahlt“ auf zwei Geräten zahlte doppelt;
  „Es reicht“ stand da, obwohl ein Saalpreis je Tisch noch auf die Gästezahl wartete; nach dem Fest drängte „Saal buchen“.
- **Ratenrechnung:** Ein Test über 3.000 erzeugte Abläufe prüft nach jedem Schritt, dass alles Offene zusammen den Rest
  ergibt und Beglichenes zu bleibt. Dazu liefen einmalig 40.000 Abläufe mit beiden Währungen, neuen Kursen und
  Vereinbarungen sowie 1.900 Abläufe zum Koppeln zweier Bestände, ohne offenen Fund.
- **Rechnungen von Hand:** Endpreis je Tisch mit Mindestzahl, Zuschlag, Service und Steuer sowie der Monatsblick stehen mit
  Rechenweg in `e2e/money.spec.ts`.

### Offene Punkte aus Phase 8

- Hochzeitsdatum, Namen, Budgetrahmen und Planbeginn stehen in einem Datensatz. Ändern beide iPhones vor dem nächsten
  Abgleich Verschiedenes davon, gewinnt die spätere Änderung ganz (mit Netz ein Fenster von Sekunden).
- Wer auf den Anteil einer Kategorie mehr zahlt, als davon übrig ist, sieht in „Reicht das Geld?“ den Überschuss
  zusätzlich zu den übrigen Posten: Die Vorschau rechnet dann auf der sicheren Seite.
- Ein Gast, der erst beim Zählen der Umschläge angelegt wird, gilt als Absage und senkt eine offene Schätzung um eins.
- Koppelt ihr nach „Kopplung lösen“ über einen ganz neuen Code neu, gelten die Bestände wieder als zwei fremde: Was in der
  Zwischenzeit aus dem Budget-Start gelöscht wurde, kommt vom anderen iPhone zurück (Bestehendes schlägt Gelöschtes).
- Eine Schätzung lässt sich ändern und mit „Liste vollständig“ beenden, aber nicht entfernen.
- Ändert sich ein Angebot nach dem Buchen, bleibt der Budgetposten, wie er ist; Preis und Preisform dort von Hand ändern.

## Bericht Phase 7

### Checks des letzten Laufs

Lokal auf dem ausgelieferten Stand (22.12.2026):

| Check | Ergebnis |
|---|---|
| `npm run check` | 707 Dateien, 0 Fehler, 0 Warnungen |
| `npm test` | 75 Testdateien, 1522 Tests grün (Logik, Komponenten, Worker gegen lokale D1) |
| `npm run build` und `scripts/check-build.mjs` | gebaut; 29 Dateien (2.107 KiB) im Precache; PDF und QR werden nachgeladen |
| `npm run e2e` | 205 Tests grün (`webkit-iphone` und `chromium-touch`); Leistungstest mit 300 Gästen: Liste nach 127 ms, Bildabstand beim Scrollen 16,8 ms (95 %) |
| `scripts/check-secrets.mjs` | kein Fund in 533 Dateien und der Historie |
| `scripts/check-tests-json.mjs` | jede Kennung aus `PLAN.md` steht mit Status in `tests.json` |

### Was geprüft wurde und wie

- **Fehlersuche** (ein Finder je Bereich, jeder Fund gegengeprüft): 31 bestätigte Funde, alle behoben, jeder mit Test.
- **Kritikerrunde an Bildschirmfotos** beider Sprachen (Gestaltung, Informationsgrafik, Kultur und Inhalt,
  Vietnamesisch, Alltag des Paars): 40 Funde, bei der Gegenprüfung alle bestätigt, alle behoben. Die wichtigsten:
  „kein traditioneller Vorbehalt“ stand da, obwohl das Kim-Lâu-Alter der Braut nicht geprüft war; der Tết-Tag galt als
  guter Hochzeitstag; Vorlagen-Aufgaben zeigten im Formular „Kein Datum“; nach einer Anzahlung verschwand der offene
  Rest aus den Terminen; das zweite iPhone bekam auf der Startseite keinen Weg zum Koppeln angeboten; die
  Lernsätze der vietnamesischen Ansicht waren wörtlich übersetztes Deutsch.
- **Budget-Start, Rahmen und Anfragen** kamen danach dazu und bekamen eigene Runden: eine Kritikerrunde an Fotos und fünf
  Gegenprüfungen von Rechnung und Koppeln mit zusammen 49 Funden. Behoben sind alle bis auf zwei bewusste Entscheidungen:
  Wer dem Anteil einer Kategorie einen eigenen Titel gibt, macht daraus einen eigenen Posten, der voll zählt; und wer
  eine Sicherung einspielt, bevor er koppelt, kann einen gelöschten Posten zurückbekommen (siehe unten). Die wichtigsten:
  Der gespeicherte Rest lief nach Preisänderungen auseinander (Rest, Frist und „ganz bezahlt“ werden jetzt immer
  ausgerechnet); und war beim Koppeln nur eines der iPhones aktualisiert, gingen Namen, Ort und Budgetrahmen verloren.
- **Offline:** WebKit beendet eine Update-Suche ohne Netz gelegentlich nie. Die App gibt sie jetzt nach zehn Sekunden auf
  und lässt sich erneut fragen. Der Offline-Ablauf läuft im Test mit einem Profil auf der Platte wie auf dem iPhone; im
  flüchtigen Testprofil verlor WebKit nach dem Neuladen gelegentlich den gesamten Speicher der Seite.

- **„Bewegung reduzieren“:** Der erste Lauf auf GitHub hielt die Auslieferung an, weil beim Koppeln ein Blatt unter dem
  Bildschirm stehen blieb. Ursache war ein WebKit-Fehler bei Animationen mit einer Dauer nahe null (nachgestellt mit
  3000 Öffnungen). Sie sind dort jetzt ganz aus; mit normaler Bewegung blieb keines von 960 stehen.
- **Testhelfer `settled`:** Der zweite Lauf auf GitHub blieb im Test des Festtags stehen, ohne Fehler in der App: Der
  Helfer wartete auf das Ende der Boote, die die App außer Sicht anhält. Er sieht jetzt Bild für Bild nach
  (nachgestellt: vorher 4 von 4 Versuchen hängend, danach keiner).

### Offene Punkte aus Phase 7

- **Einladungskarten** sind gebaut, aber auf Wunsch des Auftraggebers nicht weiter bearbeitet: ohne eigene Tests und ohne
  Station im Bildschirm-Register (P7-A5).
- Gelöschte Vorlagen-Einträge kommen auch nach dem Einspielen einer alten Sicherung nicht zurück (Löschmarke gewinnt).
- Wer auf einem neuen iPhone erst eine Sicherung einspielt und dann koppelt, bekommt einen Posten des Budget-Starts
  zurück, den das andere seither gelöscht hat (selten; noch einmal löschen genügt). Besser nur koppeln.
- Nach „Neuer Code“ kann ein Hochzeitsfeld zurückkommen, das genau zwischen Umzug und erneutem Scannen geleert wurde
  (sehr selten; einmal neu leeren genügt).
- Wird ein Dienstleister umbenannt, während das andere iPhone offline an einem seiner Termine arbeitet, gewinnt die
  spätere Änderung am Termin ganz.
- Schon geladene Listen bekommen Einträge, die eine spätere Version der Vorlage ergänzt, nicht nachgereicht.
- Ein Gast, der erst beim Zählen der Umschläge angelegt wird, steht als „Abgesagt“ in der Gästeliste (er zählt nicht mit).
- Ein Termin am Hochzeitstag selbst könnte in der Auswahl der Einladungskarten stehen.
- Die Gäste-CSV enthält Telefon, Ernährung und Einladungsdatum nicht.
- CSV und PDF sprechen von „Soll“ und „Ist“, die Bildschirme von „Plan“ und „Bezahlt“.
- Kim Lâu, Tam nương, Nguyệt kỵ und Tagesstern folgen der verbreiteten Zählweise; Familien und Regionen zählen teils anders.

## Abschlussbericht (Phase 6, Stand 17./18.12.2026)

### Checks am Ende von Phase 6

Lokal auf dem Stand `671e40b` (17.12.2026), in dieser Reihenfolge:

| Check | Ergebnis |
|---|---|
| `npm run check` | 488 Dateien, 0 Fehler, 0 Warnungen (svelte-check und alle TypeScript-Projekte) |
| `npm test` | 34 Testdateien, 628 Tests grün (Logik, Komponenten, Worker gegen lokale D1) |
| `npm run build` und `scripts/check-build.mjs` | 15 Dateien im Precache, 1.122 KiB; PDF und QR werden nachgeladen |
| `npm run e2e` | 141 Abläufe grün: 137 in WebKit (iPhone 440×956), 4 in Chromium (zweimal Ziehen mit echter Touch-Eingabe, einmal PDF-Darstellung, einmal die Messung mit 300 Gästen) |
| `scripts/check-secrets.mjs` | kein Fund in 289 Dateien und der Historie |
| `scripts/check-agents.mjs` | fünf Subagenten in Ordnung |
| `scripts/check-tests-json.mjs` | 65 Kriterien (P3-A8 entfiel am 18.12.), jede genannte Datei vorhanden |
| Lighthouse (mobil, gebauter Stand) | Leistung 96–98, Barrierefreiheit 100, Best Practices 100 (gemessen vor den Korrekturen aus dem dritten Review) |

Nach dem Entfernen der Profile (18.12.2026, Schema-Version 2) lokal: `npm run check` 0 Fehler, `npm test` 624 grün
(darunter die Fixture Schema 1 mit den echten Migrationsschritten beim Laden, Einspielen und Abgleich), Build 15 Dateien
im Precache (1.131 KiB), `npm run e2e` 140 grün (der Ablauf zu Profilnamen entfiel), `check-secrets` ohne Fund. Zwei
unabhängige Prüfer: der erste fand den leeren Raum beim Code-Erzeugen ohne Profil (behoben), der zweite nur Kleinigkeiten
(behoben, darunter ein Test für die Migration beim Abgleich, der ohne den Migrationsschritt scheitert).

Nach dem Motivwechsel (`1f5efb3`, neue Icons und Startbilder) lokal erneut: `npm run check` 0 Fehler, `npm test`
628 grün, Build 15 Dateien im Precache (1.137 KiB), `npm run e2e` 141 grün, `check-secrets` ohne Fund.

Im Workflow (GitHub Actions, Sitzungs-Branch; ohne die Messung, also ein Ablauf weniger) lief jeder gepushte
Stand, seit es den Workflow gibt (ab „Phase 2“). Die Commits „Phase 2“ (`8e1258c`) und „Phase 4: Listenmodule“
(`405a717`) gingen jeweils zusammen mit dem nächsten Commit hinaus und bekamen keinen eigenen Lauf; geprüft und
grün war dort der Folgestand (`ef9e921`, `2c94c51`). Rot waren zwei Zwischenstände, deren Browser-Abläufe noch
nicht nachgezogen waren (`8ab263e`, `a9e1273`). Zuletzt grün: der geprüfte Stand `671e40b` (Lauf 50149064714: 628 Vitest-Tests und 140 Abläufe).
Ausgeliefert wird vom Sitzungs-Branch nichts (nur von `main`).

Auf `main` (seit 17.12.2026): Lauf 50171323853 für `45c3a35` (erster Deploy, Ausliefern nach dem Einschalten von
Pages neu gestartet) Lauf 50174600758 für `669f025` und Lauf 50176102248 für `373717b` (beide automatisch ausgeliefert). Live-Prüfung am 17.12.2026 in WebKit (iPhone 440×956) mit offenem Fenster auf `45c3a35`: siehe Teilschritt 2.9 in `PLAN.md`.

### Akzeptanzkriterien

Der Beleg je Kriterium steht in `tests.json` (`evidence`); hier der Status.

65 Kriterien: 58 erfüllt, 3 offen, 4 vom Auftraggeber zu prüfen. P3-A8 (Profile beim Koppeln) entfiel am 18.12.2026 mit den Profilen.

**Phase 0**

| Kennung | Kriterium | Status |
|---|---|---|
| P0-A1 | Jede Phase hat Teilschritte mit Check. | erfüllt |
| P0-A2 | Keine offene Frage. | erfüllt |
| P0-A3 | Freigabe des Auftraggebers. | erfüllt |

**Phase 1 – Fundament**

| Kennung | Kriterium | Status |
|---|---|---|
| P1-A1 | `npm run check` (svelte-check und alle TypeScript-Projekte) ohne Fehler. | erfüllt |
| P1-A2 | Vitest grün, darunter Anlegen, Ändern, Löschen und Migration in der Speicherschicht. | erfüllt |
| P1-A3 | Ein Playwright-Lauf in WebKit grün (Tabs, Persistenz nach Neuladen). | erfüllt |
| P1-A4 | Sprachumschaltung wirkt ohne Neuladen (Komponenten- und Playwright-Test). | erfüllt |
| P1-A5 | tests.json enthält die Akzeptanzkriterien aller Phasen (Prüfskript grün). | erfüllt |
| P1-A6 | Fünf Subagenten-Definitionen mit geprüften Feldnamen liegen vor. | erfüllt |
| P1-A7 | Screenshots der fünf Tabs in beiden Sprachen und im Querformat ohne verdeckte Inhalte. | erfüllt |

**Phase 2 – Update, Deploy, iOS-Hülle**

| Kennung | Kriterium | Status |
|---|---|---|
| P2-A1 | Push auf `main` deployt automatisch; die Live-Adresse lädt. | erfüllt |
| P2-A2 | Schlägt Typecheck, Test oder Build fehl, wird nicht deployt. | erfüllt |
| P2-A3 | Ein zweiter Deploy löst nach Rückkehr in die App den Hinweis aus; Tippen aktualisiert; die Versionszeile zeigt den neuen Stand (Playwright lokal mit zwei Builds; live nach 2.9). | erfüllt |
| P2-A4 | „Nach Updates suchen“ meldet aktuell, neue Version oder Prüfung nicht möglich. | erfüllt |
| P2-A5 | Netz aus und neu laden: Die App läuft samt Schriften (Playwright mit abgeschaltetem Server). | erfüllt |
| P2-A6 | Export → Daten leeren → Import ergibt identischen Stand. | erfüllt |
| P2-A7 | Screenshots in Hoch- und Querformat ohne verdeckte Inhalte. | erfüllt |
| P2-A8 | Für jede iPhone-Klasse und Ausrichtung trifft genau ein Startbild-Link, die Bildmaße stimmen. | erfüllt |
| P2-A9 | Installation auf dem iPhone, Startbild, Statusleiste und Sicherheitsabstände, Start im Flugmodus, Update-Hinweis auf dem Gerät, Teilen und Wiedereinlesen der Sicherung, Tastatur mit Tab-Leiste. | vom Auftraggeber zu prüfen |

**Phase 3 – Sync**

| Kennung | Kriterium | Status |
|---|---|---|
| P3-A1 | Worker-Tests gegen die lokale D1 grün. | erfüllt |
| P3-A2 | Zwei Browser-Kontexte gleichen in beide Richtungen ab. | erfüllt |
| P3-A3 | Abgleich holt nach einer Offline-Phase nach. | erfüllt |
| P3-A4 | Gleichzeitige Änderung desselben Datensatzes endet auf beiden Geräten im selben Stand (letzte Änderung gewinnt). | erfüllt |
| P3-A5 | Die D1 enthält keinen Klartext (Inhalte, Typnamen, feste Kennungen). | erfüllt |
| P3-A6 | Ein falscher Code liefert nichts; ein Tippfehler wird lokal erkannt. | erfüllt |
| P3-A7 | Kein Secret im Repo. | erfüllt |
| P3-A9 | Sync-Status zeigt aktuell, ausstehend, offline. | erfüllt |
| P3-A10 | Worker und Migrationen werden über den Workflow ausgeliefert. | erfüllt |
| P3-A11 | Kopplung beider iPhones per QR-Code, Einfügen als Rückfall, Abgleich in beide Richtungen. | vom Auftraggeber zu prüfen |

**Phase 4 – Listenmodule**

| Kennung | Kriterium | Status |
|---|---|---|
| P4-A1 | Je Modul (Aufgaben, Budget, Dienstleister, Gäste, Geschenke, Übersicht, Vorlage) Vitest und ein Playwright-Ablauf grün. | erfüllt |
| P4-A2 | Summen und Umrechnungen mit festen Kursen rechnerisch geprüft, einschließlich fixierter Kurse. | erfüllt |
| P4-A3 | Offline wird der letzte Kurs mit Datum genutzt; ohne jeden Kurs erscheinen Summen je Währung. | erfüllt |
| P4-A4 | Die Buchung eines Dienstleisters erzeugt genau einen verknüpften Budgetposten, auch bei zweimaligem Tippen und von zwei Geräten; dessen Zahlungen erscheinen beim Dienstleister. | erfüllt |
| P4-A5 | Die Zahlen der Übersicht stimmen mit den Modulen überein. | erfüllt |
| P4-A6 | 300 Gäste: Messwerte unter der Schwelle. | erfüllt |
| P4-A7 | Aufgaben sortieren nach Frist, überfällige oben. | erfüllt |
| P4-A8 | Gästesuche, Filter und Zähler der Zusagen samt Begleitung stimmen. | erfüllt |
| P4-A9 | Vorlage vom Auftraggeber gegengelesen und eingebaut; doppeltes Anwenden erzeugt keine Doppelten. | offen |
| P4-A10 | CSV entspricht V22 auf Byte-Ebene. | erfüllt |
| P4-A11 | Review durch pruefer ohne offene Mängel. | erfüllt |
| P4-A12 | CSV öffnet in Excel mit korrekten Zeichen; flüssiges Scrollen am Gerät. | vom Auftraggeber zu prüfen |

**Phase 5 – Tischplan und PDF**

| Kennung | Kriterium | Status |
|---|---|---|
| P5-A1 | Zuweisen per Tippen in Playwright (WebKit, echte Touch-Eingabe) grün. | erfüllt |
| P5-A2 | Zuweisen per Ziehen grün: WebKit mit nachgebildeten Touch-Ereignissen, Chromium mit echter Touch-Eingabe. | erfüllt |
| P5-A3 | Überbelegung und nicht Zugeordnete sind sichtbar. | erfüllt |
| P5-A4 | Gleichzeitiges Umsetzen auf zwei Geräten endet in einem widerspruchsfreien Stand. | erfüllt |
| P5-A5 | 30 Tische bleiben bedienbar. | erfüllt |
| P5-A6 | Das PDF enthält Budget, Gästeliste und Tischplan; vietnamesische Zeichen sind auslesbar und sichtbar. | erfüllt |
| P5-A7 | PDF-Erzeugung funktioniert offline; Teilen mit Download als Rückfall. | erfüllt |
| P5-A8 | Ziehen auf dem iPhone, PDF teilen und in der Vorschau ansehen. | vom Auftraggeber zu prüfen |

**Phase 6 – Abnahme**

| Kennung | Kriterium | Status |
|---|---|---|
| P6-A1 | Kein Text außerhalb der Sprachdateien; DE und VI vollständig. | erfüllt |
| P6-A2 | Tap-Ziele ≥ 44 px auf allen Bildschirmen. | erfüllt |
| P6-A3 | Kontrast AA auf allen Bildschirmen. | erfüllt |
| P6-A4 | Reduzierte Bewegung wird berücksichtigt. | erfüllt |
| P6-A5 | Screenshots aller Bildschirme in beiden Sprachen ohne Abschneiden und ohne verdeckte Inhalte. | erfüllt |
| P6-A6 | Alle Tests lokal und im Workflow grün. | erfüllt |
| P6-A7 | Alle Teilschritte der PLAN.md erledigt oder im Änderungslog begründet. | offen |
| P6-A8 | Abschlussbericht weist jeden Punkt einzeln aus. | erfüllt |
| P6-A9 | Installationsanleitung übergeben. | erfüllt |
| P6-A10 | Review durch pruefer ohne offene Mängel. | erfüllt |
| P6-A11 | Definition of Done vom Auftraggeber bestätigt. | offen |

**Phase 7 – „Sơn mài“**

| Kennung | Kriterium | Status |
|---|---|---|
| P7-A1 | Startseite zeigt Countdown, Nächstes und Stand; die Boote stehen je nach Abstand zum Hochzeitstag, jede erledigte Aufgabe trägt eine Laterne bei, der Mond stimmt mit der berechneten Phase überein. | erfüllt |
| P7-A2 | Mondkalender stimmt mit veröffentlichten Tết-Daten und Schaltmonaten überein; der Kalender zeigt je Tag Monddatum, Einordnung und Einträge. | erfüllt |
| P7-A3 | Festprogramm: Vorlage laden, ändern, löschen; am Festtag steht, was gerade läuft und was folgt. | erfüllt |
| P7-A4 | Listen mit Vorlagen, Bräuche und Sätze in beiden Sprachen; Vorlagen kommen beim erneuten Laden nicht doppelt. | erfüllt |
| P7-A5 | Einladungskarte entsteht auf dem Gerät als Bild, mit Namen des Gasts, in Deutsch, Vietnamesisch oder beiden, und lässt sich teilen. | vom Auftraggeber zu prüfen (gebaut, keine eigenen Tests) |
| P7-A6 | Budget rechnet „je Person“ und „je Tisch“ mit der Gästeliste; Startseite, Budget und Kalender nennen dieselben Summen und Reste. | erfüllt |
| P7-A7 | Sitzvorschlag setzt niemanden um, trennt keinen Haushalt bis 10 Personen und lässt sich vollständig zurücknehmen. | erfüllt |
| P7-A8 | Anreise zählt je Tag die Anwesenden; Ernährung wird zusammengefasst, verschiedene Angaben bleiben getrennt. | erfüllt |
| P7-A9 | Suche findet über alle Bereiche ohne Tonzeichen und öffnet den Treffer. | erfüllt |
| P7-A10 | Gelöschtes lässt sich überall mit „Rückgängig“ zurückholen. | erfüllt |
| P7-A11 | Ein Stand aus Schema 2 wird ohne Verlust übernommen; ein Gerät mit altem Stand meldet „Update nötig“, statt Daten zu verlieren. | erfüllt |
| P7-A12 | Alle neuen Bildschirme und Sheets bestehen `expectScreenOk` in beiden Sprachen; reduzierte Bewegung wird geachtet. | erfüllt |
| P7-A13 | App startet und bedient sich offline vollständig, auch mit Bildern und Schmuckschrift. | erfüllt |
| P7-A14 | Aus einer Gesamtsumme entsteht ein Budgetplan, dessen Posten genau die Summe ergeben; „Rückgängig“ nimmt ihn zurück. | erfüllt |
| P7-A15 | Die Anfrage an einen Dienstleister entsteht in der gewählten Sprache ohne Netz, nennt nur bekannte Angaben und ändert den Status erst auf Antippen. | erfüllt |

**Qualitätskriterien**

| Kennung | Kriterium | Status |
|---|---|---|
| Q1 | Typecheck, Vitest und Playwright (WebKit) lokal und im Workflow grün. | erfüllt |
| Q2 | Jeder Bildschirm per Screenshot bei 440×956 geprüft; nichts unter Uhr, Dynamic Island oder Home-Indikator; in beiden Sprachen kein abgeschnittener Text. | erfüllt |
| Q3 | Der Server enthält zu keinem Zeitpunkt lesbare Nutzdaten. | erfüllt |
| Q4 | Summen und Umrechnungen durch Tests mit festen Kursen belegt. | erfüllt |
| Q5 | Was nur am echten iPhone prüfbar ist, ist als „vom Auftraggeber zu prüfen“ ausgewiesen. | erfüllt |

**Offen und warum**

- P4-A9: Eingebaut und geprüft (tests/unit/template.test.ts: 33 Aufgaben, 10 Kategorien, doppeltes Anwenden ohne Doppelte, Gelöschtes kommt nicht zurück; e2e/overview.spec.ts). Offen: Gegenlesen durch den Auftraggeber – die Liste steht in PROGRESS.md (Abschnitt „Vorlage zum Gegenlesen“)
- P6-A7: 66 von 69 Teilschritten erledigt. Offen, jeweils mit Vermerk am Teilschritt: 1.13 (Cloud-Umgebung), 4.1 (Gegenlesen der Vorlage), 6.8 (Bestätigung). Alle warten auf den Auftraggeber (PLAN 8.6); Abweichungen stehen im Änderungslog
- P6-A11: wartet auf den Auftraggeber

### Teilschritte

Phase 7 ist vollständig (7.1 bis 7.7). Aus den Phasen 1 bis 6 sind 66 von 69 Teilschritten erledigt. Offen:

- **1.13 Umgebung für Folgesitzungen** – braucht die Bestätigung des Auftraggebers (PLAN 8.6); bis dahin stellt `scripts/setup-webkit.sh` WebKit je Sitzung bereit.
- **4.1 Vorlage als Liste** – Als Entwurf eingebaut; das Gegenlesen durch den Auftraggeber steht aus (P4-A9).
- **6.8 Abschluss** – Der Commit „Phase 6: Abnahme“ liegt auf dem Sitzungs-Branch; die Bestätigung der Definition of Done durch den Auftraggeber steht aus.

### Bildschirme und ihre Prüfung

Jede Station läuft durch `expectScreenOk` (nichts unter Dynamic Island oder Home-Indikator, rotes Band,
Tap-Ziele ≥ 44 px, kein abgeschnittener Text, Eingaben ≥ 16 px) und durch axe-core, in Deutsch und
Vietnamesisch bei 440×956. Die Fotos liegen nach einem Lauf unter `test-results/screens/<sprache>/`.

| Bereich | Stationen | Spec |
|---|---|---|
| Übersicht, Aufgaben | Übersicht, Aufgabenliste, neue Aufgabe, Aufgabe bearbeiten | `e2e/screens.spec.ts`, `e2e/tasks.spec.ts`, `e2e/overview.spec.ts` |
| Budget | Liste, neuer Posten, Posten mit Zahlungen, neue Zahlung, Posten bearbeiten; Budget und Übersicht, wenn EUR wegen eines fixierten Kurses etwas anderes sagt | `e2e/screens.spec.ts`, `e2e/budget.spec.ts` |
| Dienstleister | Liste, neuer Dienstleister, Angebotsvergleich, Dienstleister, neues Angebot, bearbeiten | `e2e/screens.spec.ts`, `e2e/vendors.spec.ts` |
| Gäste | Liste, Schnellformular, Gast bearbeiten, Geschenke, neues Geschenk | `e2e/screens.spec.ts`, `e2e/guests.spec.ts` |
| Tischplan | Plan, Tisch anlegen, Tisch mit Gästen, Tisch bearbeiten, 300 Gäste | `e2e/screens.spec.ts`, `e2e/seating.spec.ts` |
| Einstellungen | Anfang und Ende der Seite, Kategorien, neue Kategorie, Export, gekoppelt | `e2e/screens.spec.ts`, `e2e/settings.spec.ts`, `e2e/pdf.spec.ts` |
| Kopplung | Code erzeugen mit QR-Code, Gerät koppeln | `e2e/sync.spec.ts` |
| Hülle | leere Tabs, Querformat, Installationshinweis im Safari-Tab, Startbilder | `e2e/shell.spec.ts`, `e2e/install.spec.ts`, `e2e/startup-images.spec.ts` |
| Kalender | Monat, Tag, gute Tage finden, Datum übernehmen, Termin, Kalenderdatei | `e2e/calendar.spec.ts` |
| Festprogramm | Tage, Programmpunkt, Teilen, Live-Ansicht am Festtag | `e2e/program.spec.ts`, `e2e/overview.spec.ts` |
| Listen | Übersicht, Liste, Eintrag, neue Liste | `e2e/lists.spec.ts` |
| Bräuche und Sätze | Bräuche, Sätze, Satz groß | `e2e/culture.spec.ts` |
| Anreise, Geschenke | Festwoche und Essen; Umschläge zählen | `e2e/guests.spec.ts`, `e2e/gifts.spec.ts` |
| Suche | leer, Treffer je Bereich, keine Treffer | `e2e/search.spec.ts` |
| Update | Hinweis, Übernahme, zwei Fenster, Start ohne Netz, PDF ohne Netz | `e2e/update.spec.ts` |

## Reviews und Fehlersuche

- **Plan (Phase 0):** vier Prüfer mit Gegenprüfung; Korrekturen in PLAN.md Abschnitt 8.
- **Je Phase und je Modul:** unabhängiges Review mit Korrekturlauf vor dem Phasen-Commit.
- **Fehlersuche Runde 1** (je Bereich ein Finder, jeder Fund von einem zweiten Agenten gegengeprüft):
  35 Funde – 27 bestätigt und behoben, 5 waren bei der Gegenprüfung schon behoben, 2 widerlegt, 1 nur am Gerät
  klärbar. Schwerste Funde: Formulare überschrieben Änderungen des anderen Geräts; Doppel-Speichern; Absturz
  durch beschädigte Sicherungen; Umzug auf einen neuen Code konnte bei verlorener Antwort hängen bleiben.
- **Fehlersuche Runde 2:** 37 Funde – 25 bestätigt und behoben, 9 widerlegt, 3 nur am Gerät klärbar (davon 2
  vorsorglich behoben). Schwerste Funde: Budgetposten-Formular überschrieb den Betrag des anderen Geräts; zwei
  gleichzeitige Code-Wechsel endeten unbemerkt in getrennten Räumen; ein gescheitertes Schreiben konnte eine
  spätere, gespeicherte Änderung aus dem Arbeitsspeicher nehmen; Telefonnummern verloren in Excel die führende
  Null. Jeder Fix hat einen Test, der ohne ihn scheitert.
- **Abnahme-Review (pruefer):** 6 wichtige und 8 kleine Punkte, überwiegend Belege und Haken in den
  Protokolldateien: fehlende Gerätelisten, Verweise auf nicht vorhandene Dateien in `tests.json`, zu früh
  gesetzte Haken, fehlender Speicherstatus in den Einstellungen, drei Farbangaben außerhalb der Tokens, eine
  Gruppierung in einer Komponente. Alle behoben; `scripts/check-tests-json.mjs` lehnt seither Verweise auf
  Dateien ab, die es nicht gibt.
- **Fehlersuche Runde 3** (neue Umzugs- und Profilregeln, Server und Auslieferung, Folgefehler der letzten
  Korrekturen, Sicherung und Datenhaltung): 18 Funde – 13 bestätigt und behoben, 4 widerlegt (geplantes
  Verhalten laut PLAN.md), 1 nur am Gerät klärbar und vorsorglich behoben. Schwerster Fund: Sah ein Gerät
  beim eigenen Code-Wechsel den Vermerk des anderen und scheiterte danach an der Sendung, an einer falsch
  gehenden Uhr oder an einem Abbruch der App, war der Vermerk beim nächsten Versuch nicht mehr sichtbar –
  beide Geräte liefen unbemerkt in getrennten Räumen weiter. Seither steht ein gesehener Vermerk im Speicher,
  in derselben Transaktion wie die Marke, die über ihn hinausgeht.
- **Fehlersuche Runde 4** (nur der nach Runde 3 geänderte Code): 8 Funde – 6 bestätigt und behoben, 2
  widerlegt. Schwerste Funde: Wer mit einem veralteten Code beitrat (das andere Gerät war inzwischen
  umgezogen), sendete seinen Bestand in den verlassenen Raum, bevor der Vermerk gesehen wurde – seither holt
  das Beitreten zuerst. Und der neue Budget-Stand konnte mit fixierten Kursen „Über dem Soll“ melden, obwohl
  in der eingegebenen Währung noch ein Rest blieb.
- **Zweites Abnahme-Review (pruefer, 17.12.):** Von den 14 Punkten des ersten Reviews waren 12 erledigt; offen
  waren ein zu früher Haken (6.7) und veraltete Zahlen in Belegen. Neu: derselbe Fehler im Budget-Stand
  (wichtig) und 14 kleine Punkte – falsche oder ungenaue Aussagen in diesem Bericht, INSTALL.md ohne den
  neuen Ablauf beim Koppeln und ohne den Status „Angehalten“, ein neuer Formularzustand ohne Browser-Ablauf,
  zwei fast gleich beschriftete Zahlen im Tischplan, ein missverständlicher Text, toter Code. Alle behoben.
- **Drittes Abnahme-Review (pruefer, 17.12., Stand `06a7ab7`):** Ein Prüfer ging die 19 Punkte des zweiten
  Reviews einzeln durch, ein zweiter las die Änderungen seit dem zweiten Review ohne diese Liste; jeder Fund
  wurde gegengeprüft. 17 Punkte waren erledigt, beim Budget-Stand fehlte nur die Entscheidung des
  Auftraggebers (inzwischen: behalten), und eine Aussage in diesem Bericht stimmte noch nicht. Neu und
  bestätigt: 2 wichtige Mängel – ein beitretendes Gerät, dessen erster Abgleich scheiterte, sendete nach einem
  Neustart zuerst und bei veraltetem Code damit in den verlassenen Raum; bei einem VND-Posten mit fixiertem
  Kurs zeigten die großen Zahlen in EUR eine Überschreitung, Balken und Text einen Rest – und 3 kleine
  (Formular im Wartezustand bei veraltetem Code, zwei falsche Aussagen in diesem Bericht). 5 weitere Funde
  wurden widerlegt. Alle behoben.
- **Nachprüfung der Korrekturen (17.12.):** drei Durchgänge mit frischen Prüfern, zwei davon mit dem Auftrag,
  den neuen Code zu brechen. Alle Korrekturen sind bestätigt. Gefunden wurden zwei Folgefehler im neuen
  Hinweis zur zweiten Währung: Er erschien schon bei 1 Cent Rundung, danach bei einer kleinen fixierten
  Zahlung auch in falscher Richtung. Seither gilt eine Rundungsgrenze; die Endfassung hielt 4,8 Millionen
  Zufallsfällen stand (kein Hinweis ohne fixierten Kurs, keiner in falscher Richtung), und die Tests legen die
  Grenze fest. Damit ist P6-A10 erfüllt und Teilschritt 6.7 abgehakt.
- **Mutationsproben:** 49 gezielte Verfälschungen der in Runde 2 bis 4 geänderten Regeln (Umzug, Profile,
  Rollback, Formulare, Export, Budget-Stand). Anfangs blieben 6 unerkannt; nach ergänzten Tests werden alle
  erkannt. Für die Korrekturen aus dem dritten Review 14 weitere (Beitreten nach Neustart, Formular bei
  veraltetem Code, Hinweis zur zweiten Währung samt Rundungsgrenze): 13 lassen einen Test scheitern. Unerkannt
  bleibt die Grenze ohne den halben Cent des Solls – sie wäre in exakter Rechnung ebenfalls richtungssicher;
  der halbe Cent ist Abstand für Gleitkomma-Fehler.


## Gauntlet-Läufe

Latten: für Listen und Übersicht die veröffentlichte iPhone-App PomPadDo (Aufgabenplaner, quelloffen;
Bildschirmfotos aus ihrem Repo, auf 440 px Breite gebracht); ab Runde 3 für die Geld-Bildschirme zusätzlich
SplitPro (quelloffene, mobil gestaltete Ausgaben-App; echtes iPhone-Bildschirmfoto „Balances“ aus ihrem
Repo) – die härtere Latte. Verfahren: frischer Kritiker ohne Vorwissen, zwei Bilder ohne Beschriftung in
zufälliger Reihenfolge, erzwungene Wahl und Benennung der Schwächen beider Seiten. Messbare Latte daneben:
Lighthouse und axe-core.

| Runde | Stück | Wahl | Abstand |
|---|---|---|---|
| 1 | Aufgabenliste | unsere | knapp |
| 1 | gruppierte Liste (Dienstleister) | unsere | klar |
| 2 | Aufgabenliste | unsere | klar |
| 2 | gruppierte Liste (Dienstleister) | unsere | klar |
| 2 | Übersicht | unsere | klar |
| 3 | Budget (gegen SplitPro) | Vergleichs-App | klar |
| 3 | Geschenke (gegen SplitPro) | Vergleichs-App | klar |
| 4 | Budget, überarbeitet | unsere | knapp |
| 4 | Geschenke, überarbeitet | unsere | klar |
| 5 | Budget (Bestätigung, anderer Kritiker) | unsere | knapp |
| 6 | Budget, nachgeschärft | unsere | klar |


Runde 3 ging verloren: Die Kritiker sahen im Budget „doppelte Zahlen ohne Antwort auf die Frage, ob das
Budget hält“ und bei den Geschenken „ein Raster voller Nullen“. Daraufhin umgebaut: Rest oder Überschreitung
zum Soll mit Balken (Budget und Übersicht), in jeder Postenzeile links das Ist und rechts das Soll in der
eingegebenen Währung, Kategoriesummen erst ab zwei Posten; bei den Geschenken ein Strich statt der Null,
eine hervorgehobene Schlusszeile „Gesamt“, jede Zeile mit der Seite des Gasts. Danach gewannen beide –
das Budget zunächst knapp. Zwei Kritiker nannten unabhängig dieselbe Restschwäche (die Hauptwährung
wechselte von Zeile zu Zeile); nach einer Hauptwährung für alle Zeilen, gleich breiten Balken und der Angabe
„x % des Solls bezahlt“ fiel die Wahl in Runde 6 klar aus.

Vorher eingearbeitet aus den Schwächen, die die Kritiker an unserer Seite nannten: „überfällig“ als erstes Wort des
Untertitels statt als Marke am Rand; helle statt tiefrote Auswahl im Umschalter; Sterne mit blassem Rest und
Status in einer Zeile; kräftigere Gruppen- und Abschnittsüberschriften auf der Kante der Zeilen; getönte
Marken, neutrale als Umriss; Übersicht ohne Karte in der Karte; klar gefüllter Erledigt-Haken; Untertitel
ohne einzelnes Restwort.

Messwerte (Chromium, mobile Emulation, gebauter Stand): Lighthouse Leistung 96–98, Barrierefreiheit 100
(vorher 98: fehlende Hauptregion), Best Practices 100. axe-core: kein Verstoß an allen Stationen. 300 Gäste:
Aufbau der Liste 53–59 ms, Bildabstand p95 16,8 ms bei 4-facher CPU-Drosselung.

## Vorlage zum Gegenlesen

ENTWURF. Fristen zählen in Tagen vor oder nach dem Hochzeitsdatum. Korrekturen bitte mit der Nummer nennen.
Die Hinweise zu Visum und Eheschließung sind bewusst allgemein gehalten und keine Rechtsberatung.

| Nr. | Kategorie | Deutsch | Tiếng Việt |
|---|---|---|---|
| K1 | – | Saal und Location | Nhà hàng và địa điểm |
| K2 | – | Essen und Getränke | Ăn uống |
| K3 | – | Kleidung und Ringe | Trang phục và nhẫn cưới |
| K4 | – | Foto und Video | Ảnh và video |
| K5 | – | Musik und Unterhaltung | Âm nhạc và giải trí |
| K6 | – | Dekoration und Blumen | Trang trí và hoa |
| K7 | – | Zeremonien und Traditionen | Lễ nghi và phong tục |
| K8 | – | Reise und Unterkunft | Đi lại và chỗ ở |
| K9 | – | Einladungen und Druck | Thiệp mời và in ấn |
| K10 | – | Sonstiges | Khác |

| Nr. | Frist | Kategorie | Deutsch | Tiếng Việt |
|---|---|---|---|---|
| A1 | ohne Frist | Sonstiges | Hochzeitsdatum festlegen und mit beiden Familien abstimmen | Chọn ngày cưới và thống nhất với hai bên gia đình |
| A2 | 548 Tage vorher | Sonstiges | Budgetrahmen festlegen und klären, wer welchen Teil trägt | Đặt khung ngân sách và thống nhất mỗi bên lo phần nào |
| A3 | 545 Tage vorher | Sonstiges | Gästeliste als Entwurf erstellen (beide Familien) | Lập danh sách khách mời nháp (cả hai bên gia đình) |
| A4 | 540 Tage vorher | Saal und Location | Saal besichtigen und buchen | Đi xem và đặt nhà hàng tiệc cưới |
| A5 | 420 Tage vorher | Foto und Video | Fotograf und Videograf anfragen und buchen | Liên hệ và đặt thợ chụp ảnh, quay phim |
| A6 | 400 Tage vorher | Essen und Getränke | Bankettmenü und Catering mit dem Saal klären | Chốt thực đơn tiệc và dịch vụ ăn uống với nhà hàng |
| A7 | 380 Tage vorher | Musik und Unterhaltung | Musik (Band oder DJ) und Moderator (MC) auswählen | Chọn ban nhạc hoặc DJ và người dẫn chương trình (MC) |
| A8 | 365 Tage vorher | Einladungen und Druck | Save-the-Date verschicken, vor allem an Gäste in Deutschland | Gửi thông báo ngày cưới sớm (save-the-date), nhất là cho khách ở Đức |
| A9 | 330 Tage vorher | Zeremonien und Traditionen | Verlobungszeremonie (lễ dạm ngõ / lễ ăn hỏi) mit beiden Familien besprechen | Bàn với hai bên gia đình về lễ dạm ngõ và lễ ăn hỏi |
| A10 | 330 Tage vorher | Reise und Unterkunft | Gästen aus Deutschland Hinweise zu Flügen und Reisezeit geben | Gửi khách từ Đức thông tin về chuyến bay và thời gian đi lại |
| A11 | 300 Tage vorher | Reise und Unterkunft | Informationen zu Visum und E-Visum für Gäste aus Deutschland zusammenstellen und bei den offiziellen Stellen prüfen | Tổng hợp thông tin về visa và e-visa cho khách từ Đức, kiểm tra lại với cơ quan chức năng |
| A12 | 300 Tage vorher | Reise und Unterkunft | Zimmerkontingent in einem Hotel für angereiste Gäste reservieren | Giữ trước một số phòng khách sạn cho khách ở xa đến |
| A13 | 270 Tage vorher | Kleidung und Ringe | Áo dài für Braut, Bräutigam und Familien anfertigen lassen | May áo dài cho cô dâu, chú rể và hai bên gia đình |
| A14 | 270 Tage vorher | Dekoration und Blumen | Dekoration und Blumen planen | Lên kế hoạch trang trí và hoa |
| A15 | 240 Tage vorher | Kleidung und Ringe | Anzug und Brautkleid für die Feier aussuchen | Chọn vest và váy cưới cho buổi tiệc |
| A16 | 240 Tage vorher | Sonstiges | Unterlagen für Anmeldung und Eintragung der Ehe klären (Vietnam und Deutschland) | Tìm hiểu giấy tờ đăng ký và ghi chú kết hôn (ở Việt Nam và ở Đức) |
| A17 | 210 Tage vorher | Einladungen und Druck | Einladungen auf Deutsch und Vietnamesisch gestalten und drucken lassen | Thiết kế và in thiệp mời bằng tiếng Đức và tiếng Việt |
| A18 | 180 Tage vorher | Kleidung und Ringe | Eheringe aussuchen und bestellen | Chọn và đặt nhẫn cưới |
| A19 | 120 Tage vorher | Essen und Getränke | Menü verkosten und festlegen (auch für Gäste mit Allergien oder vegetarisch) | Ăn thử và chốt thực đơn (có phần cho khách dị ứng hoặc ăn chay) |
| A33 | 120 Tage vorher | Sonstiges | Termin für die rechtliche Eheschließung festlegen (Standesamt oder đăng ký kết hôn) | Đặt lịch đăng ký kết hôn tại cơ quan có thẩm quyền (ở Việt Nam hoặc ở Đức) |
| A20 | 120 Tage vorher | Einladungen und Druck | Einladungen verschicken oder übergeben | Gửi hoặc trao thiệp mời |
| A21 | 90 Tage vorher | Kleidung und Ringe | Friseur und Make-up buchen, Probetermin machen | Đặt thợ làm tóc và trang điểm, hẹn ngày thử |
| A22 | 90 Tage vorher | Zeremonien und Traditionen | Teezeremonie (dâng trà) mit den Familien planen | Lên kế hoạch lễ dâng trà với hai bên gia đình |
| A23 | 90 Tage vorher | Reise und Unterkunft | Transport vor Ort planen (Flughafen, Hotel, Saal) | Sắp xếp đi lại tại chỗ (sân bay, khách sạn, nhà hàng) |
| A24 | 75 Tage vorher | Zeremonien und Traditionen | Geschenktabletts (mâm quả) für die Verlobungszeremonie vorbereiten | Chuẩn bị mâm quả cho lễ ăn hỏi |
| A25 | 60 Tage vorher | Zeremonien und Traditionen | Ablauf des Hochzeitstags mit beiden Familien abstimmen | Thống nhất chương trình ngày cưới với hai bên gia đình |
| A26 | 45 Tage vorher | Sonstiges | Sitzplan erstellen | Sắp xếp chỗ ngồi |
| A27 | 30 Tage vorher | Zeremonien und Traditionen | Box für Geschenkumschläge besorgen und eine Vertrauensperson bestimmen | Chuẩn bị hộp đựng phong bì mừng cưới và nhờ một người đáng tin giữ |
| A28 | 21 Tage vorher | Essen und Getränke | Endgültige Gästezahl an den Saal melden | Báo số khách chính thức cho nhà hàng |
| A29 | 14 Tage vorher | Sonstiges | Restzahlungen an die Dienstleister klären und bereithalten | Chốt các khoản thanh toán còn lại cho nhà cung cấp và chuẩn bị sẵn |
| A30 | 7 Tage vorher | Sonstiges | Notfalltasche packen (Nähzeug, Pflaster, Ladekabel, Ersatzschuhe) | Chuẩn bị túi đồ dự phòng (kim chỉ, băng cá nhân, dây sạc, giày dự phòng) |
| A31 | 7 Tage danach | Sonstiges | Dankesnachrichten an die Gäste schreiben | Gửi lời cảm ơn đến các khách mời |
| A32 | 14 Tage danach | Sonstiges | Anerkennung der Ehe in Deutschland klären und Urkunden sicher aufbewahren | Tìm hiểu việc công nhận hôn nhân tại Đức và cất giữ giấy tờ cẩn thận |

## Offene Punkte und bekannte Grenzen

- Installierte App ab iOS 26: Zwei Eigenheiten zeigte erst das iPhone. Der rote Streifen unter der Tab-Leiste
  (so hoch wie die obere Safe Area) ist mit der vollen Bildschirmhöhe der Wurzel weg (iOS 26.2, Gerät). Der
  Titel unter der Statusleiste bleibt leicht weichgezeichnet: Mit black-translucent nimmt iOS die Kantenunschärfe
  nicht weg, auch nicht mit dem sticky Kopfband. Der Auftraggeber hat entschieden, es so zu lassen
  (Änderungslog 18.12.); die Alternativen wären 32 pt mehr Band oder Statusleiste „default“ mit Neuinstallation.
  Beides lässt sich in Playwright-WebKit unter Linux nicht nachstellen.
- Geprüft wurde in Playwright-WebKit 26.6 unter Linux. Statusleiste, Tastatur, Teilen, Kamera, Ziehen mit dem
  Finger und Startbild zeigt nur das Gerät (`GERAETELISTE.md`).
- Der Sync-Server ist seit 21.12.2026 online und mit zwei Browser-Kontexten an der Live-App geprüft; auf den
  iPhones ist der Abgleich noch nicht geprüft (Geräteliste Phase 3).
- Der Budget-Stand vergleicht in der einen Währung, in der Soll und Ist eingegeben sind – bei einem Posten wie
  bei der Summe des ganzen Budgets (Budget und Übersicht); sind die Währungen gemischt, in EUR. Entscheidet
  VND, können die großen Zahlen in EUR mit fixierten Kursen das Gegenteil sagen (in VND noch ein Rest, in EUR
  schon über dem Soll). Dann steht das ausdrücklich unter dem Stand („In EUR gerechnet: … über dem Soll“),
  und die Zeile des Postens nennt neben dem Ist in EUR das Ist in VND. Unterschiede, die allein die Rundung
  erklären kann (jede Zahlung wird einzeln umgerechnet, das Soll als Summe), bekommen keinen Hinweis: Soll
  und Ist in EUR können dann um wenige Cent auseinanderliegen, obwohl genau das Soll bezahlt ist. Entscheidet
  EUR, stehen Balken und große Zahlen in derselben Währung; die VND-Zeilen darunter können mit fixierten
  Kursen etwas anderes sagen.
- Tippen beide fast gleichzeitig auf „Neuen Code erzeugen“, zieht das Gerät um, dessen Vermerk der Server
  zuerst gespeichert hat; das andere zeigt „Neuer Code nötig“.
- Antwortet der Speicher des iPhones bei einem sehr großen Schreibvorgang nicht rechtzeitig, meldet die App
  „Speichern fehlgeschlagen. Bitte die App neu laden.“ – ob der Vorgang doch angekommen ist, zeigt erst das
  Neuladen (der Abgleich ruht bis dahin).
- Der Server sieht Größe, Zeitpunkt und Zahl der verschlüsselten Zeilen, nicht deren Inhalt (PLAN 8.3,
  Bedrohungsmodell).

## Ideen außerhalb des Umfangs

- Aus der Kritikerrunde (22.12.2026), nicht in Phase 8 gebaut: Paket 3 (Reisen des Paars, mehrere Feiern, Gästerunde;
  die Papiere deckt Phase 9 ab) und Paket 4 (Endspurt). Einzeln: Nachhaken bei Anfragen ohne Antwort, Reservetische, Wochenblick in den
  Aufgaben, Sammelstelle „Zu klären“, Kindergerichte, Zahlung in „Schnell hinzufügen“, weitere Vorlagen-Aufgaben, Hinweis
  auf die Rückmeldefrist, Umschläge als Einnahme im Topf, Posten nach einer Angebotsänderung nachziehen.
- Erinnerung, wenn die letzte Sicherung älter als 30 Tage ist.
- Zweite Playwright-Breite (375 px), sobald die Gerätemodelle bekannt sind.
- Kursmodus „immer manuell“ als Schalter.
- Zweite Zeile in der Dienstleister-Liste (Zahl der Angebote oder günstigster Preis).
- Rest je Kategorie als eigener Balken in der Gruppenüberschrift (gesamt und je Posten gibt es ihn).
