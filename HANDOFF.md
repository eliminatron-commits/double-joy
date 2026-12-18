# Handoff — Double Joy — 17.12.2026

## Stand
Alle sechs Phasen sind gebaut, das dritte Abnahme-Review ist eingearbeitet. Motiv seit 17.12.: zwei verschränkte
goldene Herzen (Auftraggeber lehnte 囍 ab). Seit 17.12. ist `main` Standard-Branch, Pages ist an, und jeder Push
auf `main` liefert automatisch aus (zuletzt `373717b`, Lauf 50176102248). Teilschritt 2.9 ist live geprüft
(Knopf und Rückkehr in die App, je genau ein Neuladen). Am 18.12. entfielen auf Wunsch des Auftraggebers alle Profile
(„alles zusammen, keine Trennung“): Schema-Version 2 mit Migration, Änderungslog 18.12. 57 von 65 Kriterien erfüllt (P3-A8 entfiel mit den Profilen), 4 am iPhone zu prüfen,
4 offen – alle warten auf den Auftraggeber (`PROGRESS.md`). Diese Sitzung läuft in der Cloud-Umgebung
„double-joy“ (eigene Netzfreigabe für die Live-Adresse `<Konto>.github.io`, noch ohne Setup-Skript).

## Offene Punkte (priorisiert)
1. Liste „Wartet auf den Auftraggeber“ in `PROGRESS.md` der Reihe nach: iPhone-Modelle/iOS/Anzeigezoom nennen,
   auf beiden iPhones installieren und Geräteliste Phase 2 durchgehen (vor echten Daten).
2. Cloudflare (Konto, D1-Kennung in `worker/wrangler.jsonc`, Secrets `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ACCOUNT_ID`,
   Variable `SYNC_URL`) → Teilschritt 3.8 und P3-A10 abschließen; danach Geräteliste Phase 3 (Koppeln).
3. Übrige Punkte der Liste (Gerätelisten 4–5, Gegenlesen, open.er-api.com, Setup-Skript 1.13, Definition of Done).

## Wichtige Entscheidungen + Begründung
- Push auf `main` ist für Phase 6 freigegeben (Freigabe gilt je Phase); jeder Push auf `main` ist ein Deploy.
- Live-Adresse nicht ins Repo schreiben (enthält den Kontonamen; CLAUDE.md: keine Konto-Kennungen).
- Motiv: Herzen statt 囍 (Auftraggeber: ein chinesisches Schriftzeichen passt nicht zum deutsch-vietnamesischen Paar).
  Verschlingung als Flechtwerk: Lücken parallel zur oberen Linie (Maske), keine runden Lückenenden.
- Budget-Stand bleibt (Entscheidung des Auftraggebers 17.12., PLAN 8.6 Nr. 13).
- Hinweis „In EUR gerechnet: …“ nur bei VND-Führung und nur jenseits der Rundungsgrenze
  (`((plan.rounded ?? 1) + (actual.rounded ?? 1)) / 2` Cent) – so stimmt seine Richtung immer; nicht enger machen
  (der halbe Cent des Solls ist Abstand für Gleitkomma-Fehler).
- Beitreten holt zuerst; `pullFirst` steht im Speicher und übersteht einen Neustart.
- Übrige Abweichungen: Änderungslog am Ende von `PLAN.md`.

## Bekannte Probleme / Blocker
- iPhone (iOS 26.2, 18.12.): Streifen unter der Tab-Leiste ist weg. Titel bleibt leicht unscharf – vom Auftraggeber
  so belassen (Alternativen: +32 pt Band oder Statusleiste „default“ mit Neuinstallation; PLAN-Änderungslog 18.12.).
- Ein übrig gebliebener `vite preview` auf Port 4173 lässt Playwright den falschen Stand prüfen. Nach
  Lighthouse-Messungen den Prozess beenden.
- Subagenten keine Wegwerf-Tests unter `tests/` oder `e2e/` anlegen lassen, während Tests laufen.

## Relevante Pfade
- `PROGRESS.md` — Abschlussbericht, Liste „Wartet auf den Auftraggeber“
- `tests.json` — Status und Beleg je Kriterium (`scripts/check-tests-json.mjs` prüft sie)
- `PLAN.md` — Abschnitt 8.6, Teilschritt 3.8, Änderungslog
- `.github/workflows/deploy.yml`, `worker/wrangler.jsonc` — Auslieferung nach der Freigabe
- `INSTALL.md`, `GERAETELISTE.md` — Übergabe an den Auftraggeber

## Empfehlung für Fortsetzung
- Modell: Sonnet 5.5
- Effort: hoch – als Nächstes kommen Auslieferung und Pipeline auf fertiger Architektur
- Erster Schritt: Den Auftraggeber nach iPhone-Modellen, iOS-Versionen und Anzeigezoom fragen und ob die
  Geräteliste Phase 2 auf beiden iPhones durch ist; danach nach dem Cloudflare-Zugang