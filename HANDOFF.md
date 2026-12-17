# Handoff — Double Joy — 17.12.2026

## Stand
Alle sechs Phasen sind gebaut, das dritte Abnahme-Review ist eingearbeitet und bestätigt (Teilschritt 6.7
abgehakt, P6-A10 erfüllt). Auf dem Code-Stand `671e40b` liefen lokal `npm run check` (0 Fehler), `npm test`
(628 Tests) und `npm run e2e` (141 Abläufe) grün, ebenso GitHub-Lauf 50149064714; danach nur Protokoll-Commit
`40c9318`. Arbeitsverzeichnis sauber, alles auf dem Sitzungs-Branch `claude/pensive-tesla-o5685p`. Auf `main`
liegt nichts, ausgeliefert ist nichts. 56 von 66 Kriterien erfüllt, 4 am iPhone zu prüfen, 6 offen – alle
offenen warten auf den Auftraggeber (Einzelheiten: `PROGRESS.md`, Abschlussbericht).

## Offene Punkte (priorisiert)
1. Offene Frage an den Auftraggeber (noch unbeantwortet): Icon und Startbild freigeben
   (`public/icons/apple-touch-icon.png`, `public/splash/`) und danach Push von `40c9318` auf `main` erlauben?
   Ohne beide Antworten nichts auf `main` pushen.
2. Danach die Liste „Wartet auf den Auftraggeber“ in `PROGRESS.md` der Reihe nach: Standard-Branch auf `main`,
   Pages einschalten, iPhone-Modelle nennen, Cloudflare (D1-Kennung in `worker/wrangler.jsonc`, Secrets
   `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ACCOUNT_ID`, Variable `SYNC_URL`), Gerätelisten, Vorlage und
   vietnamesische Texte gegenlesen, Definition of Done bestätigen.
3. Nach dem ersten Deploy: Teilschritte 2.9 (Live-Prüfung Update) und 3.8 (Sync-Server ausliefern) abschließen,
   dann P2-A1, P2-A3, P3-A10 in `tests.json` nachziehen (`/tmp/.../crit.mjs` gibt es dann nicht mehr: Status
   und Beleg direkt in `tests.json`; `PROGRESS.md` von Hand mitziehen).

## Wichtige Entscheidungen + Begründung
- Push nur auf den Sitzungs-Branch; `main` und Deploy erst nach ausdrücklicher Freigabe (Vorgabe des Auftraggebers).
- Budget-Stand bleibt (Entscheidung des Auftraggebers 17.12., PLAN 8.6 Nr. 13).
- Hinweis „In EUR gerechnet: …“ nur bei VND-Führung und nur jenseits der Rundungsgrenze
  (`((plan.rounded ?? 1) + (actual.rounded ?? 1)) / 2` Cent) – so stimmt seine Richtung immer; nicht enger machen
  (der halbe Cent des Solls ist Abstand für Gleitkomma-Fehler).
- Beitreten holt zuerst; `pullFirst` steht im Speicher und übersteht einen Neustart.
- Übrige Abweichungen: Änderungslog am Ende von `PLAN.md`.

## Bekannte Probleme / Blocker
- Ein übrig gebliebener `vite preview` auf Port 4173 lässt Playwright den falschen Stand prüfen. Nach
  Lighthouse-Messungen den Prozess beenden.
- Subagenten keine Wegwerf-Tests unter `tests/` oder `e2e/` anlegen lassen, während Tests laufen.

## Relevante Pfade
- `PROGRESS.md` — Abschlussbericht, Liste „Wartet auf den Auftraggeber“
- `tests.json` — Status und Beleg je Kriterium (`scripts/check-tests-json.mjs` prüft sie)
- `PLAN.md` — Abschnitt 8.6, Teilschritte 2.9 und 3.8, Änderungslog
- `.github/workflows/deploy.yml`, `worker/wrangler.jsonc` — Auslieferung nach der Freigabe
- `INSTALL.md`, `GERAETELISTE.md` — Übergabe an den Auftraggeber

## Empfehlung für Fortsetzung
- Modell: Sonnet 5.5
- Effort: hoch – als Nächstes kommen Auslieferung und Pipeline auf fertiger Architektur
- Erster Schritt: Den Auftraggeber fragen, ob er Icon und Startbild freigibt und den Push von `40c9318` auf
  `main` erlaubt; bis zur Antwort nichts pushen
