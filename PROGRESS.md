# PROGRESS

Stand: 17.12.2026 · Arbeitsweise laut PLAN.md Abschnitt 8.1: alle Phasen in einer Sitzung, Push nur auf den
Sitzungs-Branch `claude/pensive-tesla-o5685p`, von dort auf `main` (Standard-Branch). Seit 17.12.2026 ist die App auf
GitHub Pages ausgeliefert (erster Deploy: Stand `45c3a35`).

## Kurzfassung

Die App ist gebaut: Aufgaben, Budget in EUR und VND, Dienstleister mit Angebotsvergleich, Gäste mit Reise,
Geldgeschenke, Tischplan mit Ziehen, PDF- und CSV-Export, Sicherung, Deutsch und Vietnamesisch, Update-Ablauf
von Hand, verschlüsselter Abgleich zwischen zwei Geräten. Alles, was sich ohne iPhone, ohne Pages und ohne
Cloudflare-Konto prüfen lässt, ist geprüft. Offen ist, was eine Entscheidung oder ein Gerät braucht – die
Liste steht im nächsten Abschnitt.

## Wartet auf den Auftraggeber (in dieser Reihenfolge)

1. **iPhone-Modelle, iOS-Versionen und Anzeigezoom nennen** (bestimmt Startbild-Klassen und Gerätelisten).
2. **Installieren** nach `INSTALL.md` und die **Geräteliste Phase 2** in `GERAETELISTE.md` durchgehen – bevor
   echte Daten eingegeben werden.
3. **Cloudflare:** Die D1-Datenbank `double-joy-sync` besteht seit 18.12.2026 (Westeuropa), ihre Kennung steht in
   `worker/wrangler.jsonc`. Es fehlen: API-Token; in GitHub die Secrets `CLOUDFLARE_API_TOKEN` und
   `CLOUDFLARE_ACCOUNT_ID` und die Variable `SYNC_URL`. Ohne `SYNC_URL` blendet der Build die
   Kopplung aus; die App läuft dann nur auf einem Gerät.
4. **Gerätelisten Phase 3 bis 5** (Koppeln, CSV in Excel, Ziehen, PDF).
5. **Vorlage und vietnamesische Texte gegenlesen** (Tabelle unten; Texte in der App).
6. **Nutzungsbedingungen von open.er-api.com lesen** (zweite Kursquelle, Quellenhinweis steht in der App).
7. Optional: Setup-Skript für die Cloud-Umgebung „double-joy“ (Teilschritt 1.13). Die Umgebung selbst besteht seit
   17.12.2026 (eigene Netzfreigabe für die Live-Adresse), noch ohne Setup-Skript.
8. **Definition of Done bestätigen.**

## Abschlussbericht (Phase 6)

### Checks des letzten Laufs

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

65 Kriterien: 57 erfüllt, 4 offen, 4 vom Auftraggeber zu prüfen. P3-A8 (Profile beim Koppeln) entfiel am 18.12.2026 mit den Profilen.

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
| P3-A10 | Worker und Migrationen werden über den Workflow ausgeliefert. | offen |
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

**Qualitätskriterien**

| Kennung | Kriterium | Status |
|---|---|---|
| Q1 | Typecheck, Vitest und Playwright (WebKit) lokal und im Workflow grün. | erfüllt |
| Q2 | Jeder Bildschirm per Screenshot bei 440×956 geprüft; nichts unter Uhr, Dynamic Island oder Home-Indikator; in beiden Sprachen kein abgeschnittener Text. | erfüllt |
| Q3 | Der Server enthält zu keinem Zeitpunkt lesbare Nutzdaten. | erfüllt |
| Q4 | Summen und Umrechnungen durch Tests mit festen Kursen belegt. | erfüllt |
| Q5 | Was nur am echten iPhone prüfbar ist, ist als „vom Auftraggeber zu prüfen“ ausgewiesen. | erfüllt |

**Offen und warum**

- P3-A10: Workflow-Teil geschrieben (Migrationen, dann Worker, vor der App); wartet auf Cloudflare-Konto, Token, D1-Kennung und die Variable SYNC_URL (PLAN 8.6)
- P4-A9: Eingebaut und geprüft (tests/unit/template.test.ts: 32 Aufgaben, 10 Kategorien, doppeltes Anwenden ohne Doppelte, Gelöschtes kommt nicht zurück; e2e/overview.spec.ts). Offen: Gegenlesen durch den Auftraggeber – die Liste steht in PROGRESS.md (Abschnitt „Vorlage zum Gegenlesen“)
- P6-A7: 65 von 69 Teilschritten erledigt. Offen, jeweils mit Vermerk am Teilschritt: 1.13 (Cloud-Umgebung), 3.8 (Auslieferung des Sync-Servers), 4.1 (Gegenlesen der Vorlage), 6.8 (Bestätigung). Alle warten auf den Auftraggeber (PLAN 8.6); Abweichungen stehen im Änderungslog
- P6-A11: wartet auf den Auftraggeber

### Teilschritte

65 von 69 Teilschritten sind erledigt. Offen:

- **1.13 Umgebung für Folgesitzungen** – braucht die Bestätigung des Auftraggebers (PLAN 8.6); bis dahin stellt `scripts/setup-webkit.sh` WebKit je Sitzung bereit.
- **3.8 Deploy** – braucht Cloudflare-Konto, D1-Kennung, Token und die Variable `SYNC_URL` (PLAN 8.6). Der Workflow-Teil ist geschrieben und geprüft (tests/unit/workflow.test.ts).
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
- Der Sync-Server ist gebaut und lokal gegen `wrangler dev` geprüft, aber nicht ausgeliefert.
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

- Erinnerung, wenn die letzte Sicherung älter als 30 Tage ist.
- Zweite Playwright-Breite (375 px), sobald die Gerätemodelle bekannt sind.
- Kursmodus „immer manuell“ als Schalter.
- Zweite Zeile in der Dienstleister-Liste (Zahl der Angebote oder günstigster Preis).
- Rest je Kategorie als eigener Balken in der Gruppenüberschrift (gesamt und je Posten gibt es ihn).
