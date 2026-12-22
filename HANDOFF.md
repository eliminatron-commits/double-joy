# Handoff — Double Joy — 22.12.2026

## Stand
Phase 8 (Version 1.1.0) ist ausgeliefert. Phase 9 „Papierkram fürs Standesamt“ (Version 1.2.0) ist gebaut und geprüft und liegt auf dem
Sitzungs-Branch; für `main` fehlt die Freigabe des Auftraggebers. Jeder Push auf `main` liefert nach grüner Prüfung automatisch aus (App und Sync-Server). Umfang, Prüfergebnisse und offene Punkte stehen in `PROGRESS.md`, Entscheidungen im
Änderungslog am Ende von `PLAN.md`, Kriterien mit Beleg in `tests.json`.

## Offene Punkte (priorisiert)
1. Freigabe für `main` holen, falls noch nicht geschehen; danach Push, Workflow abwarten, Live-Prüfung, Teilschritt 9.4 abhaken.
2. Rückmeldung von beiden iPhones: aktualisieren (Datenformat 6, bis dahin „Update nötig“), koppeln, Gerätelisten
   Phase 7 bis 9 in `GERAETELISTE.md`.
3. Vietnamesische Texte gegenlesen lassen, drei Tage mit einem gedruckten Kalender vergleichen.
4. Übrige Punkte der Liste „Wartet auf den Auftraggeber“ in `PROGRESS.md`.

## Wichtige Entscheidungen + Begründung
Nur, was sonst neu diskutiert würde:
- Einladungskarten bleiben auf Wunsch des Auftraggebers, wie sie sind (keine weitere Arbeit, keine eigenen Tests).
- Die Live-Adresse steht nicht im Repo (enthält den Kontonamen; `CLAUDE.md`: keine Konto-Kennungen).
- Offen oder bezahlt entscheidet die Währung des Postens; ein VND-Posten wird in Đồng verglichen.
- Status „Angebot“ ist abgeleitet, nie gespeichert. Ebenso Rest, Frist und „ganz bezahlt“ beim Anteil einer
  Budgetkategorie (`src/lib/model/shares.ts`): Jeder fortgeschriebene Wert lief bei irgendeiner Bedienfolge auseinander.
- Schätzung und Rücklage sind eigene Einzelstücke, nicht Felder von `wedding`: Sonst verliert bei gleichzeitigen Antworten
  beider iPhones eine. Eine beglichene Rate bleibt beglichen (`payment.parts`), den Unterschied trägt die letzte.
- Keine Erinnerungen aufs iPhone, auch nicht für Zahlungen (Auftraggeber, 22.12.2026).
- Kein Schwarm: keine Workflows und keine parallelen Agenten, die Sitzung arbeitet allein (Auftraggeber, 22.12.2026).
- Unterlagen sind nach Pass gruppiert, nicht nach Zuständigkeit; das Standesamt trägt das Paar in der App ein, nie im Repo.
- Keine Profile, kein „zuständig“: Das Paar plant alles gemeinsam.
- Titel unter der Statusleiste bleibt in der installierten App ab iOS 26 leicht unscharf (Auftraggeber: „so lassen“).

## Bekannte Probleme / Blocker
- Linux-WebKit bildet iOS-26-Eigenheiten (Kantenunschärfe, gekürzte Höhe) nicht nach; nur das Gerät zeigt sie.
- Ein übrig gebliebener `vite preview` auf Port 4173 lässt Playwright den falschen Stand prüfen.
- Während eines Playwright-Laufs keine Dateien unter `src/` ändern; nicht parallel zu anderen schweren Läufen starten.
- Live-Adresse und Sync-Server sind nur aus der Cloud-Umgebung „double-joy“ erreichbar (eigene Netzfreigabe).

## Relevante Pfade
- `PROGRESS.md`, `GERAETELISTE.md`, `INSTALL.md` — Stand, Prüfungen und Anleitung für den Auftraggeber
- `PLAN.md` — Phase 9 und Änderungslog
- `src/lib/model/focus.ts`, `task-standing.ts`, `plan-days.ts` — Lagebild, selbst abhakende Aufgaben, Fristen
- `src/lib/model/papers.ts`, `src/lib/template/papers.ts`, `src/screens/papers/` — Papierkram: Stand, Frist, Liste, Seite
- `src/lib/model/pricing.ts`, `instalments.ts`, `forecast.ts` — Endpreis, Raten, „Reicht das Geld?“

## Empfehlung für Fortsetzung
- Erster Schritt: Den Auftraggeber fragen, was auf den iPhones aufgefallen ist (mit Bildschirmfoto), und die Funde beheben.
