# PROGRESS

Stand: 15.12.2026 · Arbeitsweise laut PLAN.md Abschnitt 8.1 (alle Phasen in einer Sitzung, Push nur auf den Sitzungs-Branch).

## Abgeschlossen

- **Phase 0 – Detailplanung:** PLAN.md mit Machbarkeitsproben, 17 Entscheidungen, Gegenprüfung (Abschnitt 8).
- **Phase 1 – Fundament:** Projektgerüst, Datenmodell, Speicherschicht mit Warteschlange und Abgleichsregeln, Sprachgerüst DE/VI, Tokens und Grundkomponenten, fünf Tabs, Tests (Vitest, Playwright WebKit), CLAUDE.md, Subagenten, tests.json.

## Nächste Phase

Phase 2 – Update, Deploy, iOS-Hülle.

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
