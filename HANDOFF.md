# Handoff — Double Joy — 18.12.2026

## Stand
Die App ist live auf GitHub Pages (Stand `2926e48`); `main` ist Standard-Branch, jeder Push auf `main` liefert
nach grüner Prüfung automatisch aus. Lokal auf `2926e48` grün: `npm run check`, `npm test` (624), Build,
`npm run e2e` (140). Live geprüft: Update-Ablauf (Teilschritt 2.9, Knopf und Rückkehr in die App). Am iPhone des
Auftraggebers (iOS 26.2) bestätigt: kein Streifen mehr unter der Tab-Leiste. 57 von 65 Kriterien erfüllt,
4 am iPhone zu prüfen, 4 offen – alle warten auf den Auftraggeber (`PROGRESS.md`).

## Offene Punkte (priorisiert)
1. Rückmeldung vom iPhone abwarten und umsetzen: App aktualisieren (Versionszeile endet auf `2926e48`), Geräteliste
   Phase 2 in `GERAETELISTE.md` durchgehen. Noch unbeantwortet: Modell und iOS-Version des zweiten iPhones.
2. Cloudflare für den Abgleich: Konto, D1-Datenbank, Kennung in `worker/wrangler.jsonc`, Secrets
   `CLOUDFLARE_API_TOKEN`/`CLOUDFLARE_ACCOUNT_ID`, Variable `SYNC_URL` → Teilschritt 3.8 und P3-A10 abschließen,
   danach Geräteliste Phase 3 (Koppeln).
3. Übrige Punkte der Liste „Wartet auf den Auftraggeber“ in `PROGRESS.md`.

## Wichtige Entscheidungen + Begründung
Alle mit Zeile im Änderungslog am Ende von `PLAN.md`; hier nur, was sonst neu diskutiert würde:
- Push auf `main` ist für Phase 6 freigegeben; jeder Push dorthin ist ein Deploy. Die Live-Adresse steht nicht im
  Repo (enthält den Kontonamen; CLAUDE.md: keine Konto-Kennungen).
- Motiv: zwei verschränkte Herzen statt 囍 (Auftraggeber). Quellen `assets-src/*.svg`, Erzeugung `npm run gen:assets`.
- Profile entfallen ganz („alles zusammen, keine Trennung“): kein Zuständig, kein Bezahlt von, keine Profilwahl.
  Die Seite des Gasts (Braut/Bräutigam/gemeinsam) bleibt bewusst. Schema-Version 2; der Typ `profile` bleibt nur
  als Löschmarke für Altdaten. Code-Erzeugen legt `setting:wedding` mit Zeitstempel 1 an – sonst entsteht bei
  leerem Bestand kein Raum und das zweite Gerät kann nicht beitreten.
- Titel unter der Statusleiste bleibt in der installierten App ab iOS 26 leicht unscharf (Auftraggeber: „so
  lassen“). Abhilfe gäbe es nur mit 32 pt mehr Band oder Statusleiste „default“ (eingefroren, Neuinstallation).
  Das sticky Kopfband und die Prüfung `expectSolidTopEdge` bleiben.
- Installierte App: `html, body { height: 100vh }` und `#app { height: 100% }` nur bei `display-mode: standalone`
  (gegen den Streifen unten; am Gerät bestätigt).

## Bekannte Probleme / Blocker
- Linux-WebKit bildet iOS-26-Eigenheiten (Kantenunschärfe, gekürzte Höhe) nicht nach; nur das Gerät zeigt sie.
- Ein übrig gebliebener `vite preview` auf Port 4173 lässt Playwright den falschen Stand prüfen.
- Speicher der Sitzung ist knapp: e2e nicht parallel zu anderen schweren Läufen starten.
- Die Live-Adresse ist nur aus der Cloud-Umgebung „double-joy“ erreichbar (eigene Netzfreigabe).

## Relevante Pfade
- `PROGRESS.md` — Liste „Wartet auf den Auftraggeber“, Abschlussbericht, bekannte Grenzen
- `GERAETELISTE.md`, `INSTALL.md` — Prüfungen und Anleitung für den Auftraggeber
- `PLAN.md` — Abschnitt 8.6, Teilschritt 3.8, Änderungslog
- `tests.json` — Status und Beleg je Kriterium
- `.github/workflows/deploy.yml`, `worker/wrangler.jsonc` — Auslieferung des Sync-Servers

## Empfehlung für Fortsetzung
- Modell: Sonnet 5.5
- Effort: hoch – als Nächstes kommen Rückmeldungen vom Gerät und die Auslieferung des Sync-Servers auf fertiger Architektur
- Erster Schritt: Den Auftraggeber fragen, ob die Geräteliste Phase 2 mit Stand `2926e48` auf dem iPhone durch ist
  (Funde mit Bildschirmfoto), welches Modell und welche iOS-Version das zweite iPhone hat und ob ein Cloudflare-Konto
  für den Abgleich vorhanden ist
