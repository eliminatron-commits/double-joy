# PLAN.md – Double Joy

Verbindlicher Detailplan. Nach der Freigabe geht dieses Dokument dem Projekt-Prompt in Details vor; alle übrigen Regeln des Prompts gelten weiter. Abweichungen laufen über die Abweichungsregel (anhalten, Optionen, Entscheidung, Änderungslog).

Status: **In Arbeit.** Alle Richtungsentscheidungen sind beantwortet („entscheide du“ für alle drei Runden am 15.12.2026). Der Auftraggeber hat am selben Abend angewiesen, ohne weitere Rückfragen durchzuarbeiten; damit gilt der Plan als freigegeben, Einwände sind nachträglich möglich. **Abschnitt 8 enthält die Korrekturen aus der Gegenprüfung und geht den Abschnitten 3 bis 7 vor, wo sie sich widersprechen.**

---

## 1. Ziel

„Double Joy“ ist eine iPhone-App ohne App Store (PWA auf dem Home-Bildschirm), mit der ein Paar seine Hochzeit 2028 in Vietnam gemeinsam plant: Aufgaben mit Fristen, Budget in EUR und VND, Dienstleister mit Angebotsvergleich, Gäste mit Anreise, Geldgeschenke, Tischplan. Beide iPhones zeigen denselben Stand (Ende-zu-Ende-verschlüsselter Abgleich innerhalb von Sekunden), die App funktioniert vollständig ohne Netz, die Oberfläche ist Deutsch und Vietnamesisch.

**Definition of Done:** Die App ist auf beiden iPhones installiert und gekoppelt, eine Änderung auf einem Gerät erscheint auf dem anderen, alle Anforderungen funktionieren, und die Abnahmeliste in Phase 6 ist Punkt für Punkt erfüllt oder als „vom Auftraggeber zu prüfen“ ausgewiesen.

**Nicht-Ziele** (aus dem Prompt; mit Phase 7 gehören Sammeleingabe von Gästen, Reiseübersicht und Einladungskarten als Bild zum Umfang, mit Phase 9 die Papiere fürs Standesamt): Push-Erinnerungen, auch nicht für fällige Zahlungen · Fotos und Dateianhänge · Rückmeldungen durch Gäste · Zugang für weitere Personen, mehr als ein Paar oder eine Hochzeit · Android-Optimierung und Desktop-Ansicht · Raumplan mit frei verschiebbaren Tischen, feste Sitzplätze je Stuhl · Ton.

## 2. Rahmenbedingungen der Bauumgebung

Der Prompt wurde für einen lokalen Rechner geplant; gebaut wird in Claude-Code-Cloud-Sitzungen. Das ändert Folgendes:

- **Wegwerf-Container.** Jede Sitzung klont das Repo frisch (Standard: `main`) und arbeitet auf einem eigenen `claude/…`-Branch. Was die nächste Sitzung sehen soll (PLAN.md, PROGRESS.md, tests.json, `.claude/agents/`), muss am Phasenende auf `main` liegen (Entscheidung E1).
- **Kein Heimnetz-Test.** Layout und Bedienung prüft der Auftraggeber auf der Live-Adresse; `crypto.subtle`, Kamera und Zwischenablage gibt es ohnehin nur über HTTPS.
- **Netz nur über Freigabeliste.** Erlaubt sind Paketregister und GitHub sowie zusätzlich `cdn.playwright.dev`, `playwright.download.prss.microsoft.com`, `open.er-api.com`, `cdn.jsdelivr.net`, `api.frankfurter.dev`. Die Live-Adresse (`<github-user>.github.io`) und die Worker-Adresse müssen für Live-Prüfungen ergänzt werden (Phase 2 und 3), sonst gelten diese Prüfungen als „vom Auftraggeber zu prüfen“.
- **WebKit ist nicht vorinstalliert.** Es braucht Systembibliotheken (apt) und den Download des zur Playwright-Version passenden Builds; beides ist erprobt (ca. 35 s). Der Auftraggeber hat apt im Container erlaubt. Ab Phase 1 erledigt das ein Setup-Skript der Cloud-Umgebung (Teilschritt 1.13).
- **GitHub Pages** lässt sich aus der Sitzung nicht einschalten (API-Pfad gesperrt): einmaliger Handgriff des Auftraggebers in Phase 2.
- **Subagenten-Definitionen** werden laut aktueller Doku beim Ändern innerhalb von Sekunden neu geladen; der Sitzungswechsel nach Phase 1 bleibt trotzdem bestehen, weil ohnehin jede Phase in einer neuen Sitzung läuft.
- **Bedienung vom iPhone.** Der Auftraggeber hat keinen eigenen Rechner im Spiel: Alles, was er selbst tun muss (GitHub-Einstellungen, Cloudflare-Token, Geräteprüfungen), ist als Schritt mit genauer Anleitung eingeplant.

## 3. Architekturüberblick

```
iPhone A ──┐                                   ┌── iPhone B
 Svelte-5-Oberfläche                            │  (gleiche App)
 Zustand im Speicher ($state)                   │
 IndexedDB: records · outbox · meta             │
 Sync-Engine: verschlüsseln → push / pull ──────┼──► Cloudflare Worker ──► D1
 Service Worker: Precache, Update von Hand      │    (2 Endpunkte, sieht nur
                                                │     Raum-Hash, blinde IDs,
 GitHub Pages: statische Auslieferung /double-joy/   Zeitstempel, Chiffrat)
```

### 3.1 Ordnerstruktur

```
index.html · vite.config.ts · vitest.config.ts · playwright.config.ts · svelte.config.js
tsconfig.json (App) · tsconfig.sw.json · tsconfig.node.json · tsconfig.e2e.json
public/icons/ · public/splash/            erzeugte Icons und Startbilder (committet)
assets-src/                               SVG-Quellen für Icon und Startbild
scripts/                                  devices.mjs · gen-assets.mjs · check-webkit.mjs · check-tests-json.mjs
src/main.ts · src/App.svelte · src/app.css · src/sw.ts
src/assets/fonts/                         BeVietnamPro-Regular.ttf · -SemiBold.ttf · ViaodaLibre-Regular.woff2 · OFL.txt
src/assets/lack/                          Bildebenen und Texturen des Lackbilds (erzeugt aus assets-src/*.py)
src/lib/model/                            types.ts · ids.ts · money.ts · dates.ts · migrations.ts · selectors.ts
src/lib/db/                               idb.ts · store.svelte.ts
src/lib/i18n/                             index.svelte.ts · format.ts · de/*.ts · vi/*.ts (ein Namensraum je Modul)
src/lib/ui/                               AppShell · TabBar · List · ListRow · Sheet · Felder · Button · …
src/lib/pwa/update.svelte.ts              Update-Ablauf
src/lib/sync/                             code.ts · crypto.ts · client.ts · engine.svelte.ts
src/lib/rates/                            sources.ts · rates.svelte.ts
src/lib/export/                           json.ts · csv.ts · share.ts
src/lib/pdf/pdf.ts                        nachgeladener Block (jsPDF)
src/lib/seating/drag.ts                   Ziehen per Touch
src/lib/template/                         Vorlagen (Kategorien, Aufgaben, Programm, Listen, Bräuche, Sätze)
src/lib/lunar/                            Mondkalender: Umrechnung, Tagesurteil, Mondphase
src/lib/cards/                            Einladungskarte als Bild
src/screens/                              overview · tasks · budget · vendors · guests (Gäste, Anreise, Geschenke, Tischplan)
                                          calendar · program · lists · culture · cards · search · settings · install
worker/                                   src/index.ts · migrations/ · wrangler.jsonc · tsconfig.json · vitest.config.ts · test/
tests/unit/ · tests/component/            Vitest
e2e/                                      Playwright-Specs · helpers/ · pages-server.mjs
.claude/agents/                           explorer · fliessband · zusammenfasser · pruefer · builder
.github/workflows/deploy.yml
CLAUDE.md · PLAN.md · PROGRESS.md · tests.json
```

Ein npm-Projekt mit einer Lockfile; `worker/` hat eigene Wrangler-, TypeScript- und Vitest-Konfiguration, aber keine eigene `package.json`.

### 3.2 Werkzeuge und feste Versionen (am 15.12.2026 gemeinsam installiert und ausgeführt)

| Paket | Version | Hinweis |
|---|---|---|
| Node | ≥ 22.22.2 | Untergrenze von jsdom |
| svelte | 5.61.1 | |
| vite | 8.4.4 | |
| @sveltejs/vite-plugin-svelte | 7.3.3 | |
| vite-plugin-pwa | 2.0.0 | `injectManifest`, `injectRegister: false` |
| workbox-precaching / workbox-routing | 7.4.1 | |
| typescript | **6.0.3** | 7.0.x bricht svelte-check; nicht anheben, bis 7.1 stabil und unterstützt ist |
| svelte-check | 4.8.1 | |
| vitest | 5.1.2 | Projekte: unit (node), component (jsdom), worker |
| @testing-library/svelte · jsdom | 5.4.2 · 31.3.0 | |
| @playwright/test | **1.63.0 exakt** | passt zu den vorinstallierten Browsern; bringt WebKit 26.6 |
| fake-indexeddb · idb | 6.2.9 · 8.0.4 | |
| wrangler · @cloudflare/vitest-plugin | 4.173.1 · 1.11.3 | nur gemeinsam anheben |
| jspdf · jspdf-autotable | 4.2.1 · 5.0.9 | ab Phase 5 |
| qr | 0.7.2 | QR erzeugen und lesen, ab Phase 3 |
| sharp | 0.35.6 | nur für `scripts/gen-assets.mjs` |
| npm-Override | `glob` 15.0.5 | räumt vier Audit-Meldungen aus workbox-build ab; fällt weg, wenn er den Build bricht |

Vor Phasenbeginn werden die Versionen nicht „auf neu“ gezogen; ein Anheben ist eine bewusste Änderung mit Änderungslog-Zeile.

### 3.3 Datenmodell

Jeder Datensatz: `id` (Zeichenkette), `type`, `updatedAt` (Millisekunden), `deleted` (Löschmarke) und die Felder des Typs. Unbekannte Felder bleiben beim Ändern erhalten (immer `{...alt, ...änderung}`), damit ein älterer App-Stand nichts wegschneidet. Texte werden bei der Eingabe nach NFC normalisiert. Kalendertage sind Zeichenketten `JJJJ-MM-TT` ohne Uhrzeit und Zeitzone; „heute“ ist der Kalendertag des Geräts.

| Typ | Kennung | Felder |
|---|---|---|
| `wedding` | fest `setting:wedding` | `date?` (Hochzeitsdatum), seit Schema 3 `nameA?`, `nameB?`, `place?`, `birthA?`, `birthB?`, `replyBy?`, `budget?` (Rahmen: Betrag und Währung), seit Schema 5 `planFrom?` (Tag, ab dem geplant wird) |
| `estimate` (Schema 5) | fest `setting:estimate` | `total`, `split?` (`bride`, `groom`, `both`), `closed?` („Liste vollständig“) |
| `savings` (Schema 5) | fest `setting:savings` | `saved`, `monthly`, `currency`, `asOf` (Tag des Eintrags), `counted[]` (Zahlungen vom selben Tag, die schon abgezogen waren) |
| `rate` | fest `setting:rate` | `manual?` (manueller Kurs, VND je 1 EUR) |
| `profile` | fest `profile:a`, `profile:b` | seit Schema 2 nur noch Löschmarke aus Version 1 (Profile entfallen, Änderungslog 18.12.) |
| `category` | zufällig bzw. `tpl:cat:<schlüssel>` | `name`, `tpl?`, `order` |
| `task` | zufällig bzw. `tpl:task:<schlüssel>` | `title`, `tpl?`, `due?` (`{date}` oder `{offsetDays}`), `categoryId?`, `done`, `note`, seit Schema 5 `own?` (von Hand geöffnet: Die Daten haken sie nicht mehr ab) |
| `budgetItem` | zufällig bzw. `budget:<vendorId>`, aus dem Budget-Start `budget:start:<categoryId>` | `categoryId?`, `title`, `plan`, `per?` (`person`/`table`, ohne Angabe Gesamtbetrag), `currency`, `dueDate?`, `note`, `vendorId?`, `includes?` (beim Budget-Start ausgelassene Kategorie, die dieser Anteil mit abdeckt). Ohne Titel und ohne Dienstleister ist ein Posten der Anteil seiner Kategorie: Angezeigt wird, was davon noch nicht in anderen Posten steckt; seine Frist gilt für alle Posten darin ohne eigene (`shares.ts`). Seit Schema 5: `min?`, `extra?`, `service?`, `tax?` (Preisform), `forGuests?` (Gästezahl, für die der Anteil gilt), `instalments?` (Raten: `id`, `percent?` oder `amount?`, `due?`; die letzte ist der Rest) |
| `payment` | zufällig | `budgetItemId`, `amount`, `currency`, `date`, `kind` (`deposit`/`rest`), `fixedRate?`, `settles?` (die Zahlung hat einen Anteil ganz bezahlt: der Betrag, mit dem er feststeht, und der Kurs dieses Tages), seit Schema 5 `parts[]?` (welche Raten sie trägt: `id`, `amount`, `of?` = Höhe, bei der die Rate damit beglichen ist). „Bezahlt“ nutzt eine aus Posten und Rate abgeleitete Kennung |
| `vendor` | zufällig | `name`, `categoryId?`, `phone`, `zalo`, `email`, `address`, `mapUrl?`, `status` (`idea`/`requested`/`offer`/`booked`/`cancelled`), `notes`, `rating?` (1–5) |
| `offer` | zufällig | `vendorId`, `title`, `price`, `currency`, `values[]` (`label`, `value`), `note`, seit Schema 5 `per?`, `min?`, `extra?`, `service?`, `tax?` (Preisform) |
| `guest` | zufällig | `name`, `side` (`bride`/`groom`/`both`), `household`, `status` (`open`/`yes`/`no`), `companions`, `note`, `fromGermany`, `arrival?`, `departure?`, `lodging?`, seit Schema 3 `phone?`, `diet?`, `invited?`, seit Schema 5 `dietCount?` (Personen, für die die Angabe gilt) |
| `gift` | zufällig | `guestId`, `amount`, `currency`, `note` |
| `table` | zufällig | `name`, `seats` (Standard 10), `order` |
| `seat` | fest `seat:<guestId>` | `guestId`, `tableId` (oder leer) |
| `event` (Schema 3) | zufällig bzw. aus der Vorlage abgeleitet | `title`, `tpl?`, `on` (`{date}` oder `{offsetDays}`), `start?`, `end?`, `place`, `dress`, `note`, `appointment?` (Termin mit Dienstleistern: steht in Kalender, „Als Nächstes“, Suche und `.ics`, nicht im Festprogramm), `vendorId?` (Dienstleister des Termins) |
| `list` (Schema 3) | zufällig bzw. aus der Vorlage abgeleitet | `name`, `tpl?`, `order` |
| `listItem` (Schema 3) | zufällig bzw. aus der Vorlage abgeleitet | `listId`, `title`, `tpl?`, `done`, `order` |

- **Beträge** sind ganze Zahlen in der kleinsten Einheit (Cent bzw. Đồng) in der eingegebenen Währung. Umgerechnet wird nur für die Anzeige. Kurs = VND je 1 EUR.
- **Umrechnung:** Planbeträge werden je Währung summiert und dann zum geltenden Kurs umgerechnet. Zahlungen mit fixiertem Kurs werden einzeln zu ihrem Kurs umgerechnet und dann summiert. Geltender Kurs: der zuletzt geholte Tageskurs (gerätelokal gemerkt, mit Datum), solange er höchstens 7 Tage alt ist; sonst der manuelle Kurs; fehlt auch der, der ältere Tageskurs mit Datum. Ohne jeden Kurs zeigt die App nur die Summen je Währung und den Hinweis „Kurs fehlt“.
- **Abgeleitete Kennungen** sorgen dafür, dass es bestimmte Datensätze höchstens einmal gibt, auch wenn beide Geräte gleichzeitig tippen: ein Sitzplatz je Gast, ein verknüpfter Budgetposten je Dienstleister, jeder Vorlagen-Eintrag genau einmal.
- **Vorlagen-Einträge** tragen `tpl`. Solange `title`/`name` leer ist, zeigt die App den Text aus der Sprachdatei des Geräts; sobald jemand den Text ändert, gilt der eigene Text.
- **Fristen:** `{date}` ist ein fester Tag. `{offsetDays}` ist relativ zum Hochzeitsdatum (negativ = davor); ohne Hochzeitsdatum wird „ca. … vorher/nachher“ angezeigt, die Aufgabe gilt nie als überfällig und sortiert nach den datierten Aufgaben in der Reihenfolge des Abstands.
- **Schema-Version:** Konstante `SCHEMA_VERSION` in `meta` und in jedem verschlüsselten Datensatz bzw. jeder Sicherung. `migrations.ts` enthält je Versionsschritt eine reine Funktion pro Datensatz; sie läuft beim Start über die lokale Datenbank, beim Import über die Sicherung und beim Abgleich über ältere empfangene Datensätze. Empfängt ein Gerät eine neuere Version, als es kennt, wendet es nichts an, zeigt „Update nötig“ und stößt die Update-Suche an.

### 3.4 Lokale Speicherung

IndexedDB über `idb` mit drei Stores:

- `records` (Schlüssel `id`, Index `type`): alle Datensätze samt Löschmarken.
- `outbox` (Schlüssel `id`): je geändertem Datensatz höchstens ein Eintrag (Warteschlange, zusammengefasst).
- `meta` (Schlüssel–Wert, nur dieses Gerät): Schema-Version, Sprache, Kopplung (Code, Raum, Schlüssel), Sync-Marke, Kurs-Cache, Datum der letzten Sicherung.

Beim Start lädt `store.svelte.ts` alle Datensätze in reaktive Maps; jede Nutzeraktion schreibt Datensatz und Warteschlangen-Eintrag in **einer** Transaktion und stempelt `updatedAt = max(jetzt, bisheriger Wert + 1)`. Der Wrapper hält eine Verbindung, schließt bei `versionchange`, öffnet bei verlorener Verbindung neu und wiederholt einmal; letzter Ausweg ist ein Hinweis „App neu laden“. In der installierten App wird `navigator.storage.persist()` aufgerufen.

### 3.5 Kopplung und Sync

- **Paar-Code:** 24 Zeichen Crockford-Base32 in Vierergruppen (22 Zufallszeichen = 110 Bit, 2 Prüfzeichen aus SHA-256). Eingabe verzeiht Groß/Klein, Trennzeichen und O/0, I/L/1; Tippfehler fängt die Prüfsumme lokal ab. Der Code wird nie übertragen.
- **Ableitung (WebCrypto, HKDF-SHA-256, Salt `double-joy/v1`):** `room` → 32 Byte → 64 Hex-Zeichen Raum-Kennung · `enc` → AES-GCM-256-Schlüssel (nicht exportierbar) · `id` → HMAC-SHA-256-Schlüssel (nicht exportierbar). Im Gerät gespeichert werden der Code (zum erneuten Anzeigen) und die Schlüssel; beim Start wird geprüft, dass die Schlüssel lesbar sind, sonst wird neu abgeleitet.
- **Blinde Kennungen:** Der Server sieht statt `seat:…` oder `tpl:task:…` nur `sid = base64url(HMAC(idKey, id))`, gekürzt auf 22 Zeichen.
- **Umschlag:** `data = base64(0x01 ‖ Nonce(12) ‖ AES-GCM(JSON {v, r}))`, Zusatzdaten `Raum|sid|updatedAt`. `v` ist die Schema-Version, `r` der vollständige Datensatz einschließlich Typ und Löschmarke.
- **Server (D1):** `records(room, id, seq, updated_at, data)`, Primärschlüssel `(room, id)`, eindeutiger Index `(room, seq)`. Schreiben mit einer Anweisung je Datensatz in einem `db.batch()`: `seq = MAX(seq)+1` des Raums, `ON CONFLICT … DO UPDATE … WHERE excluded.updated_at > records.updated_at`. Gleicher oder älterer Zeitstempel = „stale“, nichts wird geschrieben. Zeilen werden nie einzeln gelöscht.
- **Endpunkte:** `GET /v1/rooms/{room}/changes?since={seq}&limit={n}` → `{changes[], seq, more}` · `POST /v1/rooms/{room}/changes` (Text-Body mit JSON, dadurch keine Vorabanfrage) → `{results[], seq}`. Sonst nichts.
- **Grenzen im Worker:** nur erlaubte Herkunft (`https://<github-user>.github.io`, lokal die Test-Ports), sonst 403 · Body ≤ 256 KiB, ≤ 100 Änderungen je Anfrage, Datensatz ≤ 65 536 Zeichen → 413 · `updatedAt` höchstens 24 h in der Zukunft → 400 · Seiten ≤ 200 Zeilen und ≤ 256 KiB · Raum-Obergrenze über `MAX(seq)` und Mengenbegrenzung je Raum → 429 · immer `Cache-Control: no-store`.
- **Client-Ablauf je Durchgang:** (1) Warteschlange senden; „stored“ und „stale“ entfernen den Eintrag, sofern der Datensatz seither nicht erneut geändert wurde. (2) Ab der gemerkten Marke seitenweise holen; ein empfangener Datensatz wird übernommen, wenn er lokal fehlt, neuer ist oder gleich alt und nicht in der Warteschlange steht; ist er älter als der lokale und steht nicht in der Warteschlange, wird der lokale erneut eingereiht. (3) Marke nur aus GET-Antworten fortschreiben. Meldet der Server eine kleinere Marke als die eigene, beginnt das Gerät bei 0 und reiht alles neu ein.
- **Auslöser:** 2 s nach jeder Änderung, bei Rückkehr in die App, alle 30 s solange sichtbar, bei `online`. Fehler jeder Art (Cloudflare-Fehlerseiten tragen keine CORS-Kopfzeilen) gelten einheitlich als „nicht erreichbar“ mit wachsender Wartezeit bis 5 min.
- **Status:** nicht gekoppelt · aktuell · ausstehend · offline · Update nötig.
- **Bedrohungsmodell in einem Satz:** Der Server und jeder Mitleser sehen weder Inhalte noch Datensatzarten; wer die Raum-Kennung kennt, könnte Zeilen mit Müll überschreiben oder alte Zeilen wieder einspielen – die Geräte verwerfen Unentschlüsselbares, behalten ihre lokale Kopie und stellen sie wieder ein. Ein Dienst-Ausfall verzögert nur den Abgleich.

### 3.6 Update-Ablauf und Auslieferung

- Service Worker (`src/sw.ts`): Precache der App-Shell, Schriften (`ttf`), Icons und nachgeladenen Blöcke; Startbilder ausgenommen; Navigations-Rückfall auf `index.html`; kein automatisches `skipWaiting`; `clients.claim()` beim Aktivieren. Fremde Adressen (Kursquellen, Worker) fasst er nicht an.
- Registrierung von Hand nur im Produktions-Build mit `updateViaCache: 'none'`; Suche bei Rückkehr höchstens einmal je Minute und über den Knopf; Hinweis bei wartendem Worker; Übernahme erst auf Tippen; genau ein Neuladen bei `controllerchange`.
- Keine Pfad-Navigation und keine URL-Änderungen: Die App hat eine Adresse, Navigation ist Zustand (Tab und Stapel). Das vermeidet 404 bei Pages und erneute Kamera-Abfragen.
- Workflow `deploy.yml` bei Push auf `main`: Typecheck → Vitest → Build → Playwright → Deploy Pages → (ab Phase 3) D1-Migrationen und Worker-Deploy. Fehlt ein Schritt, wird nichts ausgeliefert. Fehlen die Cloudflare-Secrets, wird der Worker-Teil übersprungen statt rot.

### 3.7 Oberfläche

- App-Hülle: `html`/`body` fest, eine Flex-Spalte mit `100dvh`, ein innerer Scrollbereich, Tab-Leiste als normales Kind (nicht `position: fixed`), solange ein Eingabefeld den Fokus hat ausgeblendet. Sheets mit Eingaben in voller Höhe.
- Safe Area nur über `--safe-top/-right/-bottom/-left` (einzige Stelle mit `env()`); Tests überschreiben diese Variablen.
- Farben: tiefes Rot als Akzent, warmer heller Grund, Text in dunklem Rotbraun; Gold nur für Flächen und Linien. Nur helles Farbschema.
- Schrift: Be Vietnam Pro Regular und SemiBold als TTF, dieselben Dateien für Oberfläche und PDF.
- Alle Eingabefelder mindestens 16 px (sonst zoomt iOS), Tap-Ziele mindestens 44 px, `prefers-reduced-motion` schaltet Übergänge ab.
- Querformat: gleiche Anordnung mit seitlichen Sicherheitsabständen; kein Drehhinweis.

### 3.8 Teststrategie

- **Vitest:** Logik (Modell, Geld, Datum, Migration, Speicher mit fake-indexeddb, Sync-Engine gegen einen Schein-Server, Krypto, CSV, PDF-Text) und Komponenten (jsdom). Worker-Tests laufen mit `@cloudflare/vitest-plugin` in workerd.
- **Playwright**, zwei Projekte bei 440×956, Skalierung 3, Touch: `webkit-iphone` (Pflicht für alle Abläufe) und `chromium-touch` (nur für echte Touch-Eingabe über CDP und als Gegenprobe).
- **WebKit-Rezept:** Offline wird über einen nicht erreichbaren Server simuliert (`e2e/pages-server.mjs` mit Schalter), nie über `setOffline` plus Neuladen · nach einem Update nie auf `controller.state === 'activated'` warten · WebKit sucht 1 s nach jeder Navigation selbst nach Updates · `navigator.share`, Kamera und Standalone-Modus fehlen und werden in Tests ersetzt · Schlüssel in IndexedDB werden in echtem WebKit geprüft.
- **Server für Tests:** `vite preview` (Port 4173) für normale Abläufe, Pages-ähnlicher Server (4174, `max-age=600`, echte 404) für Update und Offline, `wrangler dev` (8787) für Sync.
- **Screenshots:** je Bildschirm und Sprache mit Safe-Area-Überlagerung (Dynamic Island, Home-Indikator) und einer Prüfung, dass kein bedienbares Element darunter liegt; Ablage unter `test-results/` (nicht im Repo), kein Pixelvergleich.
- **Lücke:** Playwright-WebKit 26.6 unter Linux ist nicht iOS 27 auf dem Gerät. Alles, was nur das Gerät zeigt, steht je Phase in der Liste „vom Auftraggeber zu prüfen“.

## 4. Ergebnisse der Machbarkeitsproben (Phase 0)

Die Proben lagen unter `spikes/` und sind gelöscht; hier steht, was sie belegt haben.

| Thema | Ergebnis | Beleg |
|---|---|---|
| Toolchain | Versionen aus 3.2 installieren ohne Konflikt; Build, Typecheck und Tests grün. TypeScript 7.0.2 und Playwright 1.66 scheitern. | ausgeführt |
| Update-Ablauf | Warten → Hinweis → Tippen → genau ein Neuladen, zwei offene Fenster, Offline-Start aus dem Precache: 10/10 in Chromium und in WebKit 26.6 gegen einen Pages-ähnlichen Server. `registration.update()` umgeht `max-age=600`, außer bei `updateViaCache: 'all'`. | ausgeführt |
| WebKit im Container | läuft nach apt und Download; WebCrypto (HKDF, AES-GCM, HMAC), nicht exportierbarer Schlüssel in IndexedDB, Service Worker auf localhost funktionieren. | ausgeführt |
| Worker + D1 | 25/25 Verhaltensprüfungen lokal; Schreibanweisung und Seitenabruf wie in 3.5. Tagesbedarf zweier Geräte: ca. 1 300 Anfragen (1,3 % von 100 000), 900 geschriebene Zeilen (0,9 % von 100 000), 2 500 gelesene Zeilen (0,05 % von 5 Mio.). Ein `COUNT(*)` je Push würde 12 % des Lesekontingents kosten und entfällt. | ausgeführt, lokal |
| Vorabanfragen | GET ohne eigene Kopfzeilen und POST als Text lösen in Chromium und WebKit keine Vorabanfrage aus. | ausgeführt |
| Kursquelle | Frankfurter v2 (`/v2/rate/EUR/VND`) und open.er-api.com liefern VND ohne Schlüssel mit CORS; Abweichung untereinander ca. 0,4 %. Abruf braucht `cache: 'no-store'`. | ausgeführt |
| PDF | jsPDF + autoTable mit Be-Vietnam-Pro-TTF: alle vietnamesischen Zeichen korrekt (Sichtprüfung des gerenderten PDFs, 174/174 Texte auslesbar), 137 KiB gzip, ca. 65 ms. WOFF2 als PDF-Schrift ergibt leere Seiten bei bestandener Textprüfung – deshalb TTF und eine Sichtprüfung im Test. | ausgeführt |
| Ziehen | Eigene Umsetzung mit Pointer Events: Chromium 19/19 (davon 10 mit echter Touch-Eingabe), WebKit 9/9 (Tippen echt, Ziehen mit nachgebildeten Touch-Ereignissen). 300 Gäste und 30 Tische ohne Virtualisierung flüssig. `touch-action` muss vor der Berührung gelten. | ausgeführt |
| Startbilder | 11 iPhone-Klassen × 2 Ausrichtungen = 22 Bilder, je Klasse trifft genau ein Link; eigenes sharp-Skript erzeugt sie reproduzierbar (ca. 145 kB). | ausgeführt |
| Safe Area im Test | Variablen plus Überlagerung erkennen ein fehlerhaftes Layout und lassen ein korrektes durch. | ausgeführt |
| QR | Paket `qr` erzeugt und liest (22 kB gzip, kein WASM); alle Kombinationen lesbar, auch aus einem gedrehten, verrauschten Kamerabild. | ausgeführt |
| Subagenten | Felder `model` (`haiku`/`sonnet`/`opus` oder volle Kennung) und `effort` (`low`/`medium`/`high`/`xhigh`/`max`); `Agent` aus `tools` weglassen verhindert weitere Subagenten. mittel = `medium`, hoch = `high`, extra = `xhigh`. | aktuelle Doku |
| iOS (nur Doku und Quelltext, nicht am Gerät) | iOS 27 ist aktuell · Teilen mit Datei braucht eine Nutzergeste, gültig 5 s · Home-Bildschirm-Apps sind von der 7-Tage-Löschung ausgenommen, Speicher ist von Safari getrennt, Icon löschen löscht die Daten · Kamera in der installierten App möglich, Erlaubnis je Sitzung · Kamera-App öffnet Links in Safari, nicht in der App · Hochformat-Angabe wird ignoriert · Eingaben unter 16 px zoomen. | nicht ausgeführt |

Nicht prüfbar aus der Sitzung und deshalb eingeplant: echtes iPhone, echtes Cloudflare-Konto (Mengenbegrenzung im Free-Plan, Zeilenzählung in Produktion), Verhalten des Pages-CDN direkt nach einem Deploy, Nutzungsbedingungen von open.er-api.com (nur aus zweiter Hand gelesen).

## 5. Entscheidungsregister

„Entschieden von“: **A** = Auftraggeber · **C/A** = Empfehlung von Claude, vom Auftraggeber mit „entscheide du“ übernommen · **C** = Vorentscheidung von Claude (Widerspruch bei der Freigabe möglich).

### 5.1 Richtungsentscheidungen

| Nr. | Entscheidung | Gewählt | Verworfen | Grund | Entschieden von |
|---|---|---|---|---|---|
| E1 | Stand von Sitzung zu Sitzung | Am Phasenende Push auf `main` nach Freigabe; Zwischenstände ohne Rückfrage auf den Sitzungs-Branch | Pull Request je Phase · nur am Phasenende pushen | Die nächste Sitzung klont `main`; Container können abgeräumt werden | C/A |
| E2 | Zuschnitt der Datensätze | Fein: Zahlung, Angebot, Geschenk, Sitzplatz als eigene Datensätze; Beträge in kleinster Einheit | Verschachtelt im Elterndatensatz | Konfliktregel gilt je Datensatz; so geht bei gleichzeitiger Arbeit am wenigsten verloren | C/A |
| E3 | Dienstleister → Budgetposten | Genau ein verknüpfter Posten, Kennung aus dem Dienstleister abgeleitet; Feld `vendorId` am Posten | Mehrere verknüpfte Posten mit Auswahl im Formular | „Genau einer“ gilt auch bei gleichzeitigem Tippen; spätere Erweiterung ohne Datenumbau möglich | C/A |
| E4 | Kategorien | Eine gemeinsame, änderbare Liste für Budget, Dienstleister, Aufgaben | Getrennte Listen je Modul | Gebuchter Dienstleister landet ohne Zuordnung in der passenden Budgetkategorie | C/A |
| E5 | Sprache der Vorlagen-Inhalte | Zweisprachig über Schlüssel, bis der Text geändert wird | Einmalig in der Sprache des ladenden Geräts | Jedes Gerät liest die Vorlage in seiner Sprache | C/A |
| E6 | Fristen ohne Hochzeitsdatum | Relativ gespeicherte Fristen (`offsetDays`), die mit dem Datum wandern | Vorläufiges Datum und Sammelverschieben | Das Datum ist optional und steht noch nicht fest | C/A |
| E7 | Tab-Leiste | Übersicht · Aufgaben · Budget · Dienstleister · Gäste; Einstellungen über Zahnrad in der Übersicht; Tischplan und Geschenke unter Gäste | Wie im Prompt mit „Mehr“ · Dienstleister statt Übersicht | Alle Module einen Tipper entfernt; Dienstleister werden zuerst am meisten gebraucht | C/A |
| E8 | Sync-Format und Protokoll | Server entscheidet „letzte Änderung gewinnt“ über `updatedAt` im Klartext; Marke je Raum; ein AES-GCM-Chiffrat je Datensatz; blinde Kennungen (3.5) | Server speichert nur, Geräte gleichen selbst aus · Protokoll aller Änderungen zum Nachspielen | Einfachste Regel, die nachweislich zusammenläuft; der Server erfährt nur den Änderungszeitpunkt | C/A |
| E9 | Schlüsselableitung und Code | HKDF-SHA-256; 24 Zeichen mit Prüfzeichen | PBKDF2 mit 600 000 Runden · Argon2 (WASM) | Der Code ist zufällig mit 110 Bit; Streckung bringt nichts, Argon2 verletzt „nur WebCrypto“ | C/A |
| E10 | Kopplung per QR | Scanner in der App (Kamera, Paket `qr`), dazu Einfügen und Eintippen | QR als Link für die Kamera-App · nur Kopieren | Die Kamera-App öffnet Safari, dessen Speicher von der App getrennt ist | C/A |
| E11 | Statusleiste | `black-translucent` mit `viewport-fit=cover`; tiefrotes Kopfband hinter Uhr und Dynamic Island (weiße Systemschrift) | Statusleiste `default` (Inhalt beginnt darunter) | Einziger Weg, den Hintergrund bis unter die Uhr zu ziehen; muss vor der ersten Installation feststehen | C/A |
| E12 | PDF und Schrift | jsPDF + autoTable; Be Vietnam Pro als TTF in zwei Schnitten für Oberfläche und PDF | pdfmake (doppelt so groß, bleibt Ausweichlösung) · Systemschrift | Kleinste und schnellste Lösung mit belegter vietnamesischer Darstellung; eine Schriftquelle | C/A |
| E13 | Ziehen | Eigene Umsetzung (ca. 230 Zeilen); Aufnehmen über einen Griff mit festem `touch-action: none` | Langes Drücken auf der Zeile · @dnd-kit/svelte (bleibt Ausweichlösung) | Besteht alle Proben; der Griff ist der auf iOS verlässlichste Auslöser und lässt die Zeile scrollen | C/A |
| E14 | Kursquelle | Frankfurter v2, ersatzweise open.er-api.com (mit Quellenhinweis), direkt aus dem Browser; kein Umweg über den Worker | Nur eine Quelle · Abruf über den Worker | Zwei unabhängige Betreiber; ein Ausfall friert den Kurs nicht ein | C/A |
| E15 | Import einer Sicherung | Ersetzen: der Stand der Sicherung gewinnt überall, lokal Zusätzliches wird gelöscht markiert | Zusammenführen nach Zeitstempel | Nur so holt eine Wiederherstellung versehentlich Gelöschtes zurück | C/A |
| E16 | Koppeln mit vorhandenen Daten | Zusammenführen: beide Bestände bleiben, je Datensatz gewinnt die letzte Änderung | Zweites Gerät übernimmt nur den Raum | Nichts geht verloren; Einzelstücke haben feste Kennungen und verdoppeln sich nicht | C/A |
| E17 | Begleitpersonen | Anzahl am Gast; am Tisch belegt ein Gast 1 + Begleitung Plätze | Begleitpersonen als eigene Gäste mit Verknüpfung | Deckt Zähler und Belegung ab; wer getrennt sitzen soll, wird eigener Gast | C/A |

### 5.2 Vorentscheidungen von Claude

| Nr. | Entscheidung | Grund |
|---|---|---|
| V1 | IndexedDB über `idb`; ein Store für alle Datensätze, Warteschlange und Meta getrennt; alle Datensätze im Speicher gespiegelt | Ein Weg für Sync, Export und Migration; wenige tausend Datensätze passen bequem in den Speicher |
| V2 | Keine Router-Bibliothek, keine URL-Änderungen | Pages hat keinen Rückfall für Unterpfade; Adresswechsel können die Kamera-Erlaubnis verwerfen |
| V3 | Eigene typisierte Sprachdateien statt Bibliothek; `Intl` für Zahlen, Währungen, Datum; ein Namensraum je Modul | Fehlende Schlüssel fallen beim Typecheck auf; parallele Arbeit ohne Konflikte |
| V4 | Service-Worker-Registrierung von Hand statt `virtual:pwa-register` | Nur so sind Drosselung, Ergebnis-Meldung und `updateViaCache` steuerbar (erprobt) |
| V5 | Ein npm-Projekt, eine Lockfile, eine TypeScript-Version | Der Worker prüft auch mit TypeScript 6.0.3 sauber |
| V6 | Playwright 1.63.0 in Container und Workflow | Gleiche Browser an beiden Orten; die Lücke zu iOS 27 schließt die Geräteliste |
| V7 | Startbilder und Icons mit eigenem sharp-Skript erzeugen und committen; 11 Klassen × 2 Ausrichtungen; nicht im Precache | Volle Kontrolle über Motiv und Dateinamen; das Gerät lädt nur sein eines Bild |
| V8 | Gleich alter Zeitstempel gilt als veraltet (erster gewinnt); Geräte stempeln `max(jetzt, bekannt + 1)` | Wiederholungen kosten nichts, keine Endlosschleifen, Uhren-Abweichungen bleiben folgenlos |
| V9 | Mengenbegrenzung über die Rate-Limiting-Bindung je Raum, als optional programmiert; Ausweichlösung Zähler in D1 nur für POST | Verfügbarkeit im Free-Plan ist erst beim ersten Deploy prüfbar |
| V10 | Kein Zugangsschutz für das Anlegen von Räumen; Restrisiko (jemand verbraucht das Tageskontingent) wird hingenommen | Es verzögert nur den Abgleich; die Daten liegen auf den Geräten |
| V11 | D1 mit Standort-Hinweis Westeuropa, keine feste Jurisdiktion | Inhalte sind verschlüsselt; die Jurisdiktion wäre unumkehrbar |
| V12 | Tageskurs gerätelokal gemerkt; Kursmodus und manueller Kurs werden abgeglichen | Kein täglicher Schreibkonflikt; beide Geräte rechnen im manuellen Modus gleich |
| V13 | Kursmodus `auto`/`manual` als Schalter | Ohne Schalter könnte der manuelle Kurs einen eingefrorenen Tageskurs nicht ersetzen |
| V14 | Kartenlink: Google-Maps-Suche aus der Adresse, wahlweise eigener Link | In Vietnam die brauchbarste Karte |
| V15 | ~~„Zuständig“ und „bezahlt von“: Profil A, Profil B, beide~~ – **entfallen am 18.12.2026** | Der Auftraggeber: „Wir machen alles zusammen, keine Trennung“ |
| V16 | Haushalt als Freitext mit Vorschlägen aus vorhandenen Werten | Kein eigener Datensatztyp nötig |
| V17 | Nur helles Farbschema; Gold nur für Flächen und Linien, Text in dunklem Rotbraun | Gold-Text erreicht auf hellem Grund kein AA; so steht es als Alternative im Prompt |
| V18 | Querformat: gleiche Anordnung mit seitlichen Abständen, kein Drehhinweis | iOS ignoriert die Hochformat-Angabe |
| V19 | Im Safari-Tab auf dem iPhone zeigt die App zuerst die Installationsanleitung („Im Browser fortfahren“ bleibt möglich) | Daten im Safari-Tab wandern nicht in die installierte App und unterliegen der 7-Tage-Löschung |
| V20 | Dateien werden zuerst über das Teilen-Menü angeboten, Download ist Rückfall; dauert die Erzeugung länger als etwa 3 s, wird in zwei Schritten geteilt | Downloads können in der installierten App in einer Sackgasse enden |
| V21 | PDF einsprachig in der Sprache des Geräts; Zeichen ohne Glyphe werden durch „?“ ersetzt | Passt in die Spaltenbreite; jsPDF kann keine fehlenden Zeichen überspringen |
| V22 | CSV: Semikolon, BOM, CRLF, Anführungszeichen nach RFC 4180, Beträge mit Dezimalkomma ohne Tausenderpunkt, Datum `JJJJ-MM-TT`, Schutz vor Formeln (`=`, `+`, `-`, `@` am Zellanfang) | Öffnet in Excel mit deutschen wie vietnamesischen Einstellungen |
| V23 | Vorlage ist wiederholbar und überall dort angeboten, wo noch keine Aufgaben und Posten bestehen, sowie in den Einstellungen | Feste Kennungen verhindern Doppelte, auch nach dem Koppeln |
| V24 | Während eines Zieh-Vorgangs werden eingehende Änderungen am Tischplan bis zum Loslassen zurückgestellt | Verschwindet die gezogene Zeile, bricht das Ziehen ab |
| V25 | Screenshots liegen nicht im Repo; keine Pixelvergleiche | Container und Workflow nutzen unterschiedliche Chromium-Stände |
| V26 | Echte Daten ab der ersten Installation sind möglich, wenn bis zum Koppeln (Phase 3) regelmäßig eine Sicherung exportiert und das Icon nicht gelöscht wird; die App zeigt das Datum der letzten Sicherung | Bis zum Sync ist die JSON-Sicherung der einzige Schutz |
| V27 | Öffentliche Konfigurationswerte: Sync-Adresse und Konto-Kennung als Repository-Variable bzw. Secret, erlaubte Herkunft aus dem Repo-Besitzer berechnet; nur die D1-Kennung steht im Repo | Die Worker-Adresse enthält die Konto-Subdomain und könnte einen Namen tragen |

## 6. Risiken und Gegenmaßnahmen

| Risiko | Gegenmaßnahme |
|---|---|
| Verhalten nur am echten iPhone sichtbar (Statusleiste, Tastatur, Teilen, Kamera, Ziehen, Startbild) | Je Phase eine Geräteliste mit Entscheidungsregel; Statusleiste und Icon werden vor der ersten Installation festgelegt und direkt nach Phase 2 geprüft, bevor echte Daten eingegeben werden |
| Icon löschen oder App erneut hinzufügen löscht bzw. spaltet die lokalen Daten | Hinweis in der Installationsanleitung; Datum der letzten Sicherung sichtbar; nach Phase 3 ist das zweite Gerät bzw. der Server die Kopie |
| IndexedDB-Verbindung geht nach langer Zeit im Hintergrund verloren | Wrapper öffnet neu und wiederholt einmal; sonst Hinweis „App neu laden“ |
| Paar-Code ist die einzige Zugangssicherung | 110 Bit Zufall; „Neuen Code erzeugen“ zieht in einen neuen Raum um; der Code steht nie in Adressen oder Anfragen |
| Gleichzeitige Änderung desselben Datensatzes verliert eine Seite | Feiner Zuschnitt (E2), feste Kennungen für Einzelstücke |
| Uhr eines Geräts geht falsch | Stempelregel V8; der Server lehnt Stempel ab, die mehr als 24 h in der Zukunft liegen |
| Kursdienst fällt aus oder ändert sich | Zweite Quelle, Plausibilitätsprüfung, Modus „manuell“; Quellen hinter einer kleinen Schnittstelle |
| Free-Plan-Grenzen oder Missbrauch der offenen Endpunkte | Bedarf liegt bei rund 1 % der Kontingente; Größen- und Mengengrenzen; Geräte warten und holen nach |
| Rate-Limiting-Bindung im Free-Plan nicht verfügbar | Optional programmiert; Ausweichlösung D1-Zähler (V9); Prüfung beim ersten Deploy |
| Werkzeuge ändern sich schnell (Wrangler, Vitest-Plugin, TypeScript 7) | Feste Versionen; Anheben nur als bewusste Änderung |
| Pages-CDN liefert kurz nach dem Deploy noch den alten Service Worker | „Nach Updates suchen“ kann dann kurz „aktuell“ melden; nach dem ersten Deploy gemessen und in PROGRESS.md vermerkt |
| PDF-Seite ist leer, obwohl der Text auslesbar ist | TTF statt WOFF2; Test prüft zusätzlich das gerenderte Bild |
| Ziehen wird auf iOS vom Scrollen oder von Systemgesten gestört | Griff mit festem `touch-action: none`; Tippen ist gleichwertig; Ausweichlösung @dnd-kit |
| Vietnamesische Texte fehlerhaft | Gegenlesen durch die Verlobte; Korrekturen sind normale Änderungen |
| Personenbezogene Daten im öffentlichen Repo | Regel in CLAUDE.md; Platzhalternamen in Tests; Prüfung vor jedem Push; Konfigurationswerte nach V27 |
| Neue iPhone-Bildschirmklasse ohne Startbild | Geräteliste an einer Stelle (`scripts/devices.mjs`); Test „genau ein Link je Klasse“ |

## 7. Vom Auftraggeber zu erledigen

| Wann | Was |
|---|---|
| Vor dem ersten Deploy (Phase 2) | Auf github.com im Repo: Settings → Pages → Source „GitHub Actions“ wählen. Icon-Vorschau freigeben. |
| Nach Phase 2 | Installation auf beiden iPhones und Geräteliste Phase 2. |
| Phase 3 | Cloudflare-Konto, API-Token mit Workers- und D1-Schreibrecht, zwei Repo-Secrets und eine Repo-Variable anlegen; Geräteliste Phase 3. |
| Phase 4 | Vorlage gegenlesen (Liste kommt zu Phasenbeginn); Nutzungsbedingungen von open.er-api.com einmal lesen; CSV in Excel öffnen. |
| Phase 5 | Geräteliste Phase 5 (Ziehen, PDF teilen). |
| Phase 6 | Definition of Done bestätigen. |

---

## 8. Korrekturen nach der Gegenprüfung (15.12.2026)

Vier unabhängige Prüfer (Vollständigkeit, Sync und Krypto, iOS und Tests, Umfang und Widersprüche) haben den Entwurf gelesen; je ein Gegenprüfer hat versucht, jeden Befund zu widerlegen. Von 111 Befunden wurden 4 als Blocker und 53 als wichtig bestätigt oder teilweise bestätigt. Dieser Abschnitt hält fest, was daraus gilt. Wo er den Abschnitten 3 bis 7 widerspricht, gilt dieser Abschnitt.

### 8.1 Geänderte Arbeitsweise

| Thema | Gilt jetzt |
|---|---|
| Sitzungen und Modell | Der Auftraggeber hat angewiesen, in der laufenden Sitzung über Nacht durchzuarbeiten. Phasen 1 bis 6 laufen deshalb in **einer** Sitzung auf dem Modell dieser Sitzung (Fable 5.2) statt je Phase in einer neuen Sitzung auf Opus bzw. Sonnet. Die Phasenschnitte, Commits je Phase, PROGRESS.md und tests.json bleiben. |
| Subagenten | Parallele Arbeit läuft über Workflow-Agenten, denen Modell und Effort der fünf Rollen zugewiesen sind (builder: Sonnet/hoch · fliessband: Haiku/hoch · pruefer: Opus/mittel · explorer und zusammenfasser: Haiku/mittel). Die Definitionen unter `.claude/agents/` liegen für spätere Sitzungen bereit. |
| Push | Nur auf den Sitzungs-Branch. Push auf `main`, Standard-Branch umstellen, Pages einschalten, Deploys und alle Geräteprüfungen warten auf den Auftraggeber (Abschnitt 8.6). Typecheck, Tests und Build laufen im Workflow auch auf `claude/**`-Branches; ausgeliefert wird nur von `main`. |
| Freigaben im Plan | Icon-Vorschau, Vorlage und Cloudflare-Zugang werden vorbereitet und als „wartet auf Auftraggeber“ geführt, statt die Arbeit anzuhalten. Die Vorlage wird als Entwurf eingebaut und bleibt bis zum Gegenlesen so gekennzeichnet (Texte liegen in den Sprachdateien, Korrekturen sind normale Änderungen). |

### 8.2 Datenmodell

- **Einzelstücke getrennt:** `setting:wedding {date?}` und `setting:rate {manual?}` statt eines Datensatzes `settings`; beide entstehen erst mit der ersten echten Eingabe, gelesen wird mit Vorgabewerten. Ausnahme: Das Erzeugen eines Paar-Codes legt `setting:wedding` ohne Datum mit Zeitstempel 1 an, damit der Raum auch bei leerem Bestand entsteht (8.3).
- **Kein Kursmodus:** Der manuelle Kurs ist Rückfall nach fester Regel (Tageskurs höchstens 7 Tage alt → sonst manuell → sonst älterer Tageskurs). V13 entfällt; V12 lautet: Tageskurs gerätelokal, manueller Kurs abgeglichen.
- **Löschmarken** tragen nur `id`, `type`, `updatedAt`, `deleted`. Eine Änderung an einem gelöschten Datensatz geschieht nicht; das erneute Anlegen einer festen Kennung beginnt mit frischen Feldern.
- **Keine Kaskade.** Ein Datensatz zählt überall (Listen, Summen, Zähler, Belegung, CSV, PDF) nur, wenn er und sein Elterndatensatz bestehen: Zahlung → Budgetposten, Angebot → Dienstleister, Geschenk und Sitzplatz → Gast. Ein Sitzplatz an einem gelöschten Tisch gilt als nicht zugeordnet, eine gelöschte Kategorie als „ohne Kategorie“. Die Regel steht einmal in `selectors.ts`. Wird ein gelöschter verknüpfter Budgetposten erneut angelegt, erscheinen seine früheren Zahlungen wieder (gleiche Kennung).
- **Vorlagen-Einträge** entstehen mit festem Zeitstempel 1 und nur, wo es die Kennung lokal noch nicht gibt (eine Löschmarke zählt als vorhanden). Sie überschreiben nichts, holen Gelöschtes nicht zurück und verlieren beim Abgleich gegen jede echte Änderung. Die Vorlage wird beim ersten Start und im Leerzustand von Aufgaben und Budget angeboten, bis sie geladen oder abgelehnt ist (V23 neu).
- **Verknüpfter Budgetposten:** Titel = Name des Dienstleisters, Kategorie = dessen Kategorie; Planbetrag und Währung aus dem beim Anlegen gewählten Angebot oder leer. Ändert sich der Status später, bleibt der Posten bestehen; ein Hinweis nennt ihn und führt hin. Der Preis steckt im Anteil der Kategorie, ebenso jeder selbst angelegte Posten: Der noch nicht verplante Rest wird immer ausgerechnet und nie gespeichert. Ist auf den Anteil schon gezahlt, fragt die App beim Anlegen, ob die Zahlungen zu diesem Dienstleister gehören. Ist „Saal“ beim Budget-Start ausgelassen, zählt sein Preis zum „Essen“ und umgekehrt.
- **Schema-Version:** Ein neues optionales Feld erhöht sie nicht (dafür bleiben unbekannte Felder erhalten); neuer Typ, neuer Aufzählungswert oder geänderte Bedeutung erhöhen sie. Start-Migration und Migration beim Empfang ändern weder `updatedAt` noch die Warteschlange.
- **Längengrenzen** für Texteingaben (`MAX_LENGTH`) halten jeden Datensatz unter der Servergrenze.
- **Profile:** entfallen am 18.12.2026 – das Paar plant alles gemeinsam. Es gibt weder Profilnamen noch eine Profilwahl beim Koppeln; Aufgaben haben keine Zuständigkeit, Zahlungen kein „bezahlt von“. Profil-Datensätze aus Schema 1 werden bei der Migration zur Löschmarke.

### 8.3 Sync-Verfahren (ersetzt die betroffenen Sätze in 3.5)

- **Paar-Code:** Die zwei Prüfzeichen sind die gewichtete Summe der 22 Zeichenwerte modulo 1021 (Gewichte 2^(i+1)), als zwei Base32-Zeichen. Das fängt jede Einzelverwechslung und jeden Nachbartausch. HKDF erhält die 22 normalisierten Zufallszeichen als ASCII. Der QR-Code enthält nur die 24 Zeichen.
- **Umschlag:** 12 Zufallsbytes je Verschlüsselung, auch beim erneuten Senden. Ein unbekanntes Versionsbyte wird wie eine neuere Schema-Version behandelt (anhalten, Marke bleibt, „Update nötig“); nur ein Fehlschlag der Entschlüsselung unter bekannter Version gilt als unbrauchbare Zeile.
- **Antworten des Servers:** `GET` liefert `{changes, seq, more, head, now}` – `seq` ist die Marke der letzten gelieferten Zeile (oder `since`), `more` ist auch nach einem Schnitt nach Bytes wahr, `head` die höchste Marke des Raums, `now` die Serverzeit. `POST` antwortet **je Datensatz**: `stored` (mit Marke), `stale` (mit Marke und Zeitstempel der gespeicherten Zeile) oder `rejected` (Grund `future` oder `too_large`); ein Fehlerstatus für die ganze Anfrage gibt es nur bei unlesbarem Body, fremder Herkunft oder Mengenbegrenzung.
- **Grenzen:** Datensatz höchstens 16 KiB (Base64-Zeichen), höchstens 100 Datensätze und 256 KiB je POST, Seiten höchstens 200 Zeilen und 256 KiB. Mengenbegrenzung je Raum: 60 POST und 120 GET je 60 s, Antwort 429 mit `Retry-After`, die das Gerät einhält, ohne die Wartezeit zu verlängern. Keine Raum-Obergrenze. Die erlaubte Herkunft wird in Kleinbuchstaben verglichen.
- **Regeln des Geräts beim Empfang** (im Speicher, eine Transaktion zusammen mit der Marke): lokal fehlend oder älter → übernehmen, ein wartender lokaler Stand hat verloren; gleich alt → übernehmen, außer der lokale Stand wartet auf den Versand, dann wird er auf empfangenen Zeitstempel + 1 gestempelt; lokal neuer → behalten und, falls er nicht wartet, erneut einreihen.
- **Regeln des Geräts nach dem Senden:** `stored` → aus der Warteschlange (wenn seither unverändert). `stale` mit Marke höchstens gleich der eigenen Marke (die gespeicherte Fassung ist schon verarbeitet, die eigene Änderung ist später) → auf gespeicherten Zeitstempel + 1 stempeln und erneut senden. `stale` mit höherer Marke → aus der Warteschlange; der folgende Abruf bringt die Gewinnerfassung. `rejected: future` → auf Serverzeit stempeln, erneut senden und „Uhrzeit prüfen“ anzeigen. `rejected: too_large` → Eintrag bleibt stehen, sichtbarer Fehlerzustand.
- **Marke:** nur aus GET-Antworten, zusammen mit der Seite gespeichert. Ist `head` kleiner als die eigene Marke, beginnt das Gerät bei 0 und reiht alles ein. Die Tabelle wird nie geleert; geschieht es doch, koppeln beide Geräte mit neuem Code.
- **Schema-Sperre:** Enthält eine Seite einen Datensatz mit neuerer Schema-Version, wird von dieser Seite nichts übernommen, die Marke bleibt stehen, und der Abgleich ruht vollständig (auch das Senden), bis die App aktualisiert ist.
- **Ein Durchgang zur Zeit.** Entschlüsselt wird vor der Transaktion.
- **Auslöser zusätzlich:** App-Start, und beim Verlassen der App (`visibilitychange` → verborgen) ein sofortiger Sendeversuch mit `keepalive`, wenn der Body höchstens 60 KiB hat; sein Fehlschlag verlängert die Wartezeit nicht.
- **Koppeln und Umzug:** Erzeugen eines Codes legt, falls es fehlt, das Einzelstück Hochzeitsdatum an (ohne Datum, Zeitstempel 1 – so entsteht der Raum auch bei leerem Bestand, und jede echte Eingabe gewinnt) und sendet sofort; der QR-Code erscheint erst nach dem ersten erfolgreichen Senden. Beitreten und Umzug reihen den gesamten Bestand ein und setzen die Marke auf 0. Beim Umzug in einen neuen Raum schreibt das Gerät in den alten Raum einen verschlüsselten Umzugs-Vermerk; ein Gerät, das ihn empfängt, hält an und zeigt „Das andere Gerät ist umgezogen – neuen Code scannen“. „Kopplung lösen“ entfernt Code, Schlüssel und Marke; die Daten bleiben. Was mit einem bekannt gewordenen Code vor dem Umzug abgerufen wurde, bleibt lesbar.
- **Sicherung einspielen (E15 präzisiert):** Die Datei enthält alle Datensätze samt Löschmarken, Schema-Version und Datum – nie Meta-Werte, Code oder Schlüssel. Auf einem **nicht gekoppelten** Gerät behalten die Datensätze ihre Zeitstempel (identischer Stand einschließlich `updatedAt`); nach späterem Koppeln gewinnt je Datensatz weiter die letzte echte Änderung. Auf einem **gekoppelten** Gerät wird nach einer Rückfrage, die die Wirkung auf das zweite Gerät nennt, alles neu gestempelt. Lokal Zusätzliches erhält die Löschmarke, ausgenommen die Einstellungen (Hochzeitsdatum, Kurs). Nach einer Neuinstallation gilt: koppeln, nicht einspielen.
- **Koppeln mit vorhandenen Daten (E16 präzisiert):** Je Datensatz gewinnt die letzte echte Änderung; Vorlagen-Einträge verlieren gegen jede Änderung. Ausnahmen gibt es nur, solange zwei fremde Bestände zusammengeführt werden, also vom Beitreten bis zur letzten Seite des ersten vollständigen Abrufs: Die Hochzeitsdaten werden feldweise zusammengeführt (der ältere Stand füllt die Lücken des jüngeren, der Budgetrahmen kommt aus dem Raum); bei Posten des Budget-Starts verliert jede Löschmarke gegen den bestehenden Posten, und ein bloß ausprobierter eigener weicht dem aus dem Raum, auch wenn dieser erst später kommt (Zeitstempel 1). Folgt ein Gerät nur dem Umzug des anderen oder kehrt es in denselben Raum zurück, gilt überall die letzte Änderung.
- **Bedrohungsmodell (ersetzt den Satz in 3.5):** Vertraulichkeit der Inhalte ist gedeckt. Sichtbar bleiben dem Server Größe, Änderungszeitpunkt, Zahl der Zeilen und Netzadressen. Nicht gedeckt sind Verfügbarkeit, das Zurückhalten von Zeilen und das Ausliefern eines alten Stands an ein neu gekoppeltes Gerät. Der Code liegt im Klartext auf dem Gerät (zum erneuten Anzeigen); wer das entsperrte Gerät hat, hat ohnehin die Daten. Der Abgleich ist keine Sicherung: Löschungen und Überschreibungen wandern in Sekunden auf beide Geräte, D1 hält je Datensatz eine Fassung – die JSON-Sicherung bleibt der Weg zurück, das Datum der letzten Sicherung bleibt sichtbar.
- **Missbrauch (V10 präzisiert):** Jemand Fremdes kann die Tageskontingente verbrauchen (verzögert den Abgleich) oder den Speicher dauerhaft füllen, bis fremde Räume gelöscht sind; das geschieht dann in einer Entwicklersitzung mit dem Cloudflare-Werkzeug.

### 8.4 iOS und Oberfläche

- **Ein rotes Band für alles:** Hinter Uhr und Dynamic Island liegt auf jedem Bildschirm, Sheet, Installationsbildschirm und beim ersten Bild das tiefrote Band; die Grundfarbe hinter der App ist dasselbe Rot. Rückfallreihenfolge für E11, falls die Geräteprüfung scheitert: (A) `black-translucent` wie gebaut, (B) Statusleiste `black` (schwarze Leiste, Inhalt darunter), (C) `default`.
- **Datumsfelder** zeigen das Datum in der Sprache der App; das native Feld liegt unsichtbar darüber und öffnet die Auswahl. Optionale Daten haben einen eigenen Knopf zum Leeren.
- **Betragsfelder** zeigen unter der Eingabe, wie sie gelesen wurde („= 1.234,50 €“), weil der Trennzeichen-Knopf der iOS-Tastatur der Region des Geräts folgt.
- **Formulare:** Aktionen in der Kopfzeile des Sheets, der Formularbereich ist der einzige Scrollbereich; `enterkeyhint` gesetzt; im Schnellformular für Gäste speichert die Eingabetaste und setzt den Fokus zurück auf den Namen.
- **Teilen:** Wo `canShare({files})` wahr ist, wird nie automatisch heruntergeladen. Abbruch des Teilen-Menüs ist kein Fehler. Ist die Nutzergeste abgelaufen, erscheint „Jetzt teilen“ mit der schon erzeugten Datei. Bei anderen Fehlern erscheint eine Meldung mit dem Knopf „Herunterladen“. Der automatische Download läuft nur, wo Teilen mit Dateien fehlt.
- **Externe Adressen** (Telefon, E-Mail, Zalo, Karte) sind schlichte Links mit `target="_blank"`.
- **Startfehler:** Wirft die App beim Start, zeigt `index.html` einen festen Rückfall-Bildschirm mit „Neu laden“ und „Nach Updates suchen“ in beiden Sprachen, damit eine Korrektur ohne Löschen des Icons ankommt.
- **Kopplung:** Der Bildschirm sagt, dass der QR-Code mit der App des zweiten Geräts gescannt wird, nicht mit der Kamera-App. Das Code-Feld hat Autokorrektur und Rechtschreibprüfung abgeschaltet.
- **Suche** vergleicht ohne Groß/Klein und ohne Tonzeichen. Texte werden beim Speichern normalisiert, nie während des Tippens.
- **Eingefroren ab der ersten Installation** (Liste in CLAUDE.md): Basispfad, Manifest `id`/`scope`/`start_url`, Datenbankname, Statusleisten-Angabe, Viewport-Angabe, Format der verschlüsselten Datensätze, Ableitung aus dem Code. Ein Test vergleicht diese Werte mit festen Erwartungen.

### 8.5 Tests und Workflow

- Jeder neue Bildschirm und jedes Sheet erhält beim Bau die gemeinsame Prüfung `expectScreenOk` (Überdeckung durch Dynamic Island und Home-Indikator, rotes Band, Tap-Ziele, abgeschnittener Text, Schriftgröße der Eingaben) in beiden Sprachen, dazu das Querformat; die Liste der Bildschirme in `e2e/screens.spec.ts` ist zugleich die Liste für Phase 6.
- Playwright läuft mit gesperrtem Service Worker, weil WebKit sonst Netz-Attrappen nicht mehr greifen lässt; nur die Update-Specs erlauben ihn. Die Update-Specs nutzen zwei vorab gebaute Stände unter `e2e/.builds/`, nicht `dist/`.
- Zeitmessungen (300 Gäste, Ziehen) tragen die Marke `@perf` und laufen nicht im Lauf, der die Auslieferung freigibt; dort prüft ein fester Ersatz (300 Gäste erscheinen, letzte Zeile erreichbar). Die Messwerte stehen in PROGRESS.md und tests.json. Die Menge wird auch im Tischplan geprüft (300 Gäste, 30 Tische).
- „Kein Klartext auf dem Server“ wird an den entschlüsselbaren Bytes geprüft (Base64 dekodiert), mit Gegenprobe: ein unverschlüsselter Umschlag lässt den Test scheitern.
- Die Sync-Engine wird mit zufälligen Abläufen geprüft, die Uhrenfehler und -korrekturen in beide Richtungen, drei Geräte, Abbrüche zwischen Senden und Holen und Seitenwechsel enthalten; dazu ein Lauf gegen den echten Worker mit 500 Datensätzen je Seite.
- Ein Test prüft, dass jede Datei aus `dist/` außer Startbildern, `sw.js` und Manifest genau einmal im Precache steht, und dass der Build keine der ausgeblendeten jsPDF-Abhängigkeiten enthält.
- Texte in TypeScript-Modulen (CSV-Köpfe, PDF-Überschriften, Dateinamen) fallen ebenfalls unter den Test „kein Klartext“.
- Workflow: Reihenfolge Prüfen → Bauen → (ab Phase 3) D1-Migrationen → Worker → Pages. Der Worker-Teil ist Pflicht, sobald die Repository-Variable für die Sync-Adresse gesetzt ist; ohne sie blendet der Build die Kopplung aus. Runner `ubuntu-24.04`.
- `scripts/check-tests-json.mjs` prüft P- und Q-Kennungen und lehnt Einträge ohne Check ab.
- Migration: je veröffentlichter Schema-Version eine Fixture mit einem Datensatz jedes Typs; ein Test hebt jede ältere Fixture auf den aktuellen Stand.

### 8.6 Wartet auf den Auftraggeber

| Nr. | Was | Wo | Wofür |
|---|---|---|---|
| 1 | Push auf `main` freigeben; danach Standard-Branch auf `main` stellen – **erledigt am 17.12.2026** | github.com → Repo → Settings → General → Default branch | Neue Sitzungen und der Deploy brauchen `main` |
| 2 | Pages einschalten – **erledigt am 17.12.2026, erster Deploy am selben Tag** | Settings → Pages → Source „GitHub Actions“ | Auslieferung |
| 3 | Icon- und Startbild-Vorschau freigeben – **entschieden am 17.12.2026: zwei verschränkte Herzen statt Doppelglück** | Datei im Repo, wird gezeigt | Das Icon steht ab der Installation fest |
| 4 | iPhone-Modelle, iOS-Versionen, Anzeigezoom nennen | Antwort im Gespräch | Startbild-Klassen, Gerätelisten |
| 5 | Installieren und Geräteliste Phase 2 | Live-Adresse in Safari | Statusleiste, Höhe, Start im Flugmodus, Update-Hinweis |
| 6 | Cloudflare – **erledigt am 21.12.2026**: Konto, API-Token (Vorlage „Edit Cloudflare Workers“ plus D1-Schreibrecht, ohne Ablauf), Secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, Variable `SYNC_URL` | dash.cloudflare.com und GitHub → Settings → Secrets and variables → Actions | Sync-Server |
| 7 | Geräteliste Phase 3 (Koppeln per QR, Einfügen, Abgleich, Neuinstallation eines Geräts) | beide iPhones | Kopplung |
| 8 | Vorlage gegenlesen (Liste in PROGRESS.md), vietnamesische Texte gegenlesen | Datei bzw. App | Inhalte |
| 9 | Nutzungsbedingungen von open.er-api.com lesen | Browser | Zweite Kursquelle mit Quellenhinweis |
| 10 | Gerätelisten Phase 4 und 5 (CSV in Excel, Ziehen, PDF teilen) | iPhone, Excel | Abnahme |
| 11 | Definition of Done bestätigen | Antwort im Gespräch | Abschluss |
| 12 | Optional: Cloud-Umgebung „double-joy“ mit Setup-Skript bestätigen (Teilschritt 1.13) | Bestätigungskarte in der Sitzung | Folgesitzungen starten mit WebKit, ohne es je Sitzung einzurichten |
| 13 | Budget-Stand (Rest, Balken, Anteil) behalten oder entfernen – **entschieden am 17.12.2026: behalten** | Antwort im Gespräch | Er stand als Idee außerhalb des Umfangs und kam über die Blindvergleiche hinein (Änderungslog 17.12.) |

### 8.7 Bewusst zurückgestellt

- Eine Diagnose-Seite für Gerätewerte (Befund zur Geräteprüfung der Tastatur vor Phase 4): nicht gebaut; die Tastatur wird mit dem ersten echten Formular geprüft.
- Zweite Playwright-Breite (375 px) für Überlaufprüfungen: erst, wenn die Gerätemodelle bekannt sind.
- Auffüllen der Chiffrate auf feste Längen: nicht gebaut; das Bedrohungsmodell nennt die sichtbare Größe.
- Web Lock gegen zwei Fenster auf derselben Datenbank: nicht gebaut; ein Durchgang zur Zeit je Fenster genügt für die installierte App.
- Erinnerung an eine alte Sicherung: nur das Datum wird gezeigt.

---

## Phase 0 – Detailplanung

- **Ziel:** Dieser Plan, vom Auftraggeber freigegeben.
- **Modell (Effort):** Opus 5.5 (extra) laut Prompt; die Sitzung lief tatsächlich auf Fable 5.2.
- **Abhängigkeiten:** keine.

**Teilschritte**

- [x] **0.1 Erfassen** – Prompt, leeres Repo, Umgebung, aktuelle Doku. Check: Ergebnisse in Abschnitt 2 und 4.
- [x] **0.2 Machbarkeit** – acht Proben unter `spikes/` plus Gegenprüfung in WebKit. Check: Abschnitt 4; `spikes/` gelöscht.
- [x] **0.3 Abwägen und Klären** – drei Entscheidungsrunden (17 Entscheidungen); der Auftraggeber hat für alle die Empfehlung übernommen. Check: kein Eintrag „Vorschlag“ mehr im Register.
- [x] **0.4 Festhalten** – PLAN.md vollständig; Gegenprüfung durch vier unabhängige Prüfer mit je einem Gegenprüfer, Korrekturen in Abschnitt 8. Check: jede Phase hat Teilschritte mit Check; bestätigte Mängel eingearbeitet oder in Abschnitt 8 mit Begründung zurückgestellt.
- [x] **0.5 Freigabe** – durch die Anweisung „arbeite durch“ ersetzt (siehe Status und Änderungslog); Commit „Phase 0: Detailplan“ auf dem Sitzungs-Branch. Push auf `main` und Standard-Branch `main` seit 17.12.2026.

**Akzeptanzkriterien**

- P0-A1: Jede Phase hat Teilschritte mit Check.
- P0-A2: Keine offene Frage.
- P0-A3: Freigabe des Auftraggebers.

---

## Phase 1 – Fundament

- **Ziel:** Leere App mit fünf Tabs, die Daten speichern und migrieren kann; alle Grundlagen, auf denen die folgenden Phasen aufsetzen.
- **Modell (Effort):** Opus 5.5 (hoch).
- **Abhängigkeiten:** freigegebene PLAN.md auf `main`.

**Plan-Check vor Beginn**

- Installieren die Versionen aus 3.2 noch ohne Konflikt (`npm install`), und startet WebKit (`scripts/check-webkit.mjs`)?
- Stimmen die Feldnamen für Subagenten noch mit der aktuellen Claude-Code-Doku überein?
- Hat sich an den Rahmenbedingungen aus Abschnitt 2 etwas geändert (Netzfreigabe, Branch-Vorgabe)?

**Teilschritte**

- [x] **1.1 Umgebung** – WebKit samt Systembibliotheken für Playwright 1.63.0 bereitstellen; Prüfskript, das laut scheitert, wenn WebKit fehlt. Dateien: `scripts/check-webkit.mjs`. Check: Skript meldet die WebKit-Version.
- [x] **1.2 Projektgerüst** – Svelte 5 + Vite + TypeScript mit `base: '/double-joy/'`, vite-plugin-pwa (`injectManifest`), minimaler Service Worker (nur Precache), `define` für Version, Build-Zeit, Commit. Dateien: `package.json`, Lockfile, `vite.config.ts`, `svelte.config.js`, `index.html`, `src/main.ts`, `src/App.svelte`, `src/sw.ts`, `.gitignore`. Check: `npm run build` erzeugt `dist/` mit `sw.js` und Manifest; `npm run dev` startet.
- [x] **1.3 Typecheck** – vier TypeScript-Projekte (App, Service Worker mit WebWorker-Bibliothek, Konfiguration, E2E). Dateien: `tsconfig*.json`, Skript `check`. Check: `npm run check` grün; ein absichtlich eingebauter DOM-Zugriff in `sw.ts` wird gemeldet (danach entfernt).
- [x] **1.4 Datenmodell** – Typen aller Datensätze aus 3.3, Kennungen (zufällig und abgeleitet), Geld (kleinste Einheit, Eingabe lesen, Umrechnung, Rundung), Kalendertage und Fristen, Schema-Version und Migrationsregister. Dateien: `src/lib/model/*`. Check: Vitest – Umrechnung und Rundung mit festen Kursen, abgeleitete Kennungen stabil, Fristberechnung mit und ohne Hochzeitsdatum, Migration eines Datensatzes über zwei Versionen.
- [x] **1.5 Speicherschicht** – Öffnen und Aufrüsten der Datenbank, robuster Wrapper, reaktiver Speicher mit `put`/`patch`/`remove` (Löschmarke), Stempelregel, Warteschlange in derselben Transaktion, `applyRemote` ohne Warteschlange, Meta-Zugriff, Start-Migration. Dateien: `src/lib/db/idb.ts`, `src/lib/db/store.svelte.ts`. Check: Vitest mit fake-indexeddb – Anlegen, Ändern, Löschen, Warteschlange (ein Eintrag je Datensatz), Migration von Schema 1 auf 2 mit vorhandenen Daten, Wiederöffnen nach geschlossener Verbindung; Playwright (WebKit) – Daten überstehen ein Neuladen.
- [x] **1.6 Sprachgerüst** – typisierte Sprachdateien DE/VI je Namensraum, `t()`, Sprachwahl in `meta`, `<html lang>`, Formatierer für Zahl, EUR, VND, Datum, relative Fristen. Dateien: `src/lib/i18n/*`. Check: Vitest – Schlüsselgleichheit DE/VI, Formate beider Sprachen (geschützte Leerzeichen normalisiert); Komponententest – Umschalten ändert sichtbaren Text ohne Neuladen; Test, der Klartext in `.svelte`-Dateien außerhalb der Sprachdateien findet.
- [x] **1.7 Gestaltung** – Tokens (Farben, Abstände, Radien, Schriftgrößen, `--safe-*`), Schriften mit Lizenztext, App-Hülle nach 3.7, Grundkomponenten: Tab-Leiste, Kopfband, Liste, Zeile, Sheet, Felder (Text, Betrag mit Währung, Datum, Auswahl, Segment, Schalter, mehrzeilig), Knopf, Leerzustand. Dateien: `src/app.css`, `src/assets/fonts/*`, `src/lib/ui/*`. Check: Vitest – WCAG-Kontrast aller Text/Grund-Paare der Tokens ≥ 4,5 (große Schrift ≥ 3); Komponententests für Sheet und Felder; Playwright – Tap-Ziele ≥ 44 px, kein `env(safe-area-` außerhalb der einen Stelle.
- [x] **1.8 App-Gerüst** – fünf Tabs nach E7 mit Leerzuständen, Einstellungen mit Sprachumschaltung. Dateien: `src/screens/*`, `src/App.svelte`. Check: Playwright (WebKit) – Tabs wechseln, Sprache wechselt ohne Neuladen und bleibt nach Neuladen; Screenshots der fünf Tabs in beiden Sprachen mit Safe-Area-Überlagerung ohne Überdeckung, zusätzlich Querformat.
- [x] **1.9 Test-Setup** – Vitest-Projekte, Playwright-Projekte nach 3.8, Hilfen (Safe-Area-Überlagerung, Daten vorab in IndexedDB legen, feste Uhr), npm-Skripte `test`, `e2e`, `check`. Dateien: `vitest.config.ts`, `playwright.config.ts`, `e2e/helpers/*`. Check: `npm test` und `npm run e2e` grün.
- [x] **1.10 CLAUDE.md** – unter 200 Zeilen: Benennung, Ordnerstruktur, Designentscheidungen, verbotene Ansätze (u. a. localStorage, `position: fixed` für die Tab-Leiste, `setPointerCapture`, WOFF2 im PDF, `updateViaCache: 'all'`, Klartext in Komponenten), WebKit-Testrezept, Regel zu personenbezogenen Daten. Check: Abgleich gegen Abschnitt 3 und 5.
- [x] **1.11 Subagenten** – fünf Definitionen mit `name`, `description`, `tools` (ohne `Agent`), `model`, `effort` und eigenen Regeln laut Prompt. Dateien: `.claude/agents/{explorer,fliessband,zusammenfasser,pruefer,builder}.md`. Check: Skript prüft Kopfdaten gegen die erlaubten Werte der aktuellen Doku.
- [x] **1.12 tests.json und PROGRESS.md** – alle Akzeptanzkriterien aller Phasen mit Kennung, Text, Check, Status, Beleg. Dateien: `tests.json`, `PROGRESS.md`, `scripts/check-tests-json.mjs`. Check: Skript bestätigt, dass jede Kennung `P*-A*` aus PLAN.md in tests.json steht.
- [ ] **1.13 Umgebung für Folgesitzungen** – eigene Cloud-Umgebung „double-joy“ mit Setup-Skript (Systembibliotheken, WebKit zur festgelegten Playwright-Version, `npm ci`) und den nötigen Hosts vorschlagen; der Auftraggeber bestätigt die Karte und wählt die Umgebung für neue Sitzungen. Check: Die Befehle des Skripts liefen in dieser Sitzung erfolgreich. *Offen: braucht die Bestätigung des Auftraggebers (PLAN 8.6); bis dahin stellt `scripts/setup-webkit.sh` WebKit je Sitzung bereit.*
- [x] **1.14 Abschluss** – Checks aller Teilschritte, Commit „Phase 1: Fundament“, PROGRESS.md, tests.json, Push nach Freigabe.

**Akzeptanzkriterien**

- P1-A1: `npm run check` (svelte-check und alle TypeScript-Projekte) ohne Fehler.
- P1-A2: Vitest grün, darunter Anlegen, Ändern, Löschen und Migration in der Speicherschicht.
- P1-A3: Ein Playwright-Lauf in WebKit grün (Tabs, Persistenz nach Neuladen).
- P1-A4: Sprachumschaltung wirkt ohne Neuladen (Komponenten- und Playwright-Test).
- P1-A5: tests.json enthält die Akzeptanzkriterien aller Phasen (Prüfskript grün).
- P1-A6: Fünf Subagenten-Definitionen mit geprüften Feldnamen liegen vor.
- P1-A7: Screenshots der fünf Tabs in beiden Sprachen und im Querformat ohne verdeckte Inhalte.

---

## Phase 2 – Update, Deploy, iOS-Hülle

- **Ziel:** Die App wird automatisch ausgeliefert, lässt sich installieren, aktualisiert sich kontrolliert und sichert ihren Stand als Datei.
- **Modell (Effort):** Opus 5.5 (hoch).
- **Subagenten:** explorer, zusammenfasser, fliessband (Geräteliste, Startbild- und Icon-Prüfungen).
- **Abhängigkeiten:** Phase 1; Pages-Einstellung durch den Auftraggeber; Freigabe der Icon-Vorschau.

**Plan-Check vor Beginn**

- Sind alle fünf Subagenten registriert?
- Aktuelle Hauptversionen der Actions (`checkout`, `setup-node`, `configure-pages`, `upload-pages-artifact`, `deploy-pages`) nachschlagen.
- Ist Pages auf „GitHub Actions“ gestellt? Ist `<github-user>.github.io` für die Sitzung freigegeben (sonst Live-Prüfungen beim Auftraggeber)?
- Welche iPhone-Modelle und iOS-Versionen nutzt das Paar (bestimmt die Geräteliste)?

**Teilschritte**

- [x] **2.1 Service Worker** – Precache-Regeln (`js`, `css`, `html`, `ttf`, Icons; `splash/**` ausgenommen), Navigations-Rückfall, `SKIP_WAITING`-Nachricht, `clients.claim()`. Dateien: `src/sw.ts`, `vite.config.ts`. Check: Build-Ausgabe listet Schriften und Icons genau einmal und keine Startbilder.
- [x] **2.2 Update-Logik** – Registrierung, gedrosselte Suche bei Rückkehr, Erkennen des wartenden Workers, Übernahme auf Tippen, ein Neuladen, Ergebnis der manuellen Suche (aktuell / neue Version / Prüfung nicht möglich). Dateien: `src/lib/pwa/update.svelte.ts`. Check: Vitest mit nachgebildeter Registrierung (Drosselung, Zustände); Playwright in WebKit und Chromium gegen den Pages-ähnlichen Server mit zwei Builds: Hinweis erscheint, Tippen lädt genau einmal neu, Versionszeile zeigt den neuen Stand, zwei offene Fenster.
- [x] **2.3 Einstellungen** – Sprache, Versionszeile „Version · Build-Zeit · Commit“, Knopf „Nach Updates suchen“, Hinweisleiste „Neue Version – Aktualisieren“, Speicherstatus (`persist`). Dateien: `src/screens/settings/*`, Sprachdateien. Check: Playwright – Knopf meldet „aktuell“ ohne neuen Build und „nicht möglich“ bei abgeschaltetem Server.
- [x] **2.4 Motiv** – Icon und Startbild als SVG (zwei verschränkte Herzen, groß und klein, als Flechtwerk), Vorschau an den Auftraggeber **vor** dem ersten Deploy. Dateien: `assets-src/*`. Check: Vorschau-PNG gesichtet; Freigabe des Auftraggebers. *Freigegeben am 17.12.2026 (8.6 Nr. 3): Das zuerst gebaute Doppelglück-Zeichen lehnte der Auftraggeber ab; aus drei neuen Entwürfen (Eheringe, Herzen gleich groß, Herzen groß und klein) wählte er die Herzen groß und klein.*
- [x] **2.5 Icons und Startbilder** – Geräteliste (11 Klassen), Erzeugung von apple-touch-icon 180, 192, 512, maskierbar 512 und 22 Startbildern, Link-Tags aus derselben Liste in `index.html`. Dateien: `scripts/devices.mjs`, `scripts/gen-assets.mjs`, `public/icons/*`, `public/splash/*`, Vite-Plugin in `vite.config.ts`. Check: Vitest – jede Klasse und Ausrichtung trifft genau ein Link, jedes PNG hat exakt Breite × Faktor mal Höhe × Faktor; maskierbares Icon hält die Sicherheitszone ein (Sichtprüfung).
- [x] **2.6 iOS-Hülle** – Meta-Angaben nach E11 (`viewport-fit=cover`, Statusleiste, `apple-mobile-web-app-capable`, `mobile-web-app-capable`, `theme-color`), Manifest (Name, `id`, `scope`, `start_url`, `display`, Hochformat, Farben, Icons), Kopfband, Querformat, Installationsanleitung im Safari-Tab (V19). Dateien: `index.html`, `vite.config.ts`, `src/lib/ui/AppShell.svelte`, `src/screens/install/*`. Check: Vitest – Manifest-Felder; Playwright – Screenshots Hoch- und Querformat mit Überlagerung ohne Überdeckung, Anleitung erscheint bei nachgestelltem `navigator.standalone === false`.
- [x] **2.7 JSON-Sicherung** – Export des gesamten Stands mit Schema-Version, Import mit Prüfung der Datei und Migration älterer Sicherungen nach E15, Teilen-zuerst nach V20, Datum der letzten Sicherung. Dateien: `src/lib/export/json.ts`, `src/lib/export/share.ts`, Einstellungen. Check: Vitest – Export → leeren → Import ergibt identischen Stand (alle Felder außer `updatedAt`), fehlerhafte Datei wird abgelehnt, ältere Schema-Version wird migriert; Playwright (WebKit) – derselbe Ablauf über die Oberfläche mit ersetztem `navigator.share` und über den Download-Rückfall.
- [x] **2.8 Workflow** – `deploy.yml`: bei Push auf `main` Typecheck → Vitest → Build (Commit aus `GITHUB_SHA`) → Playwright (Browser mit `--with-deps` installiert) → Pages-Deploy; Rechte, Nebenläufigkeit, Abbruch bei Fehler. Dateien: `.github/workflows/deploy.yml`. Check: Lauf nach dem Push grün; ein absichtlich roter Test auf einem Probe-Commit verhindert den Deploy (danach zurückgenommen).
- [x] **2.9 Live-Prüfung** – Live-Adresse lädt; zweiter Deploy löst im offen gehaltenen Fenster den Hinweis aus, Tippen aktualisiert; Server-Kopfzeilen und Verzögerung des CDN für `sw.js` messen. Check: Playwright gegen die Live-Adresse (wenn der Host freigegeben ist), sonst Auftraggeber. *Live-Prüfung am 17.12.2026 in WebKit (iPhone 440×956) mit offenem Fenster auf `45c3a35`: Der Push von `669f025` auf `main` lieferte automatisch aus (Lauf 50174600758: Prüfen grün, Ausliefern grün); „Nach Updates suchen“ fand die neue Version 3 s nach dem Deploy-Job, der Hinweis „Aktualisieren“ erschien, ohne Tippen lief der alte Stand weiter, Tippen lud genau einmal neu, die Versionszeile zeigt `669f025`, keine Fehler. `sw.js`: `Cache-Control: max-age=600`, die neue Datei stand sofort nach dem Deploy-Job am CDN (neues ETag beim ersten Abruf, Cache-Treffer). Mit dem dritten Deploy (`373717b`, Lauf 50176102248) brachte die Rückkehr in die App (`visibilitychange`, ohne Knopf) den Hinweis nach 1 s; Tippen lud genau einmal neu.*
- [x] **2.10 Geräteliste Phase 2** für den Auftraggeber, mit Entscheidungsregel: Stimmen Statusleiste, Kopfband oder Höhe nicht, wird das **vor** der Eingabe echter Daten korrigiert. Datei: `GERAETELISTE.md`.
- [x] **2.11 Abschluss** – Review der Checks, temporäre Dateien entfernen, Commit „Phase 2: Update, Deploy, iOS-Hülle“, PROGRESS.md, tests.json.

**Akzeptanzkriterien**

- P2-A1: Push auf `main` deployt automatisch; die Live-Adresse lädt.
- P2-A2: Schlägt Typecheck, Test oder Build fehl, wird nicht deployt.
- P2-A3: Ein zweiter Deploy löst nach Rückkehr in die App den Hinweis aus; Tippen aktualisiert; die Versionszeile zeigt den neuen Stand (Playwright lokal mit zwei Builds; live nach 2.9).
- P2-A4: „Nach Updates suchen“ meldet aktuell, neue Version oder Prüfung nicht möglich.
- P2-A5: Netz aus und neu laden: Die App läuft samt Schriften (Playwright mit abgeschaltetem Server).
- P2-A6: Export → Daten leeren → Import ergibt identischen Stand.
- P2-A7: Screenshots in Hoch- und Querformat ohne verdeckte Inhalte.
- P2-A8: Für jede iPhone-Klasse und Ausrichtung trifft genau ein Startbild-Link, die Bildmaße stimmen.
- P2-A9 (vom Auftraggeber zu prüfen): Installation auf dem iPhone, Startbild, Statusleiste und Sicherheitsabstände, Start im Flugmodus, Update-Hinweis auf dem Gerät, Teilen und Wiedereinlesen der Sicherung, Tastatur mit Tab-Leiste.

---

## Phase 3 – Sync

- **Ziel:** Zwei gekoppelte Geräte zeigen denselben Stand; der Server sieht nur Chiffrat.
- **Modell (Effort):** Opus 5.5 (hoch).
- **Subagenten:** explorer, zusammenfasser.
- **Abhängigkeiten:** Phase 2; Cloudflare-Konto, Token und Repo-Secrets durch den Auftraggeber (für den Deploy, nicht für die lokalen Tests).

**Plan-Check vor Beginn**

- Wrangler, Vitest-Plugin und D1-Grenzen gegen die aktuelle Doku prüfen; funktioniert `wrangler dev` weiter ohne Anmeldung?
- Ergebnis der Geräteliste Phase 2 (insbesondere Speicherstatus und Teilen).
- Cloudflare: Konto vorhanden, Subdomain ohne Namen, Token-Rechte, Secrets gesetzt?

**Teilschritte**

- [x] **3.1 Worker** – zwei Endpunkte, Herkunftsprüfung und CORS, Grenzen, Schreib- und Leseanweisungen nach 3.5, Mengenbegrenzung (V9), Fehlerantworten mit CORS-Kopfzeilen. Dateien: `worker/src/index.ts`, `worker/migrations/0001_init.sql`, `worker/wrangler.jsonc`, `worker/tsconfig.json`. Check: Vitest in workerd – Marke steigt je Raum, älter und gleich alt = „stale“, Seitenabruf mit `more`, unbekannter Raum liefert leere Liste, fremde oder fehlende Herkunft 403, Vorabanfrage, 413/429/400, Zeilenzählung je Vorgang.
- [x] **3.2 Code und Krypto** – Code erzeugen, normalisieren, Prüfzeichen; Ableitung; Umschlag ver- und entschlüsseln; blinde Kennung. Dateien: `src/lib/sync/code.ts`, `src/lib/sync/crypto.ts`. Check: Vitest – HKDF gegen RFC-5869-Testvektor, Hin- und Rückweg mit vietnamesischem Text, veränderte Zusatzdaten oder Chiffrat werden abgelehnt, falscher Code ergibt anderen Raum und entschlüsselt nicht, Prüfzeichen fangen Einzelfehler und Dreher; Playwright (WebKit) – Schlüssel überstehen Neuladen in IndexedDB.
- [x] **3.3 Sync-Engine** – Ablauf, Auslöser, Wartezeiten, Status, Schema-Sperre nach 3.5. Dateien: `src/lib/sync/client.ts`, `src/lib/sync/engine.svelte.ts`. Check: Vitest mit Schein-Server und zwei Clients – Abgleich in beide Richtungen, Offline-Phase mit Nachholen, gleichzeitige Änderung desselben Datensatzes endet auf beiden gleich, falsch gehende Uhr, Antwort „stale“, eigenes Echo, Seiten, Abbruch mitten im Durchgang, neuere Schema-Version hält an; dazu zufällige Abfolgen mit festem Startwert, die immer zusammenlaufen müssen.
- [x] **3.4 Kopplung** – Einstellungen: Code erzeugen und als QR, Text und über Teilen anzeigen; beitreten per Scanner (Kamera, nachgeladen), Einfügen oder Tippen; Prüfung „Raum existiert“; vorhandene Daten nach E16; Code erneut anzeigen; neuen Code erzeugen (Umzug); Kopplung lösen. Dateien: `src/screens/settings/pairing/*`, `src/lib/sync/qr.ts`, Sprachdateien. Check: Vitest – QR erzeugen und wieder lesen; Playwright mit zwei Browser-Kontexten gegen `wrangler dev` – Koppeln per getipptem Code, falscher Code liefert nichts, Tippfehler wird lokal gemeldet.
- [x] **3.5 Sync-Status** – Anzeige in Übersicht und Einstellungen. Check: Playwright – Status wechselt über aktuell → ausstehend → offline → aktuell.
- [x] **3.6 Zwei-Geräte-Abläufe** – Playwright mit zwei Kontexten: Änderung A → B und B → A, Offline-Phase eines Geräts mit Nachholen, gleichzeitige Änderung desselben Datensatzes. Dateien: `e2e/sync.spec.ts`. Check: grün in WebKit.
- [x] **3.7 Kein Klartext** – Test schreibt Datensätze mit markanten Texten über den echten Client in die lokale D1 und durchsucht alle Spalten nach diesen Texten, nach Typnamen und nach festen Kennungen. Check: Vitest/Worker-Test grün.
- [x] **3.8 Deploy** – D1 anlegen (mit Zustimmung über das Cloudflare-Werkzeug der Sitzung oder im Dashboard), Kennung in `wrangler.jsonc`; Workflow-Teil: Migrationen anwenden, Worker ausliefern, übersprungen ohne Secrets; Sync-Adresse als Build-Variable; Konfiguration nach V27. Dateien: `.github/workflows/deploy.yml`, `worker/wrangler.jsonc`. Check: Lauf grün; Live-App koppelt in zwei Browser-Kontexten; Zeilenzählung einmal protokolliert; Bindung für Mengenbegrenzung akzeptiert oder Ausweichlösung aktiv. *Erledigt am 21.12.2026: D1 `double-joy-sync` (Westeuropa, am 18.12. über das Cloudflare-Werkzeug angelegt), Lauf 50889678339 grün. Live-App in zwei WebKit-Kontexten: Koppeln, Abgleich in beide Richtungen, von selbst nach Rückkehr in die App (3,6 s), offline erfasst und nachgeholt; 5 Datensätze in der D1, kein Klartext, Code in keiner Anfrage. Zeilenzählung in der Produktions-D1: 2 geschriebene Zeilen je neuem Datensatz, wie im Test. Bindung für die Mengenbegrenzung aktiv (`post_rate` bleibt leer). Testraum danach gelöscht.*
- [x] **3.9 Secret-Prüfung** – Suche nach Token-Mustern im Arbeitsstand und in der Historie. Check: Skript ohne Fund.
- [x] **3.10 Geräteliste Phase 3** und Abschluss – Commit „Phase 3: Sync“, PROGRESS.md, tests.json.

**Akzeptanzkriterien**

- P3-A1: Worker-Tests gegen die lokale D1 grün.
- P3-A2: Zwei Browser-Kontexte gleichen in beide Richtungen ab.
- P3-A3: Abgleich holt nach einer Offline-Phase nach.
- P3-A4: Gleichzeitige Änderung desselben Datensatzes endet auf beiden Geräten im selben Stand (letzte Änderung gewinnt).
- P3-A5: Die D1 enthält keinen Klartext (Inhalte, Typnamen, feste Kennungen).
- P3-A6: Ein falscher Code liefert nichts; ein Tippfehler wird lokal erkannt.
- P3-A7: Kein Secret im Repo.
- (entfallen am 18.12.2026: P3-A8 „Profile mit Anzeigenamen werden beim Koppeln gesetzt und abgeglichen“ – es gibt keine Profile mehr, Änderungslog)
- P3-A9: Sync-Status zeigt aktuell, ausstehend, offline.
- P3-A10: Worker und Migrationen werden über den Workflow ausgeliefert.
- P3-A11 (vom Auftraggeber zu prüfen): Kopplung beider iPhones per QR-Code, Einfügen als Rückfall, Abgleich in beide Richtungen.

---

## Phase 4 – Listenmodule

- **Ziel:** Aufgaben, Budget, Dienstleister, Gäste, Geschenke, Übersicht, Vorlage und CSV-Export.
- **Modell (Effort):** Sonnet 5.5 (hoch).
- **Subagenten:** builder (Module parallel), fliessband (Tests je Modul, Sprachschlüssel), explorer, zusammenfasser, pruefer.
- **Abhängigkeiten:** Phase 3; Vorlage vom Auftraggeber gegengelesen (vor 4.9).

**Plan-Check vor Beginn**

- Alle fünf Subagenten registriert?
- Antworten beide Kursquellen noch im erwarteten Format?
- Ergebnis der Geräteliste Phase 3.

**Teilschritte**

- [ ] **4.1 Vorlage als Liste** – rund 30 Aufgaben mit Abstand zum Hochzeitsdatum und die Kategorien, Deutsch und Vietnamesisch, dem Auftraggeber zum Gegenlesen vorgelegt. Check: Rückmeldung eingearbeitet. *Als Entwurf eingebaut; das Gegenlesen durch den Auftraggeber steht aus (P4-A9).*
- [x] **4.2 Gemeinsame Grundlage** (Hauptsitzung, vor den Buildern) – Auswertungen (`selectors.ts`: Summen, Zähler, Sortierungen), Kursmodul mit zwei Quellen, Prüfung, Cache und Modus, Kategorienverwaltung, Anzeige von Vorlagen-Texten, Listen-, Filter- und Suchmuster, Einstellungen für Hochzeitsdatum und Kurs. Dateien: `src/lib/model/selectors.ts`, `src/lib/rates/*`, `src/lib/ui/*`, Einstellungen. Check: Vitest – Soll und Ist je Kategorie und gesamt in beiden Währungen mit festen Kursen, fixierter Kurs je Zahlung, Kursprüfung (Bereich, Datum, Sprung), offline bleibt der letzte Kurs mit Datum.
- [x] **4.3 Aufgaben** (builder) – Liste nach Frist mit überfälligen oben, Formular, erledigt, Kategorie, Notiz. Dateien: `src/screens/tasks/*`, `i18n/*/tasks.ts`.
- [x] **4.4 Budget** (builder) – Posten, Zahlungen mit Art und fixiertem Kurs, Summen je Kategorie und gesamt in EUR und VND, Kursanzeige mit Quelle und Datum. Dateien: `src/screens/budget/*`, `i18n/*/budget.ts`.
- [x] **4.5 Dienstleister** (builder) – Eintrag mit Kontakt (Telefon, Zalo, E-Mail, Adresse mit Kartenlink), Status, Bewertung, Angebote mit Vergleichswerten, Vergleichsansicht je Kategorie in beiden Währungen, Budgetposten aus gebuchtem Dienstleister, dessen Zahlungen beim Dienstleister. Dateien: `src/screens/vendors/*`, `i18n/*/vendors.ts`.
- [x] **4.6 Gäste und Geschenke** (builder) – Liste mit Suche und Filtern (Seite, Status, Anreise), Zähler der Zusagen samt Begleitung, schnelles Formular (nach dem Speichern der nächste Gast), Anreisefelder, Geschenke je Gast mit Summen je Währung und Seite; Umschalter Liste · Tischplan (Platzhalter bis Phase 5) · Geschenke. Dateien: `src/screens/guests/*`, `i18n/*/guests.ts`.
- [x] **4.7 Tests je Modul** (fliessband, Stichproben durch die Hauptsitzung) – Vitest für die Logik und ein Playwright-Ablauf je Modul; fehlende Sprachschlüssel. Check: alle grün; Stichprobe je Modul gelesen und ausgeführt.
- [x] **4.8 Übersicht** – Countdown (nur mit Datum), Budget Soll/Ist, Zusagen, nächste fällige Aufgaben, Sync-Status. Dateien: `src/screens/overview/*`. Check: Playwright – Zahlen stimmen mit den Modulen überein (gleiche Auswertungen, geprüft an einem festen Datenbestand).
- [x] **4.9 Vorlage einbauen** – Auswahl beim ersten Start und nach V23, feste Kennungen, alles änderbar und löschbar. Dateien: `src/lib/template/*`, Sprachdateien. Check: Vitest – zweimaliges Anwenden erzeugt keine Doppelten, relative Fristen folgen dem Datum; Playwright – Vorlage laden, Eintrag ändern, löschen.
- [x] **4.10 CSV** – Budget, Gäste, Dienstleister nach V22, Teilen-zuerst. Dateien: `src/lib/export/csv.ts`. Check: Vitest – erste drei Bytes `EF BB BF`, Semikolon, Anführungszeichen, Formelschutz, vietnamesische Zeichen unverändert.
- [x] **4.11 Menge** – 300 Gäste: Aufbauzeit und Bildabstände beim Scrollen gemessen. Check: Playwright-Messung unter festgelegter Schwelle (Aufbau < 300 ms, 95 % der Bilder < 34 ms bei vierfach gedrosselter CPU in Chromium); zusätzlich Geräteprüfung.
- [x] **4.12 Review** – pruefer gegen Akzeptanzkriterien und CLAUDE.md; Mängel beheben. Check: Bericht ohne offene Mängel.
- [x] **4.13 Abschluss** – Commit „Phase 4: Listenmodule“, PROGRESS.md, tests.json.

**Akzeptanzkriterien**

- P4-A1: Je Modul (Aufgaben, Budget, Dienstleister, Gäste, Geschenke, Übersicht, Vorlage) Vitest und ein Playwright-Ablauf grün.
- P4-A2: Summen und Umrechnungen mit festen Kursen rechnerisch geprüft, einschließlich fixierter Kurse.
- P4-A3: Offline wird der letzte Kurs mit Datum genutzt; ohne jeden Kurs erscheinen Summen je Währung.
- P4-A4: Die Buchung eines Dienstleisters erzeugt genau einen verknüpften Budgetposten, auch bei zweimaligem Tippen und von zwei Geräten; dessen Zahlungen erscheinen beim Dienstleister.
- P4-A5: Die Zahlen der Übersicht stimmen mit den Modulen überein.
- P4-A6: 300 Gäste: Messwerte unter der Schwelle.
- P4-A7: Aufgaben sortieren nach Frist, überfällige oben.
- P4-A8: Gästesuche, Filter und Zähler der Zusagen samt Begleitung stimmen.
- P4-A9: Vorlage vom Auftraggeber gegengelesen und eingebaut; doppeltes Anwenden erzeugt keine Doppelten.
- P4-A10: CSV entspricht V22 auf Byte-Ebene.
- P4-A11: Review durch pruefer ohne offene Mängel.
- P4-A12 (vom Auftraggeber zu prüfen): CSV öffnet in Excel mit korrekten Zeichen; flüssiges Scrollen am Gerät.

---

## Phase 5 – Tischplan und PDF

- **Ziel:** Gäste per Ziehen und per Tippen an Tische setzen; PDF-Übersicht teilen.
- **Modell (Effort):** Opus 5.5 (hoch).
- **Subagenten:** explorer, zusammenfasser, fliessband (Tests).
- **Abhängigkeiten:** Phase 4.

**Plan-Check vor Beginn**

- Alle fünf Subagenten registriert?
- jsPDF und autoTable in den festgelegten Versionen noch unauffällig (Sicherheitsmeldungen)?
- Ergebnis der Geräteliste Phase 4.

**Teilschritte**

- [x] **5.1 Auswertungen** – Belegung je Tisch (Gast + Begleitung), nicht Zugeordnete, Überbelegung, Zuordnungen zu gelöschten Tischen gelten als nicht zugeordnet. Dateien: `src/lib/model/selectors.ts`. Check: Vitest.
- [x] **5.2 Tische** – anlegen, ändern, löschen; Kreise im festen Raster mit Belegung „8/10“; Farben nach Seite mit zweitem Merkmal (Form); Tippen auf einen Tisch zeigt die Namen; Überbelegung hervorgehoben; Liste der nicht Zugeordneten. Dateien: `src/screens/guests/seating/*`, Sprachdateien. Check: Playwright – 30 Tische bei 440×956 bedienbar (Tap-Ziele, kein Überlappen), Namen im Sheet.
- [x] **5.3 Zuweisen per Tippen** – Gast wählen, Tisch tippen; im Tisch-Sheet umsetzen und entfernen; vollständig beschriftet. Check: Playwright (WebKit, echte Tipp-Eingabe).
- [x] **5.4 Ziehen** – `drag.ts` nach E13: Zustände ruhend → gezogen, Griff mit festem `touch-action: none`, kein `setPointerCapture`, Treffer über `elementFromPoint`, Namens-Chip über dem Finger, Abbruch bei `pointercancel` und Verlassen der App, kein Tippen nach dem Ziehen, Randscrollen; Liste → Tisch, Tisch → Tisch, Tisch → nicht zugeordnet; Zurückstellen eingehender Änderungen (V24). Dateien: `src/lib/seating/drag.ts`, Tischplan-Komponenten. Check: Playwright – WebKit mit nachgebildeten Touch-Ereignissen (Zuweisen, Umsetzen, Abbruch); Chromium mit echter Touch-Eingabe über CDP (Ziehen weist zu, Wischen scrollt weiter, Ziehen scrollt nicht).
- [x] **5.5 Zwei Geräte** – gleichzeitiges Umsetzen desselben Gasts auf zwei Kontexten endet auf beiden gleich; Überbelegung durch gleichzeitiges Setzen wird angezeigt. Check: Playwright gegen `wrangler dev`.
- [x] **5.6 PDF** – nachgeladener Block mit jsPDF + autoTable, Schrift aus den TTF-Dateien, Textaufbereitung (NFC, Ersatz fehlender Zeichen), Inhalt: Budget (Summen und Posten), Gästeliste, Tischplan als Liste je Tisch; optionale jsPDF-Abhängigkeiten im Build ausgeblendet; Teilen-zuerst mit Rückfall. Dateien: `src/lib/pdf/pdf.ts`, `vite.config.ts`, Einstellungen/Export. Check: Vitest – erzeugtes PDF, Text mit `pdfjs-dist` ausgelesen, vietnamesische Testtexte vollständig; Playwright – PDF im Browser gerendert, Textbereich nicht leer (Pixelanteil), Sichtprüfung eines Screenshots; Teilen erhält eine Datei `.pdf` mit Kopf `%PDF`; Offline-Erzeugung nach Precache.
- [x] **5.7 Tests ergänzen** (fliessband, Stichproben) und **Geräteliste Phase 5**.
- [x] **5.8 Abschluss** – Commit „Phase 5: Tischplan und PDF“, PROGRESS.md, tests.json.

**Akzeptanzkriterien**

- P5-A1: Zuweisen per Tippen in Playwright (WebKit, echte Touch-Eingabe) grün.
- P5-A2: Zuweisen per Ziehen grün: WebKit mit nachgebildeten Touch-Ereignissen, Chromium mit echter Touch-Eingabe.
- P5-A3: Überbelegung und nicht Zugeordnete sind sichtbar.
- P5-A4: Gleichzeitiges Umsetzen auf zwei Geräten endet in einem widerspruchsfreien Stand.
- P5-A5: 30 Tische bleiben bedienbar.
- P5-A6: Das PDF enthält Budget, Gästeliste und Tischplan; vietnamesische Zeichen sind auslesbar und sichtbar.
- P5-A7: PDF-Erzeugung funktioniert offline; Teilen mit Download als Rückfall.
- P5-A8 (vom Auftraggeber zu prüfen): Ziehen auf dem iPhone, PDF teilen und in der Vorschau ansehen.

---

## Phase 6 – Abnahme

- **Ziel:** Nachweis, dass alles erfüllt ist, und Übergabe.
- **Modell (Effort):** Sonnet 5.5 (hoch).
- **Subagenten:** fliessband (Sprachschlüssel, Tap-Ziele, Kontrast je Bildschirm), explorer, zusammenfasser, pruefer.
- **Abhängigkeiten:** Phase 5; Rückmeldungen aller Gerätelisten.

**Plan-Check vor Beginn**

- Alle fünf Subagenten registriert?
- Offene Punkte „vom Auftraggeber zu prüfen“ aus Phase 2 bis 5 gesammelt?
- Korrekturen der vietnamesischen Texte eingegangen?

**Teilschritte**

- [x] **6.1 Sprache** – Test „kein Klartext außerhalb der Sprachdateien“ und Schlüsselgleichheit grün; eingegangene Korrekturen eingearbeitet. Check: `npm test`.
- [x] **6.2 Bedienbarkeit** – je Bildschirm: Tap-Ziele ≥ 44 px, Kontrast AA (Token-Test und axe-Prüfung der gerenderten Bildschirme), reduzierte Bewegung (Übergänge abgeschaltet). Dateien: `e2e/a11y.spec.ts`. Check: Playwright grün.
- [x] **6.3 Screenshots** – alle Bildschirme und Sheets in beiden Sprachen mit festem, erfundenem Datenbestand, fester Uhr und Safe-Area-Überlagerung; Sichtprüfung auf Abschneiden und Überdeckung. Dateien: `e2e/screens.spec.ts`. Check: Liste der Bildschirme vollständig abgehakt.
- [x] **6.4 Gesamtlauf** – Typecheck, Vitest, Playwright lokal und im Workflow grün. Check: Ausgaben und Workflow-Lauf.
- [x] **6.5 Abschlussbericht** – jeder Punkt der Akzeptanzkriterien aller Phasen und der Qualitätskriterien einzeln: erfüllt, offen oder vom Auftraggeber zu prüfen; alle Teilschritte erledigt oder im Änderungslog begründet. Dateien: `PROGRESS.md`, `tests.json`. Check: `scripts/check-tests-json.mjs`.
- [x] **6.6 Installationsanleitung** – für beide, Deutsch und Vietnamesisch: Safari öffnen → Teilen → „Zum Home-Bildschirm“ → Koppeln; Hinweise zu „Als Web-App öffnen“, Icon nicht löschen, Sicherung. Check: gegen die tatsächlichen Bildschirme gelesen.
- [x] **6.7 Review** – pruefer; Mängel beheben. Check: Bericht ohne offene Mängel. *Drittes Review (17.12.): Die Korrekturen des zweiten sind bestätigt; 5 neue Mängel behoben und in drei Nachprüfungen bestätigt (PROGRESS.md, „Reviews und Fehlersuche“).*
- [ ] **6.8 Abschluss** – Commit „Phase 6: Abnahme“; Bestätigung der Definition of Done durch den Auftraggeber. *Der Commit „Phase 6: Abnahme“ liegt auf dem Sitzungs-Branch; die Bestätigung der Definition of Done durch den Auftraggeber steht aus.*

**Akzeptanzkriterien**

- P6-A1: Kein Text außerhalb der Sprachdateien; DE und VI vollständig.
- P6-A2: Tap-Ziele ≥ 44 px auf allen Bildschirmen.
- P6-A3: Kontrast AA auf allen Bildschirmen.
- P6-A4: Reduzierte Bewegung wird berücksichtigt.
- P6-A5: Screenshots aller Bildschirme in beiden Sprachen ohne Abschneiden und ohne verdeckte Inhalte.
- P6-A6: Alle Tests lokal und im Workflow grün.
- P6-A7: Alle Teilschritte der PLAN.md erledigt oder im Änderungslog begründet.
- P6-A8: Abschlussbericht weist jeden Punkt einzeln aus.
- P6-A9: Installationsanleitung übergeben.
- P6-A10: Review durch pruefer ohne offene Mängel.
- P6-A11: Definition of Done vom Auftraggeber bestätigt.

**Qualitätskriterien des Prompts (gelten durchgehend, Nachweis in Phase 6)**

- Q1: Typecheck, Vitest und Playwright (WebKit) lokal und im Workflow grün.
- Q2: Jeder Bildschirm per Screenshot bei 440×956 geprüft; nichts unter Uhr, Dynamic Island oder Home-Indikator; in beiden Sprachen kein abgeschnittener Text.
- Q3: Der Server enthält zu keinem Zeitpunkt lesbare Nutzdaten.
- Q4: Summen und Umrechnungen durch Tests mit festen Kursen belegt.
- Q5: Was nur am echten iPhone prüfbar ist, ist als „vom Auftraggeber zu prüfen“ ausgewiesen.

---

## Phase 7 – „Sơn mài“: Gestaltung und Funktionsumfang

- **Ziel:** Aus der schlichten Listen-App wird ein Planungsbuch, das man gern öffnet: eigene Gestaltung nach der vietnamesischen Lackmalerei (sơn mài), dazu die Funktionen, die einer deutsch-vietnamesischen Hochzeit fehlen.
- **Anlass:** Auftrag des Auftraggebers vom 21.12.2026 („aktuell wirkt die App sehr simpel … visuelles und funktionales Meisterwerk“, Umfang ausdrücklich erweitert, Auslieferung auf `main` nach grüner Prüfung freigegeben).
- **Arbeitsweise:** Gestaltungssystem, Startseite und Einladungskarten in der Hauptsitzung; Logik als Workflow mit gegnerischer Prüfung; Module parallel über `builder`; danach Kritikerrunden an Bildschirmfotos.

**Gestaltung**

- Lack trägt die Köpfe (`--c-lack`, Gold als Schrift `--c-gilt` nur dort), der Rest bleibt hell und ruhig. Schmuckschrift Viaoda Libre ab 24 px, Lesetext Be Vietnam Pro. Randlose weiße Bahnen statt Kästen.
- Jeder Bildschirm hat genau ein Signaturstück: Startseite ein Lackbild der Bucht (zwei Dschunken kommen sich mit jedem Tag näher, je erledigter Aufgabe schwimmt eine Laterne, der Mond zeigt die echte Phase), Aufgaben eine Lichterkette, Budget ein Lacktablett (mứt-Schale) mit einem Fach je Kategorie, Gäste eine Sitzreihe, Tischplan der Saal, Geschenke rote Umschläge, Kalender das Mondblatt, Festprogramm der Goldfaden.
- Bewegung nur als Antwort: Seitenwechsel als View Transition, Wischen vom linken Rand geht zurück, Sheets gleiten. `prefers-reduced-motion` schaltet alles ab.
- Löschen ohne Rückfrage, dafür mit „Rückgängig“.

**Funktionsumfang (neu)**

- **Mondkalender** (Verfahren von Hồ Ngọc Đức, UTC+7) mit Can Chi, Tagesstern, guten Stunden, Tam nương/Nguyệt kỵ, Tierkreis der Brautleute, Tết und 7. Mondmonat, Kim Lâu der Braut für das Hochzeitsjahr; gute Tage finden; alle Termine als `.ics`.
- **Festprogramm** über mehrere Tage mit Vorlage (Ăn hỏi, Rước dâu, Teezeremonie, Empfang) und Live-Ansicht am Festtag; günstige Stunden am Feld „Beginn“, Anrufen und Karte zum Ort. **Termine** mit Dienstleistern aus Kalender und Dienstleister-Seite.
- **Listen** (Koffer, Brautgaben, Notfallset …) mit Vorlagen, **Bräuche** beider Länder und **Sätze** mit Vorlesen.
- **Einladungskarten** als Bild, zweisprachig, je Gast mit Namen, über das Teilen-Blatt.
- **Anreise und Essen:** Festwoche, Unterkünfte, Ernährung für den Caterer.
- **Sitzvorschlag**, **Mehrere Gäste einfügen**, **Suche** über alles, **Budget je Person/je Tisch** und Fälligkeiten. Von jeder Vorlagen-Aufgabe führt ein Weg in den passenden Bereich.
- **Budget-Start**: Ohne Posten fragt das Budget nach der Gesamtsumme und schlägt eine Aufteilung auf die Bereiche vor; ein Tippen legt die Posten an.
- **Anfrage an Dienstleister**: fertige Nachricht auf Vietnamesisch oder Deutsch mit Datum, Mondtag, Ort, Gäste- und Tischzahl und wählbaren Fragen je Bereich; Teilen, Kopieren, Zalo, E-Mail.
- **Leere Bereiche** zeigen ein eigenes Bild und den nächsten Schritt, das Festprogramm eine Vorschau der Vorlage, die Dienstleister die Bereiche mit der jeweils nächsten Aufgabe.

Geänderte Nicht-Ziele (Abschnitt 1): Sammeleingabe von Gästen und Einladungskarten als Bild gehören jetzt dazu. Weiterhin nicht: Rückmeldungen durch Gäste, Zugang für Dritte, Fotos und Dateianhänge, Push.

**Teilschritte**

- [x] **7.1 Gestaltungssystem** – Tokens, Schriften, Grundkomponenten, Navigation mit Übergängen, Toast. Dateien: `src/app.css`, `src/lib/ui/*`. Check: `tests/unit/contrast.test.ts`, Komponententests.
- [x] **7.2 Lackbild und Startseite** – Bildebenen aus `assets-src/*.py`, Countdown in drei Zählweisen, „Als Nächstes“, Stand, Satz des Tages, Zugänge. Check: `tests/component/overview.test.ts`, `e2e/overview.spec.ts`.
- [x] **7.3 Schema 3 und Logik** – neue Typen `event`, `list`, `listItem`, neue Felder; Mondkalender, Programm, Anreise, Suche, Sitzvorschlag, `.ics`. Check: `tests/unit`.
- [x] **7.4 Module** – Aufgaben, Budget, Dienstleister, Gäste, Tischplan, Geschenke, Einstellungen neu. Check: Komponententests, Playwright je Modul.
- [x] **7.5 Neue Bereiche** – Kalender, Festprogramm, Listen, Bräuche und Sätze, Einladungskarten, Anreise, Suche. Check: Komponententests, Playwright je Bereich.
- [x] **7.6 Prüfung** – voller Lauf, Leistung, Barrierefreiheit, Kritikerrunden an Bildschirmfotos in beiden Sprachen. Check: alle Befehle aus CLAUDE.md grün.
- [x] **7.7 Auslieferung** – Doku, Push auf `main`, Live-Prüfung.

**Akzeptanzkriterien**

- P7-A1: Startseite zeigt Countdown, Nächstes und Stand; die Boote stehen je nach Abstand zum Hochzeitstag, jede erledigte Aufgabe trägt eine Laterne bei, der Mond stimmt mit der berechneten Phase überein.
- P7-A2: Mondkalender stimmt mit veröffentlichten Tết-Daten und Schaltmonaten überein; der Kalender zeigt je Tag Monddatum, Einordnung und Einträge.
- P7-A3: Festprogramm: Vorlage laden, ändern, löschen; am Festtag steht, was gerade läuft und was folgt.
- P7-A4: Listen mit Vorlagen, Bräuche und Sätze in beiden Sprachen; Vorlagen kommen beim erneuten Laden nicht doppelt.
- P7-A5: Einladungskarte entsteht auf dem Gerät als Bild, mit Namen des Gasts, in Deutsch, Vietnamesisch oder beiden, und lässt sich teilen.
- P7-A6: Budget rechnet „je Person“ und „je Tisch“ mit der Gästeliste; Startseite, Budget und Kalender nennen dieselben Summen und Reste.
- P7-A7: Sitzvorschlag setzt niemanden um, trennt keinen Haushalt bis 10 Personen und lässt sich vollständig zurücknehmen.
- P7-A8: Anreise zählt je Tag die Anwesenden; Ernährung wird zusammengefasst, verschiedene Angaben bleiben getrennt.
- P7-A9: Suche findet über alle Bereiche ohne Tonzeichen und öffnet den Treffer.
- P7-A10: Gelöschtes lässt sich überall mit „Rückgängig“ zurückholen.
- P7-A11: Ein Stand aus Schema 2 wird ohne Verlust übernommen; ein Gerät mit altem Stand meldet „Update nötig“, statt Daten zu verlieren.
- P7-A12: Alle neuen Bildschirme und Sheets bestehen `expectScreenOk` in beiden Sprachen; reduzierte Bewegung wird geachtet.
- P7-A13: App startet und bedient sich offline vollständig, auch mit Bildern und Schmuckschrift.
- P7-A14: Aus einer Gesamtsumme entsteht ein Budgetplan, dessen Posten genau die Summe ergeben; „Rückgängig“ nimmt ihn zurück.
- P7-A15: Die Anfrage an einen Dienstleister entsteht in der gewählten Sprache ohne Netz, nennt nur bekannte Angaben und ändert den Status erst auf Antippen.

---

## Phase 8 – „Die App führt“: Lagebild, Gästezahl, Saal und Geld

- **Ziel:** Aus dem Planungsbuch wird ein Planer, der führt: Die Startseite sagt, ob das Paar im Plan liegt und was diese Woche dran ist, Aufgaben kennen den Stand der App, und die Geldfragen „Was kostet der Saal wirklich?“, „Was wird wann fällig?“ und „Reicht das Geld?“ haben eine Antwort.
- **Anlass:** Fünf unabhängige Kritiker haben den Nutzen der App bewertet (22.12.2026). Der Auftraggeber hat Paket 1 und 2 des Vorschlags samt Gästeschätzung freigegeben, einschließlich Auslieferung auf `main` nach grüner Prüfung.
- **Nicht in dieser Phase:** Reisen des Paars, mehrere Feiern, Gästerunde, Endspurt (Paket 3 und 4). Papiere für die Trauung und Erinnerungen aufs iPhone waren hier noch Nicht-Ziele (die Papiere sind seit Phase 9 Umfang). Einladungskarten bleiben, wie sie sind.

**Paket 1: Die App führt euch**

- **Gästezahl schätzen** (eigenes Einzelstück `estimate`): eine Frage am Anfang, auf Wunsch getrennt nach Seite der Braut, Seite des Bräutigams und gemeinsamen Freunden. Erwartet werden Zusagen, Offene und die Personen, die zur Schätzung noch in der Liste fehlen; stehen so viele in der Liste wie geschätzt oder gilt die Liste als vollständig, zählt nur sie. Es gibt weiter genau eine Personenzahl (`head()`), nach der Budget, Tische und Anfragen rechnen.
- **Mitwachsender Anteil** (`budgetItem.forGuests`): Beim Budget-Start gelten Essen und Einladungen für die geschätzte Gästezahl und verändern sich mit ihr im gleichen Verhältnis.
- **Lagebild** auf der Startseite: ein Satz, höchstens drei Dinge dieser Woche mit dem Knopf, der sie erledigt, darunter „Klemmt gerade“ und was danach kommt. Reihenfolge: Zahlungen, Termine und selbst gesetzte Fristen, dann die offenen Grundfragen, dann was anderes aufhält (Saal, Gästeliste, Rahmen), dann der Rest. Gerechnet in `focus.ts`.
- **Aufgaben haken sich selbst ab** (`task-standing.ts`): Der Stand wird aus den Daten abgeleitet und nie gespeichert, mit dem Grund in der Zeile. Von Hand öffnen gilt (`task.own`), bis jemand sie wieder abhakt.
- **Fristen passen sich an** (`plan-days.ts`): `wedding.planFrom` merkt sich, seit wann geplant wird (gesetzt mit dem Datum, mit „Vorlage laden“ und mit „Plan auffrischen“). Die Abstände der Vorlage werden auf die Zeit bis zum Fest gestaucht, die Reihenfolge bleibt, die letzten 90 Tage bleiben, wie sie sind (bei weniger als 180 Tagen Vorlauf die zweite Hälfte der Zeit). Gespeichert bleibt der Abstand. Vorschläge der Vorlage heißen „jetzt dran“; „überfällig“ sind nur Zahlungen, Termine und selbst gesetzte Tage.

**Paket 2: Saal und Geld**

- **Endpreis** (`pricing.ts`): Ein Angebot gilt gesamt, je Person oder je Tisch, dazu Mindestzahl, einmaliger Betrag, Service und Steuer in Prozent. Endpreis = (Preis × höhere Zahl aus Gästen und Mindestzahl + einmaliger Betrag) × (1 + Service) × (1 + Steuer). Vergleich und „günstigster“ nehmen den Endpreis. Budgetposten tragen dieselben Angaben; beim Buchen gehen sie über, und der Posten wächst mit der Gästezahl.
- **Raten** (`instalments.ts`): je Posten mehrere, als Betrag oder Prozent, am festen Tag oder mit Abstand zum Hochzeitstag. Die letzte ist immer der ausgerechnete Rest. Zahlungen decken die Raten in ihrer Reihenfolge; „bezahlt“ trägt die Zahlung mit einem Tippen ein. Eine beglichene Rate bleibt beglichen, auch wenn sich Gästezahl, Kurs oder Preis ändern: Den Unterschied trägt die letzte. Jede offene Rate steht einzeln in Budget, Startseite, Kalender und Kalenderdatei.
- **Reicht das Geld?** (`forecast.ts`, eigenes Einzelstück `savings`): Das Paar nennt, was zurückgelegt ist und was jeden Monat dazukommt, ein gemeinsamer Topf. Die App rechnet je Monat, was fällig ist und was übrig bleibt; Beträge ohne Frist zählen zum Monat der Hochzeit und werden genannt. Fehlt Geld, nennt sie Monat, Betrag und die nötige Mehrrate.
- **Was wäre, wenn:** ein Regler für die Gästezahl zeigt Tische, Summe und Abstand zum Rahmen. Gespeichert wird erst mit „Übernehmen“, und zwar als Schätzung.

**Fehler aus der Kritikerrunde**

- PDF aus dem Tischplan ohne Budget · Zahlungen mit künftigem Datum zählen erst ab diesem Tag als bezahlt und stehen bis dahin als geplant da · Essensangaben zählen je Person statt je Familie (`guest.dietCount`) · Beim Einfügen werden Telefonnummern und „+ 2 Kinder“ erkannt.

**Teilschritte**

- [x] **8.1 Modell** – Schema 5, `pricing.ts`, `instalments.ts`, `forecast.ts`, `plan-days.ts`, `task-standing.ts`, `focus.ts`, Schätzung in `headcount.ts`. Check: `tests/unit`.
- [x] **8.2 Startseite und Aufgaben** – Lagebild, abgeleiteter Stand, „Plan auffrischen“. Check: `tests/component/guidance.test.ts`, `tests/component/tasks.test.ts`, `e2e/guidance.spec.ts`, `e2e/overview.spec.ts`.
- [x] **8.3 Budget** – Raten, Monatsblick, Gästeregler, Budget-Start mit Gästezahl. Check: `tests/component/budget*.test.ts`, `e2e/money.spec.ts`, `e2e/budget*.spec.ts`.
- [x] **8.4 Dienstleister** – Preisform im Angebot, Endpreis in Liste, Seite und Vergleich, Buchen. Check: `tests/component/vendors.test.ts`, `e2e/vendors.spec.ts`.
- [x] **8.5 Gäste** – Schätzung, Einfügen, Essen je Person, PDF. Check: `tests/component/guests.test.ts`, `e2e/guests.spec.ts`, `e2e/pdf.spec.ts`.
- [x] **8.6 Prüfung** – voller Lauf, Layout-Prüfung in beiden Sprachen, Kritikerrunde, Review. Check: alle Befehle aus CLAUDE.md grün.
- [x] **8.7 Auslieferung** – Doku, Push auf `main`, Live-Prüfung.

**Akzeptanzkriterien**

- P8-A1: Eine geschätzte Gästezahl wirkt ohne Gästeliste auf Budget, Tischzahl und Anfragen; mit Liste gilt sie nur für die fehlenden Personen und endet mit „Liste vollständig“. Die Gästeseite nennt beide Zahlen („64 von etwa 150 eingetragen“).
- P8-A2: Die Startseite nennt in einem Satz den Stand und höchstens drei Dinge dieser Woche, jedes führt mit einem Tippen dorthin, wo es erledigt wird. Ohne Hochzeitsdatum behauptet sie nie, dass nichts drängt.
- P8-A3: Aufgaben der Vorlage sind erledigt, sobald die Daten es zeigen, mit sichtbarem Grund; fällt der Grund weg, sind sie wieder offen; von Hand Geöffnetes bleibt offen.
- P8-A4: Für jedes künftige Hochzeitsdatum liegt beim Laden der Vorlage keine Aufgabe in der Vergangenheit, und ihre Reihenfolge bleibt; „überfällig“ heißen nur Zahlungen, Termine und selbst gesetzte Tage; „Plan auffrischen“ verteilt Liegengebliebenes neu und lässt sich zurücknehmen.
- P8-A5: Ein Angebot mit Tischpreis, Service und Steuer zeigt den Endpreis für die eigene Gästezahl; Vergleich und „günstigster“ richten sich danach.
- P8-A6: Beim Buchen entsteht ein Budgetposten mit derselben Preisform; ändert sich die Gästezahl, ändert sich sein Betrag.
- P8-A7: Raten ergeben zusammen immer den Planbetrag, wandern mit dem Hochzeitsdatum, erscheinen einzeln in Budget, Startseite, Kalender und Kalenderdatei und lassen sich mit einem Tippen als bezahlt eintragen und zurücknehmen.
- P8-A8: Aus Rücklage und Monatsbetrag sagt die App, ob das Geld reicht, in welchem Monat es knapp wird und wie viel im Monat fehlt; Beträge ohne Frist sind darin enthalten und genannt.
- P8-A9: Der Gästeregler zeigt Kosten und Tische für jede Gästezahl, ohne etwas zu speichern; „Übernehmen“ ändert nur die Schätzung.
- P8-A10: PDF aus dem Tischplan ohne Budget; künftige Zahlungen zählen nicht als bezahlt; Essensangaben zählen je Person; Telefonnummern und Kinder werden beim Einfügen erkannt.
- P8-A11: Ein Stand aus Schema 4 wird ohne Verlust übernommen; ein Gerät mit altem Stand meldet „Update nötig“.
- P8-A12: Alle neuen und geänderten Bildschirme und Sheets bestehen `expectScreenOk` in beiden Sprachen.

---

## Phase 9 – Papierkram fürs Standesamt

- **Ziel:** Ein eigener Block führt das Paar durch die Eheschließung in Deutschland (eine Person mit deutschem, eine mit vietnamesischem Pass): welche Unterlage, in welcher Form, was als Nächstes, was danach beim Standesamt geschieht und bis wann geheiratet werden muss.
- **Anlass:** Wunsch des Auftraggebers mit dem Merkblatt eines Standesamts (22.12.2026). Die Liste folgt diesem Merkblatt. Namen, Ort und Behörde stehen nicht im Repo; das Paar trägt sein Standesamt selbst ein.
- **Nicht in dieser Phase:** Erinnerungen aufs iPhone (Entscheidung des Auftraggebers), Fotos oder Scans der Urkunden, Eheschließung in Vietnam, Vordrucke der Ämter.

**Umfang**

- **Seite „Papierkram“** (`src/screens/papers/`): neun Unterlagen in drei Gruppen (Vordrucke, deutscher Pass, vietnamesischer Pass), eigene weitere Unterlagen, danach fünf Schritte beim Standesamt (abgeben, anmelden, Befreiung, Mitteilung, Trauung). Der Kopf sagt in einem Satz, wo das Paar steht und was kommt.
- **Schritte je Unterlage** (`template/papers.ts`): Urkunden aus Vietnam brauchen Original, Vorbeglaubigung, Legalisation und Übersetzung; ein Tipp hakt den nächsten Schritt ab, „Rückgängig“ nimmt ihn zurück. Das Formular erklärt, wer die Unterlage ausstellt, in welcher Form und woran es oft hängt.
- **Datensatz `paper`:** einer je Unterlage mit fester Kennung; er entsteht mit der ersten Änderung. Bis dahin gilt „nichts erledigt“, eine Vorlage muss niemand laden. „Brauchen wir nicht“ nimmt eine Unterlage aus der Zählung.
- **Frist** (`model/papers.ts`): Befreiung (§ 1309 BGB) und Mitteilung des Standesamts (§ 13 PStG) gelten je sechs Monate. Aus ihren Daten rechnet die App den letzten Tag für die Trauung; liegt der Trautermin danach oder fehlt er kurz vor Ablauf, steht das auch auf der Startseite unter „Klemmt gerade“.
- **Termine** beim Standesamt und die Trauung sind gewöhnliche Termine mit fester Kennung: Sie stehen im Kalender, auf der Startseite und in der Kalenderdatei.
- **Wege dorthin:** Karte auf „Aufgaben“, Zugang auf der Übersicht, Suche; die Vorlagen-Aufgaben zu Unterlagen und Eheschließung führen dorthin und kennen ihren Stand.
- **Für die Familie in Vietnam:** Was vor Ort zu besorgen ist, lässt sich auf Vietnamesisch teilen.

**Teilschritte**

- [x] **9.1 Modell** – Schema 6 mit Typ `paper`, `template/papers.ts`, `model/papers.ts`, Stand der Aufgaben, Startseite, Suche. Check: `tests/unit`.
- [x] **9.2 Oberfläche** – Seite, Formular je Unterlage, Karte, Texte in beiden Sprachen. Check: `tests/component/papers.test.ts`, `e2e/papers.spec.ts`.
- [x] **9.3 Prüfung** – voller Lauf, Layout-Prüfung in beiden Sprachen, unabhängige Prüfung von Verhalten und Texten. Check: alle Befehle aus CLAUDE.md grün.
- [x] **9.4 Auslieferung** – Doku, nach Freigabe Push auf `main`, Live-Prüfung.

**Akzeptanzkriterien**

- P9-A1: Die Seite nennt alle Unterlagen und Schritte des Merkblatts mit Form (Original oder Kopie), Aussteller und nächstem Schritt, in beiden Sprachen und ohne dass vorher etwas angelegt wird.
- P9-A2: Ein Tipp hakt den nächsten Schritt ab, „Rückgängig“ und erneutes Tippen nehmen ihn zurück; nicht benötigte Unterlagen zählen nicht mit und lassen sich zurückholen; eigene Unterlagen lassen sich ergänzen, ändern und löschen.
- P9-A3: Der Satz im Kopf folgt dem Stand vom ersten Tag bis nach der Trauung, auch wenn Schritte in anderer Reihenfolge abgehakt werden.
- P9-A4: Aus Befreiung und Mitteilung entsteht der letzte Tag für die Trauung (die frühere Frist zählt, Monatsenden stimmen); ein Trautermin danach steht auf der Seite und der Startseite als Problem.
- P9-A5: Termine beim Standesamt erscheinen im Kalender und auf der Startseite in der Sprache des jeweiligen Geräts; legen beide iPhones denselben an, gibt es ihn einmal.
- P9-A6: Haken beide iPhones verschiedene Unterlagen ab, stehen nach dem Abgleich beide Haken auf beiden Geräten; ein Stand aus Schema 5 wird ohne Verlust übernommen.
- P9-A7: Die Vorlagen-Aufgaben zu Unterlagen und Eheschließung führen zur Seite und zeigen ihren Stand; die Suche findet jede Unterlage in der Sprache der App.
- P9-A8: Seite, Karte und Formulare bestehen `expectScreenOk` in beiden Sprachen.

---

## Änderungslog

| Datum | Änderung | Anlass |
|---|---|---|
| 2026-12-15 | Entwurf angelegt | Phase 0 |
| 2026-12-15 | Alle 17 Richtungsentscheidungen: Empfehlung übernommen | Antwort des Auftraggebers „deine Empfehlungen für alles“ |
| 2026-12-15 | Abschnitt 8 ergänzt: Korrekturen aus der Gegenprüfung (u. a. getrennte Einzelstücke, Vorlagen-Zeitstempel, Antworten je Datensatz, Regeln bei gleichem Zeitstempel, Sicherung auf gekoppeltem Gerät, rotes Band über Sheets) | Review durch vier Prüfer mit Gegenprüfung |
| 2026-12-15 | Arbeitsweise: alle Phasen in einer Sitzung auf dem Sitzungsmodell (Fable 5.2), kein Halt an Phasengrenzen, Push nur auf den Sitzungs-Branch; Phase 0 lief ebenfalls auf Fable 5.2 statt Opus 5.5 | Anweisung des Auftraggebers „arbeite durch … bis 07:00“ |
| 2026-12-15 | Kursmodus-Schalter (V13) entfällt zugunsten einer festen Regel; Raum-Obergrenze entfällt; „Code über Teilen“ entfällt (QR und Kopieren) | Review: Umfang |
| 2026-12-15 | Datensatz-Grenze des Servers 64 KiB statt 16 KiB (Base64-Zeichen): Mit den Längengrenzen der Eingabefelder kann ein Angebot mit 20 Vergleichswerten in vietnamesischer Schrift bis 38 KiB groß werden | Test „größter Datensatz bleibt unter der Servergrenze“ |
| 2026-12-15 | Auf dem Gerät liegt nur der Code; Raum und Schlüssel werden bei jedem Start daraus abgeleitet (nicht exportierbar, nicht gespeichert) | Einfacher, gleiche Sicherheit: Der Code liegt ohnehin lesbar daneben |
| 2026-12-15 | Playwright baut für die Abläufe einen eigenen Stand mit lokalem Sync-Server (`e2e/.builds/app`); der ausgelieferte Stand `dist/` wird vorher gebaut und geprüft | Die Abläufe brauchen `wrangler dev`, der ausgelieferte Stand die echte Adresse |
| 2026-12-15 | Ein beitretendes Gerät gilt für die Vorlage als entschieden (kein Angebot mehr); in den Einstellungen bleibt „Vorlage laden“ | Review Übersicht: Das Angebot erschien sonst trotz empfangener Daten |
| 2026-12-16 | Die Gerätelisten der Phasen 2 bis 5 stehen gesammelt in `GERAETELISTE.md` (je Phase mit Entscheidungsregel) | Abnahme-Review: Die Listen fehlten als Datei |
| 2026-12-16 | P2-A2 wird über den Aufbau des Workflows geprüft (`tests/unit/workflow.test.ts`) und durch einen roten Lauf auf dem Sitzungs-Branch belegt, nicht durch einen absichtlich roten Probe-Commit auf `main` | Ohne Freigabe für `main` gibt es keinen Deploy, den ein Probe-Commit verhindern könnte |
| 2026-12-16 | Der Workflow läuft auch bei Push auf `claude/**` (nur Prüfen, Bauen, Playwright; ausgeliefert wird ausschließlich von `main`) | So ist „im Workflow grün“ vor der Freigabe von `main` belegbar |
| 2026-12-16 | Barrierefreiheit wird zusätzlich mit axe-core (WCAG 2.1 A/AA) an jeder Station von `expectScreenOk` geprüft; neue Entwicklungs-Abhängigkeit `axe-core` | Gauntlet-Lauf: messbare Latte neben dem Blindvergleich |
| 2026-12-16 | Formulare schreiben nur geänderte Felder (`changedFields`); Hinweisleisten (Update, Speicherfehler) stehen über der Tab-Leiste statt oben; Datums- und Zeitfelder blenden die Tab-Leiste nicht aus | Fehlersuche Runde 1 |
| 2026-12-16 | Ein Kurssprung über 10 % gegenüber dem gemerkten Kurs gilt erst, wenn die zweite Quelle ihn auf 2 % bestätigt | Fehlersuche Runde 1: Eine fehlerhafte Quelle hätte alle Summen verfälscht |
| 2026-12-16 | Die Vorlage umfasst 32 Aufgaben (Plan: „rund 30“) | Zwei Aufgaben nach der Hochzeit (Dank, Anerkennung der Ehe) |
| 2026-12-16 | Umzug auf einen neuen Code: Das Gerät holt erst aus dem alten Raum, schreibt dann einen eigenen Vermerk je Umzug (Kennung mit Kürzel, fester Zeitstempel) und holt noch einmal. Ziehen beide gleichzeitig um, gewinnt der Vermerk mit der kleineren Marke des Servers; das andere Gerät bleibt und verlangt den neuen Code | Fehlersuche Runde 2: Zwei gleichzeitige Umzüge landeten unbemerkt in getrennten Räumen |
| 2026-12-16 | Profile beim Koppeln: Im Raum des anderen Geräts gelten dessen Profile, eigene nur, wo dort keines liegt. Ein Gerät, das schon ein Profil hat, behält es beim Erzeugen eines Codes; vorgeschlagen wird beim Beitreten das Profil ohne Namen, nach einem Umzug des anderen das bisherige | Fehlersuche Runde 2: Zwei Geräte, die beide einen Code erzeugt hatten, überschrieben den Namen des anderen |
| 2026-12-16 | Nach einem gescheiterten Schreiben ruht der Abgleich bis zum Neuladen der App | Fehlersuche Runde 2: Sonst ginge ein Stand hinaus, der nicht gespeichert ist |
| 2026-12-16 | CSV: Telefon und Zalo aus reinen Ziffern erhalten das Textzeichen (Apostroph) der Formel-Abwehr, damit Excel führende Nullen behält; Dateinamen der Exporte folgen der Sprache der App (`exports.files.*`) | Fehlersuche Runde 2 |
| 2026-12-16 | Namen und Titel werden überall in der Sortierfolge der App-Sprache geordnet (bisher teils in der des Geräts); der Tischplan nennt „Personen ohne Tisch“ statt Einträge | Fehlersuche Runde 2 |
| 2026-12-17 | Ein gesehener fremder Umzugs-Vermerk steht im Speicher (`foreignMarker`, im gewöhnlichen Durchgang zugleich `moved`) und wird in derselben Transaktion geschrieben wie die Marke, die über ihn hinausgeht; der Einzug in einen Raum (Kopplung, Marke 0, Warteschlange) ist ein einziger Schreibvorgang | Fehlersuche Runde 3: Nach einem gescheiterten Versuch oder Abbruch blieb der Vermerk des anderen Geräts ungesehen, und beide liefen unbemerkt in getrennten Räumen weiter |
| 2026-12-17 | Profile beim Koppeln (präzisiert): Folgt ein Gerät nur dem Umzug des anderen, gewinnt wie überall die letzte Änderung; die Regel „es gelten die Profile des Raums“ greift nur beim Beitreten in einen fremden Raum. Die Profilwahl erscheint erst nach dem ersten gelungenen Abgleich | Fehlersuche Runde 3 |
| 2026-12-17 | Neuer Status „Angehalten“, solange nach einem gescheiterten Schreiben nicht abgeglichen wird; eine im Formular getippte neue Kategorie entsteht mit Enter, „Hinzufügen“ oder dem Speichern des Formulars – nicht mehr beim bloßen Verlassen des Felds | Fehlersuche Runde 3 |
| 2026-12-17 | Workflow: Die Auslieferung der App achtet einen abgebrochenen Lauf (`!cancelled()` statt `always()`) | Fehlersuche Runde 3 |
| 2026-12-17 | Budget und Übersicht zeigen zum Soll und Ist den Rest (oder „Über dem Soll“) mit einem Balken; die Zeile eines Postens zeigt links das Ist und rechts das Soll – groß in EUR wie die Summen, darunter in VND – mit einem Balken über die Zeilenbreite; die Summen einer Kategorie erscheinen erst ab zwei Posten. Unter dem Balken steht, was er misst („x % des Solls bezahlt“). Geschenke: Strich statt Null in leeren Feldern, hervorgehobene Schlusszeile „Gesamt“, jede Zeile nennt die Seite des Gasts | Blindvergleich Runde 3 bis 5 gegen eine veröffentlichte Ausgaben-App: In Runde 3 unterlagen beide Geld-Bildschirme klar (doppelte Zahlen, keine Antwort auf „liegen wir im Budget?“) |
| 2026-12-17 | Beitreten holt zuerst und sendet dann: Liegt unter dem Code ein verlassener Raum (Umzugs-Vermerk), geht nichts vom eigenen Bestand hinein, und das Formular meldet den veralteten Code. Die Profilwahl erscheint nur nach einem durchgelaufenen Abgleich (nicht bei „Offline“, „Update nötig“ oder „Angehalten“) | Fehlersuche Runde 4 |
| 2026-12-17 | Budget-Stand: Ein Posten in einer einzigen Währung wird in dieser Währung verglichen (ohne Umrechnung); sonst entscheidet die Summe in EUR, und die zweite Währung steht nur dabei, wenn sie dasselbe sagt. Der Anteil zeigt 100 % nur genau am Soll | Fehlersuche Runde 4 und zweites Abnahme-Review: Mit fixierten Kursen stand unter „Über dem Soll“ ein Betrag, der in VND ein Rest war |
| 2026-12-17 | Tischplan: Die Liste nennt ihre Zahl als „Einträge“, die Zusammenfassung zählt Personen | Zweites Abnahme-Review: zwei verschiedene Zahlen mit fast gleicher Beschriftung |
| 2026-12-17 | Der Budget-Stand (Rest, Balken, „x % des Solls bezahlt“ in Budget und Übersicht) bleibt; er gehört damit zum Umfang von Phase 4 | Entscheidung des Auftraggebers (8.6 Nr. 13) |
| 2026-12-17 | Budget-Stand: Die Regel „in der einen Währung“ gilt für einen Posten wie für die Summe des ganzen Budgets. Entscheidet VND, sagen die großen Zahlen in EUR wegen fixierter Kurse aber das Gegenteil, steht das ausdrücklich unter dem Stand („In EUR gerechnet: … über dem Soll“), und die Zeile des Postens nennt neben dem Ist in EUR das Ist in VND, an dem der Balken misst. Der Hinweis erscheint nur, wenn der Unterschied größer ist, als die Rundung erklären kann (je einzeln umgerechneter Zahlung und für das Soll höchstens ein halber Cent) – dann stimmt auch seine Richtung | Drittes Abnahme-Review: Bei einem VND-Posten mit fixiertem Kurs zeigten die großen Zahlen in EUR eine Überschreitung, Balken und Text einen Rest. Nachprüfung: Ohne Grenze erschien der Hinweis schon bei 1 Cent Rundung, auch in falscher Richtung |
| 2026-12-17 | Beitreten: „Erst holen, dann senden“ steht im Speicher (`pullFirst`, im selben Schreibvorgang wie die Kopplung) und gilt bis zum ersten gelungenen Durchgang, auch über einen Neustart. Findet der nachgeholte Abgleich einen Umzugs-Vermerk, geht das Formular zurück zur Code-Eingabe mit der Meldung „Dieser Code gilt nicht mehr …“ | Drittes Abnahme-Review: Nach einem Neustart vor dem ersten gelungenen Abgleich sendete das Gerät zuerst – bei veraltetem Code in den verlassenen Raum; im Wartezustand versprach der Text weiter die Profilwahl |
| 2026-12-17 | Motiv für Icon und Startbild: zwei verschränkte goldene Herzen (groß und klein, Flechtwerk mit Lücken parallel zur oberen Linie) statt des Doppelglück-Zeichens; Farben und Erzeugung (`assets-src/*.svg`, `npm run gen:assets`) bleiben | Entscheidung des Auftraggebers (8.6 Nr. 3): Ein chinesisches Schriftzeichen passt nicht zu einem deutsch-vietnamesischen Paar |
| 2026-12-18 | Installierte App ab iOS 26: Wurzel in voller Bildschirmhöhe (`100vh` nur bei `display-mode: standalone`/`fullscreen`, die App füllt ihre Wurzel), heller Grund unter einem etwaigen Reststreifen; die Kopfbänder sind `position: sticky` mit fester Farbe und eigenem Freiraum hinter der Uhr; neue Layout-Prüfung `expectSolidTopEdge` in `expectScreenOk` | Erste Installation am iPhone: roter Streifen unter der Tab-Leiste in Höhe der oberen Safe Area (`100dvh` zu kurz) und unscharfer Titel (iOS-Kantenunschärfe, die WebKit nur bei einem fixed- oder sticky-Farbgeber an der oberen Kante weglässt). Statusleisten-Stil und Viewport bleiben unverändert (eingefroren) |
| 2026-12-18 | Der Titel unter der Statusleiste bleibt in der installierten App ab iOS 26 leicht weichgezeichnet; das sticky Kopfband bleibt als Farbgeber. Am Gerät bestätigt (iOS 26.2): Der Streifen unter der Tab-Leiste ist weg, der Titel blieb unscharf | Entscheidung des Auftraggebers zwischen „Titel 32 pt tiefer“ (mehr Höhe), „Statusleiste default“ (eingefroren, Neuinstallation beider iPhones, Uhr dunkel) und „so lassen“ |
| 2026-12-18 | Profile entfallen: kein „Zuständig“ (Aufgaben, samt Filter), kein „bezahlt von“ (Zahlungen, samt CSV-Spalte), keine Profilnamen, keine Profilwahl beim Koppeln, kein eigenes Profil je Gerät. `SCHEMA_VERSION` 2 mit Migration (Felder `assignee`/`paidBy` entfernt, Profile → Löschmarke), Fixture Schema 1. Kriterium P3-A8 entfällt, P4-A7 ohne Filter. Das Erzeugen eines Codes legt das Einzelstück Hochzeitsdatum an (Zeitstempel 1), weil bisher das neue Profil den Raum auf dem Server entstehen ließ. Die Seite eines Gasts (Braut, Bräutigam, beide) bleibt | Entscheidung des Auftraggebers: „Wir machen alles zusammen. Keine Trennung.“ Die Seite des Gasts ist keine Aufteilung der Arbeit und bleibt (Rückfrage 18.12.) |
| 2026-12-21 | Die Vorgabe „workers.dev-Subdomain ohne Namen“ (8.6 Nr. 6) entfällt; die vorhandene Subdomain des Kontos bleibt. Die Sync-Adresse steht weiter nur in der Variable `SYNC_URL`, nicht im Repo (V27) | Entscheidung des Auftraggebers; auf die Verschlüsselung und die gespeicherten Daten hat die Adresse keinen Einfluss |
| 2026-12-21 | Phase 7 „Sơn mài“: neue Gestaltung und erweiterter Umfang (Festprogramm, Mondkalender, Listen, Bräuche und Sätze, Einladungskarten, Anreise, Suche, Sitzvorschlag, Budget je Person/je Tisch). `SCHEMA_VERSION` 3: neue Typen `event`, `list`, `listItem`, neue Felder an Hochzeit, Gast und Posten; bis beide iPhones aktualisiert sind, meldet das ältere „Update nötig“ | Auftrag des Auftraggebers; Umfang und Auslieferung freigegeben |
| 2026-12-21 | Gold als Schriftfarbe ist auf Lack erlaubt, als eigenes Token `--c-gilt` (Kontrast über 4,5:1, Test in `tests/unit/contrast.test.ts`); auf hellem Grund bleibt Gold Flächen und Linien vorbehalten | Der Lackkopf trägt die Hauptzahl jedes Bildschirms; helles Gold auf Zinnoberrot ist gut lesbar |
| 2026-12-21 | Löschen fragt nicht mehr nach, sondern bietet sieben Sekunden „Rückgängig“ an; das Zurückholen schreibt einen neuen Zeitstempel | Die Rückfrage unterbrach jede Löschung; ein Vertipper lässt sich jetzt auch danach noch beheben |
| 2026-12-21 | Schmuckschrift Viaoda Libre als WOFF2 nur für die Oberfläche; das PDF nutzt weiter die TTF-Schriften | WOFF2 im PDF ergibt leere Seiten (3.7), auf dem Bildschirm spart es 70 % |
| 2026-12-22 | Neues optionales Feld `appointment` an `event`: Termine mit Dienstleistern (Besichtigung, Anprobe) stehen in Kalender und „Als Nächstes“, aber nicht im Festprogramm; kein Schema-Sprung (Regel für optionale Felder) | Kritikerrunde: Ein Besichtigungstermin erschien sonst als Festtag |
| 2026-12-22 | Die Vorlage umfasst 33 Aufgaben: „Termin für die rechtliche Eheschließung festlegen“ (120 Tage vorher) kommt dazu; die Unterlagen-Liste bekommt zwei Einträge. Schon geladene Vorlagen ändern sich nicht von selbst; „Vorlage laden“ in den Einstellungen ergänzt die Aufgabe | Kritikerrunde: Die Familienzeremonien schließen keine rechtsgültige Ehe, das stand nirgends |
| 2026-12-22 | Die Tage um Tết und der 7. Mondmonat zählen als Vorbehalt; Kim Lâu der Braut steht beim Hochzeitstag und beim Übernehmen eines Datums, ändert die Einordnung des Tages aber nicht (es gilt für das ganze Jahr) | Kritikerrunde: „kein traditioneller Vorbehalt“ war sonst eine falsche Zusage |
| 2026-12-22 | Der Status „Angebot“ ergibt sich aus den vorliegenden Angeboten, gespeichert wird er dafür nicht: „Idee“ und „Angefragt“ zählen als „Angebot“, sobald eines da ist | Kritikerrunde: Kopf, Filter und Liste widersprachen sich. Angriffsrunde: Ein mitgespeicherter Status überschrieb beim Abgleich, was das andere iPhone gerade eingetragen hatte |
| 2026-12-22 | **Koppeln mit vorhandenen Daten (E16, eine Ausnahme):** Beim ersten Abgleich nach dem Beitreten füllen sich die Lücken der jüngeren Hochzeitsdaten aus den älteren; danach gewinnt wieder die letzte Änderung | Angriffsrunde: Wer auf dem zweiten iPhone erst das Datum eintrug und dann koppelte, löschte Namen, Ort und Geburtstage auf beiden Geräten |
| 2026-12-22 | Neues optionales Feld `vendorId` an `event`: Ein Termin, der beim Dienstleister angelegt ist, bleibt dort auch mit anderem Treffpunkt; wird ein Dienstleister umbenannt, ziehen die Orte seiner Termine nach | Angriffsrunde |
| 2026-12-22 | **Offen oder bezahlt entscheidet die Währung des Postens:** Ein Posten in VND gilt als bezahlt, wenn sein Đồng-Betrag gedeckt ist (Zahlungen in EUR zählen mit dem fixierten Kurs), einer in EUR entsprechend in Euro. Nur wo beide Währungen im Plan stehen, zählt weiter der Euro-Wert | Nachprüfung: Nach der bisherigen Euro-Regel konnte ein in Đồng voll bezahlter Posten wegen des Kurses als offen gelten |
| 2026-12-22 | Umfang ergänzt: Budget-Start, Anfrage an Dienstleister, Bilder in leeren Bereichen. Posten ohne Titel tragen den Namen ihrer Kategorie | Auftrag „Feature-Set und Qualität“; am ersten Tag ist die App leer, und genau dann war sie am schwächsten |
| 2026-12-22 | `SCHEMA_VERSION` 4: Ein leerer Titel am Budgetposten hat jetzt eine Bedeutung (er heißt wie seine Kategorie). Keine Umwandlung alter Datensätze, Fixture Schema 3; bis beide iPhones aktualisiert sind, meldet das ältere „Update nötig“ | Regel „geänderte Bedeutung“; eine ältere App zeigte solche Posten ohne Namen |
| 2026-12-22 | Letzte Kritikerrunde: Der Budget-Start legt Anteile je Kategorie an. Jeder eigene oder gebuchte Posten steckt darin, der noch nicht verplante Rest wird immer ausgerechnet und nie gespeichert. Auf den Anteil Gezahltes zieht beim Buchen auf Nachfrage zum Dienstleister um; ist der Rest ganz bezahlt, steht der Anteil mit diesem Betrag fest (neues optionales Feld `settles` an der Zahlung, die ihn abschließt). Ohne eigene Frist gilt für einen Posten die seines Anteils. Der Rahmen bleibt als Zeile im Budget stehen (neues optionales Feld `budget` an `wedding`) | Der Plan wuchs oder schrumpfte sonst mit jedem Posten, und „liegen wir im Budget?“ blieb ohne Antwort. Ein fortgeschriebener Rest lief nach Preisänderungen, neuen Gästen, Umsortieren und beim Koppeln auseinander |
| 2026-12-22 | **Koppeln mit vorhandenen Daten (E16, zweite Ausnahme):** Ein nur ausprobierter Budget-Start (übernommen oder zurückgenommen) verliert beim Beitreten gegen den Plan des anderen iPhones, auch wenn dieser erst später ankommt. Beide Ausnahmen gelten auch, wenn ein iPhone noch mit der vorigen App-Version beigetreten ist | Gegenprüfung: Das „Rückgängig“ des einen löschte sonst den ausgearbeiteten Plan des anderen, und ein nicht aktualisiertes iPhone überschrieb die Hochzeitsdaten |
| 2026-12-22 | Versionsnummer 1.0.0 (bisher 0.1.0) | In den Einstellungen beider iPhones ist so zu sehen, ob die neue Fassung läuft |
| 2026-12-22 | „Nach Updates suchen“ gibt nach zehn Sekunden ohne Antwort des Browsers auf | WebKit beendet `registration.update()` ohne Netz gelegentlich nie |
| 2026-12-22 | Zwischenauslieferung in der Nacht (Stand vor der Kritikerrunde), danach die Endfassung | Freigabe für Phase 7; so liegt auch bei einem Abbruch ein geprüfter Stand bereit |
| 2026-12-22 | „Bewegung reduzieren“ schaltet Animationen ganz ab, statt sie auf 0,001 ms zu kürzen; „Gekoppelt“ erscheint im selben Blatt wie das Warten davor | Der Lauf vor der Auslieferung fand ein Blatt, das unter dem Bildschirm stehen blieb. Nachgestellt: In WebKit kam mit 0,001 ms etwa jedes dritte Blatt verspätet, einzelne nie; ohne Animation keines von 3000 |
| 2026-12-22 | **Phase 8 „Die App führt“:** Gästeschätzung, Lagebild, selbst abhakende Aufgaben, angepasste Fristen, Endpreis, Raten, Monatsblick, Gästeregler, vier Fehler. `SCHEMA_VERSION` 5: Der Preis eines Angebots und eines Postens kann jetzt je Person oder Tisch mit Zuschlägen gelten; bis beide iPhones aktualisiert sind, meldet das ältere „Update nötig“ | Fünf Kritiker zum Nutzen der App; Paket 1 und 2 vom Auftraggeber freigegeben |
| 2026-12-22 | Schätzung und Rücklage sind eigene Einzelstücke (`estimate`, `savings`) statt Felder von `wedding`; Zahlungen merken sich, welche Raten sie tragen und beglichen haben (`payment.parts`), und „Bezahlt“ nutzt eine abgeleitete Kennung | Prüfrunde: Beantworteten beide iPhones gleichzeitig verschiedene Fragen, ging eine Antwort verloren; nach einer neuen Gästezahl war eine bezahlte Rate wieder offen; zweimal „Bezahlt“ auf zwei Geräten zahlte doppelt |
| 2026-12-22 | Bei weniger als 180 Tagen Vorlauf bleibt nicht das letzte Vierteljahr unverändert, sondern die zweite Hälfte der Zeit | Sonst drängten sich bei einem Fest in vier Monaten alle früheren Aufgaben in zwei Wochen |
| 2026-12-22 | „Diese Woche“ nennt Zahlungen immer zuerst, danach Termine und eigene Fristen nach Tag | Prüfrunde: Eine fällige Zahlung fiel sonst hinter drei früheren Aufgaben aus der Liste |
| 2026-12-22 | Beim Koppeln verliert auch bei Rücklage und „Bezahlt“ jede Löschmarke gegen Bestehendes; haben beide gezahlt, gehört die Zahlung zu dem Posten, der gilt; Zahlungen an einem gelöschten Posten leben am anderen nicht auf | Nachprüfung: Eine nur ausprobierte und gelöschte Rücklage löschte die echte auf beiden iPhones |
| 2026-12-22 | Ab dem Festtag drängt nichts mehr, was vor dem Fest zu tun war; eigene Fristen, Zahlungen und der Dank bleiben | Nachprüfung: „Saal besichtigen und buchen“ stand eine Woche nach der Hochzeit unter „Diese Woche“ |
| 2026-12-22 | Versionsnummer 1.1.0 | In den Einstellungen beider iPhones ist so zu sehen, ob Phase 8 läuft |
| 2026-12-22 | Phase 9 „Papierkram fürs Standesamt“: Papiere werden vom Nicht-Ziel zum Umfang; Erinnerungen aufs iPhone bleiben draußen, auch für Zahlungen | Entscheidung des Auftraggebers mit dem Merkblatt eines Standesamts; „keine Erinnerungen für fällige Zahlungen“ |
| 2026-12-22 | Neuer Typ `paper` und Schema 6 statt einer weiteren Vorlage unter „Listen“ | Eine Unterlage hat mehrere Schritte, eine Notiz und ein Datum mit Frist; eine Liste kennt nur einen Haken je Zeile |
| 2026-12-22 | Papierkram folgt über das Merkblatt hinaus auch den Vorgaben der Vertretungen: Übersetzung schon zur Legalisation, keine Apostille, Zweck, sechs Monate und Vollmacht bei der Ledigkeitsbescheinigung | Prüfrunde: Wer nur nach der ersten Fassung ging, hätte Urkunden doppelt besorgen müssen |
| 2026-12-22 | Der Kopf nennt die nächste Unterlage; die Zahl der bereiten Unterlagen steht nur bis zum Abgeben | Prüfrunde: Überschrift und Zahl sagten dasselbe, und nach dem Abgeben widersprach die Zahl der Aufgabe |
| 2026-12-22 | „Fangt mit Vietnam an“ steht nur, solange die vietnamesische Geburtsurkunde gebraucht wird; ohne nötige Unterlage zählt die App nicht „0 von 0“ | Nachprüfung: Der Satz riet zu einer weggelassenen Unterlage |
| 2026-12-22 | „Das Standesamt geht jetzt vor“ ist ein eigener Stand der Startseite; „Klemmt gerade“ steht dann vor der Woche | „Ihr liegt gut im Plan“ stand über einer verpassten Frist |
| 2026-12-22 | „Aufgaben“ ohne Aufgaben zeigt unter dem Bild die Karte zum Papierkram, das Bild füllt nicht mehr die ganze Seite | Nach dem Koppeln fehlte sonst der Zugang |
| 2026-12-22 | Einladungskarte: eine Zeile, damit ein Termin im Standesamt mit seinem Namen darauf steht | Die neuen Termine haben keinen gespeicherten Titel; sonst bleibt die Karte, wie sie ist |
| 2026-12-22 | Versionsnummer 1.2.0 | In den Einstellungen beider iPhones ist so zu sehen, ob Phase 9 läuft |
