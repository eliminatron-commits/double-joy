# Handoff — Double Joy — 17.12.2026

## Stand
Alle sechs Phasen sind gebaut und auf dem Sitzungs-Branch `claude/pensive-tesla-o5685p` gesichert (letzter
Commit `80c509f`, Arbeitsverzeichnis sauber). Auf dem geprüften Code-Stand `3a2af83` liefen lokal
`npm run check` (0 Fehler), `npm test` (618 Tests) und `npm run e2e` (139 Abläufe) grün, ebenso der
GitHub-Lauf 50125732545; die beiden Commits danach ändern nur `PROGRESS.md` und `tests.json`. Auf `main`
liegt nichts, ausgeliefert ist nichts. 55 von 66 Kriterien erfüllt, 4 am iPhone zu prüfen, 7 offen –
Einzelheiten in `PROGRESS.md` (Abschlussbericht) und `tests.json`.

## Offene Punkte (priorisiert)
1. Bestätigendes Review: Das zweite Abnahme-Review (pruefer) nannte 1 wichtigen und 14 kleine Punkte; sie
   sind eingearbeitet, aber nicht nachgeprüft. Subagent `pruefer` darauf ansetzen (Liste in `PROGRESS.md`,
   Abschnitt „Reviews und Fehlersuche“), Funde beheben, dann Teilschritt 6.7 in `PLAN.md` abhaken und
   P6-A10 in `tests.json` auf „erfuellt“ setzen.
2. GitHub-Läufe der letzten beiden Commits (`4084511`, `80c509f`) prüfen; sie standen beim Abschluss aus.
3. Entscheidung des Auftraggebers einholen: Budget-Stand (Rest, Balken, „x % des Solls bezahlt“) behalten
   oder entfernen – stand als Idee außerhalb des Umfangs (`PLAN.md` 8.6 Nr. 13).
4. Alles Weitere wartet auf den Auftraggeber, Reihenfolge in `PROGRESS.md` „Wartet auf den Auftraggeber“:
   Icon freigeben, Push auf `main`, Pages, Cloudflare (D1-Kennung in `worker/wrangler.jsonc`, Secrets,
   Variable `SYNC_URL`), Gerätelisten, Vorlage gegenlesen.

## Wichtige Entscheidungen + Begründung
- Push nur auf den Sitzungs-Branch; `main` und Deploy erst nach Freigabe (Vorgabe des Auftraggebers).
- Umzug auf neuen Code: eigener Vermerk je Umzug, kleinere Marke des Servers gewinnt; ein gesehener fremder
  Vermerk steht als `foreignMarker` im Speicher, in derselben Transaktion wie die Marke – sonst liefen nach
  einem Abbruch beide Geräte unbemerkt in getrennten Räumen.
- Beitreten holt zuerst und sendet dann (veralteter Code darf nichts in den verlassenen Raum schreiben).
- Budget-Stand: Posten in einer Währung wird in dieser verglichen, sonst entscheidet EUR; zweite Währung
  nur, wenn sie dasselbe sagt (fixierte Kurse können die Vorzeichen trennen).
- Budget-Zeilen führen einheitlich EUR, darunter VND – zwei Blindkritiker bemängelten wechselnde Hauptwährung.
- Übrige Abweichungen: Änderungslog am Ende von `PLAN.md`.

## Bekannte Probleme / Blocker
- Ein übrig gebliebener `vite preview` auf Port 4173 lässt Playwright den falschen Stand prüfen (Kopplung
  fehlt dann). Nach Lighthouse-Messungen den Prozess beenden.
- Während Subagenten Wegwerf-Tests unter `tests/**/zz-*` anlegen, keine Quelltexte ändern und diese Ordner
  nicht einchecken.

## Relevante Pfade
- `PROGRESS.md` — Abschlussbericht, Review- und Fehlersuche-Ergebnisse, Liste für den Auftraggeber
- `tests.json` — Status und Beleg je Kriterium (`scripts/check-tests-json.mjs` prüft sie)
- `PLAN.md` — Teilschritte mit Vermerken (6.7, 6.8), Abschnitt 8.6, Änderungslog
- `.claude/agents/pruefer.md` — Subagent für das Review
- `GERAETELISTE.md`, `INSTALL.md` — Übergabe an den Auftraggeber

## Empfehlung für Fortsetzung
- Modell: Opus 5.5
- Effort: mittel – der nächste Schritt ist ein Review mit kleinen Korrekturen
- Erster Schritt: `gh api "repos/eliminatron-commits/double-joy/actions/runs?per_page=3"` prüfen, dann den
  Subagenten `pruefer` die 15 Punkte des zweiten Reviews gegen den Stand `80c509f` nachprüfen lassen
