# Handoff — Double Joy — 17.12.2026

## Stand
Alle sechs Phasen sind gebaut, das dritte Abnahme-Review ist eingearbeitet und bestätigt (Teilschritt 6.7
abgehakt, P6-A10 erfüllt). Auf dem Code-Stand `671e40b` liefen lokal `npm run check` (0 Fehler), `npm test`
(628 Tests) und `npm run e2e` (141 Abläufe) grün, ebenso der GitHub-Lauf auf dem Sitzungs-Branch
`claude/pensive-tesla-o5685p` (Einzelheiten in `PROGRESS.md`, Abschlussbericht). Auf `main` liegt nichts,
ausgeliefert ist nichts. 56 von 66 Kriterien erfüllt, 4 am iPhone zu prüfen, 6 offen – alle offenen warten
auf den Auftraggeber.

## Offene Punkte (priorisiert)
1. Alles Weitere wartet auf den Auftraggeber, Reihenfolge in `PROGRESS.md` „Wartet auf den Auftraggeber“:
   Icon freigeben, Push auf `main` und Standard-Branch umstellen, Pages einschalten, iPhone-Modelle nennen,
   Cloudflare (D1-Kennung in `worker/wrangler.jsonc`, Secrets, Variable `SYNC_URL`), Gerätelisten, Vorlage
   und vietnamesische Texte gegenlesen, Definition of Done bestätigen.
2. Nach dem ersten Deploy: Teilschritt 2.9 (Live-Prüfung des Update-Ablaufs) und 3.8 (Sync-Server
   ausliefern) abschließen, dann P2-A1, P2-A3, P3-A10 in `tests.json` nachziehen.

## Wichtige Entscheidungen + Begründung
- Push nur auf den Sitzungs-Branch; `main` und Deploy erst nach Freigabe (Vorgabe des Auftraggebers).
- Budget-Stand bleibt (Entscheidung des Auftraggebers am 17.12., PLAN 8.6 Nr. 13).
- Budget-Stand: entschieden wird in der einen eingegebenen Währung, sonst in EUR. Sagt EUR bei VND-Führung
  wegen fixierter Kurse das Gegenteil, steht ein Hinweis da – nur jenseits der Rundungsgrenze (je einzeln
  umgerechneter Zahlung und für das Soll ein halber Cent), damit seine Richtung sicher stimmt.
- Beitreten holt zuerst und sendet dann; der Vermerk `pullFirst` steht im Speicher und übersteht einen
  Neustart (sonst landete bei veraltetem Code der eigene Bestand im verlassenen Raum).
- Übrige Abweichungen: Änderungslog am Ende von `PLAN.md`.

## Bekannte Probleme / Blocker
- Ein übrig gebliebener `vite preview` auf Port 4173 lässt Playwright den falschen Stand prüfen (Kopplung
  fehlt dann). Nach Lighthouse-Messungen den Prozess beenden.
- Subagenten dürfen keine Wegwerf-Tests unter `tests/` oder `e2e/` anlegen, während die Hauptsitzung Tests
  laufen lässt; Hilfsdateien gehören ins Scratchpad.

## Relevante Pfade
- `PROGRESS.md` — Abschlussbericht, Liste „Wartet auf den Auftraggeber“
- `tests.json` — Status und Beleg je Kriterium (`scripts/check-tests-json.mjs` prüft sie)
- `PLAN.md` — Abschnitt 8.6 (wartet auf den Auftraggeber), Teilschritte 2.9 und 3.8, Änderungslog
- `.github/workflows/deploy.yml`, `worker/wrangler.jsonc` — Auslieferung nach der Freigabe
- `GERAETELISTE.md`, `INSTALL.md` — Übergabe an den Auftraggeber

## Empfehlung für Fortsetzung
- Modell: Sonnet 5.5
- Effort: hoch – als Nächstes kommen Auslieferung und Pipeline auf fertiger Architektur
- Erster Schritt: Mit dem Auftraggeber die Liste „Wartet auf den Auftraggeber“ in `PROGRESS.md` durchgehen und
  die Freigabe für Icon und Push auf `main` einholen
