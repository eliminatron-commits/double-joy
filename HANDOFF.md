# Handoff — Double Joy — 17.12.2026

## Stand
Alle sechs Phasen sind gebaut, das dritte Abnahme-Review ist eingearbeitet und bestätigt. Am 17.12. hat der
Auftraggeber das Motiv gewechselt: zwei verschränkte goldene Herzen (groß und klein) statt 囍 – neu in
`assets-src/*.svg`, Icons und Startbilder mit `npm run gen:assets` erzeugt. Auf diesem Stand lokal grün:
`npm run check`, `npm test` (628), Build und `check-build` (`npm run e2e` lief beim Commit noch). Der Push auf `main` ist freigegeben
(gilt für Phase 6), `main` ist angelegt; der erste Lauf dort (50162658292) war bis Playwright grün, das
Ausliefern scheiterte erwartungsgemäß, weil Pages aus ist. Ausgeliefert ist nichts. 56 von 66 Kriterien
erfüllt, 4 am iPhone zu prüfen, 6 offen (Einzelheiten: `PROGRESS.md`).

## Offene Punkte (priorisiert)
1. Der Auftraggeber stellt den Standard-Branch auf `main` (Settings → General → Default branch) und schaltet
   Pages ein (Settings → Pages → Source „GitHub Actions“). Danach einen neuen Lauf auf `main` anstoßen
   (Re-run des letzten Laufs in Actions oder der nächste Push) – das ist der erste Deploy.
2. Nach dem ersten Deploy: Teilschritt 2.9 (Live-Prüfung Update) abschließen, P2-A1 und P2-A3 in `tests.json`
   nachziehen (Status und Beleg direkt in `tests.json`; `PROGRESS.md` von Hand mitziehen).
3. Danach die Liste „Wartet auf den Auftraggeber“ in `PROGRESS.md` der Reihe nach (iPhone-Modelle, Installieren
   und Geräteliste Phase 2, Cloudflare mit D1-Kennung/Secrets/`SYNC_URL` → Teilschritt 3.8 und P3-A10,
   Gerätelisten, Gegenlesen, Definition of Done).

## Wichtige Entscheidungen + Begründung
- Push auf `main` ist für Phase 6 freigegeben (Freigabe gilt je Phase); Deploy erst, wenn der Auftraggeber Pages einschaltet.
- Motiv: Herzen statt 囍 (Auftraggeber: ein chinesisches Schriftzeichen passt nicht zum deutsch-vietnamesischen Paar).
  Verschlingung als Flechtwerk: Lücken parallel zur oberen Linie (Maske), keine runden Lückenenden.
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
- Erster Schritt: Den Auftraggeber fragen, ob Standard-Branch und Pages umgestellt sind; dann den Lauf auf
  `main` anstoßen und die Live-Adresse prüfen