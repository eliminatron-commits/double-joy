# PROGRESS

Stand: 15.12.2026 · Arbeitsweise laut PLAN.md Abschnitt 8.1 (alle Phasen in einer Sitzung, Push nur auf den Sitzungs-Branch).

## Abgeschlossen

- **Phase 0 – Detailplanung:** PLAN.md mit Machbarkeitsproben, 17 Entscheidungen, Gegenprüfung (Abschnitt 8).
- **Phase 1 – Fundament:** Projektgerüst, Datenmodell, Speicherschicht mit Warteschlange und Abgleichsregeln, Sprachgerüst DE/VI, Tokens und Grundkomponenten, fünf Tabs, Tests (Vitest, Playwright WebKit), CLAUDE.md, Subagenten, tests.json.

- **Phase 2 – Update, Deploy, iOS-Hülle:** Update-Ablauf von Hand (Suche bei Rückkehr, Hinweis, Übernahme erst auf Tippen), Versionszeile, „Nach Updates suchen“, Icons und 22 Startbilder, Installationshinweis im Safari-Tab, Start-Rückfall, JSON-Sicherung mit Teilen-Menü, Workflow (`.github/workflows/deploy.yml`), Prüfungen für Build und Zugangsdaten. Offen bleibt nur, was den Push auf `main` braucht (P2-A1) oder ein Gerät (P2-A9).

- **Phase 3 – Sync:** Worker mit D1 (zwei Endpunkte, Herkunftsprüfung, Grenzen, Mengenbegrenzung), Paar-Code mit Prüfzeichen, Ableitung und Verschlüsselung auf dem Gerät, Abgleich mit Warteschlange und Regeln „letzte Änderung gewinnt“, Auslöser, Status, Kopplung per QR oder Eingabe mit Profilwahl, Umzug auf neuen Code, Kopplung lösen. Geprüft mit Zufallsabläufen (drei Geräte, Ausfälle, falsche Uhren) und mit zwei Browser-Kontexten gegen den lokalen Server. Offen bleibt die Auslieferung des Workers (P3-A10, braucht das Cloudflare-Konto) und die Geräteprüfung (P3-A11).

- **Phase 4 – Listenmodule:** Aufgaben, Budget mit Zahlungen und Kursregel, Dienstleister mit Angebotsvergleich und verknüpftem Budgetposten, Gäste mit Schnellformular, Suche und Filtern, Geldgeschenke, Übersicht, Vorlage (30 Aufgaben, 10 Kategorien, Entwurf), Einstellungen (Profile, Hochzeitsdatum, Kurs, Kategorien), CSV-Export. Messung 300 Gäste: Aufbau 53–59 ms, Bildabstand p95 16,8 ms bei 4-facher CPU-Drosselung. Offen: Gegenlesen der Vorlage (P4-A9) und die Geräteprüfung (P4-A12).
- **Phase 5 – Tischplan und PDF:** Tische als Kreise mit Belegung, Zuweisen per Tippen und per Ziehen am Griff (eigene Umsetzung, WebKit und echte Touch-Eingabe in Chromium), Überbelegung mit Zeichen und Text, gleichzeitiges Setzen auf zwei Geräten; PDF-Übersicht mit eingebetteter Schrift, offline erzeugbar, Teilen mit Download als Rückfall. Offen: Geräteprüfung (P5-A8).

## Nächste Phase

Phase 6 – Abnahme; danach Gauntlet-Läufe und weitere Fehlersuche.

## Wartet auf den Auftraggeber

Siehe PLAN.md Abschnitt 8.6. Als Erstes: Push auf `main` freigeben und Standard-Branch auf `main` stellen (GitHub hat beim ersten Push den Sitzungs-Branch zum Standard gemacht, weil das Repo leer war).

## Offene Punkte und Abweichungen

- Die Cloud-Umgebung „double-joy“ mit Setup-Skript (Teilschritt 1.13) ist noch nicht angelegt; sie braucht eine Bestätigung des Auftraggebers. Bis dahin stellt `scripts/setup-webkit.sh` WebKit je Sitzung bereit (ca. 35 s).
- Subagenten liefen in Phase 0 als Workflow-Agenten auf dem Sitzungsmodell: acht Recherche-Agenten, ein Gegenprüfer, vier Plan-Prüfer mit vier Gegenprüfern.

## Ideen außerhalb des Umfangs

- Diagnose-Zeile für Gerätewerte (Bildschirmklasse, Safe-Area, Speicherstatus) zur leichteren Geräteprüfung.
- Erinnerung, wenn die letzte Sicherung älter als 30 Tage ist.
- Zweite Playwright-Breite (375 px), sobald die Gerätemodelle bekannt sind.
- Kursmodus „immer manuell“ als Schalter.
