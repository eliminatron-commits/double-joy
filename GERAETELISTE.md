# Gerätelisten

Was nur ein echtes iPhone zeigt, steht hier – je Phase eine Liste zum Abhaken. Die Tests im Repo laufen
in Playwright-WebKit unter Linux; das ist nicht iOS auf dem Gerät.

So wird geprüft: App über die Live-Adresse in Safari öffnen und auf den Home-Bildschirm legen
(`INSTALL.md`). Jede Zeile auf **beiden** iPhones prüfen, wenn nichts anderes dasteht. Was nicht stimmt,
bitte mit Gerät, iOS-Version, Sprache der App und einem Bildschirmfoto melden.

Vorab bitte nennen: iPhone-Modell, iOS-Version und ob der Anzeigezoom („Größerer Text“) eingeschaltet ist.

## Phase 2 – Installation, Hülle, Update, Sicherung

**Entscheidungsregel:** Stimmen Statusleiste, rotes Band oder Höhe nicht, wird das korrigiert, **bevor**
echte Daten eingegeben werden. Bis dahin nur Probedaten eingeben.

- [ ] In Safari erscheint die Anleitung zum Installieren, nicht die App selbst.
- [ ] Nach „Zum Home-Bildschirm“ zeigt der Home-Bildschirm das rote Icon mit den zwei goldenen Herzen und den Namen „Double Joy“.
- [ ] Beim Öffnen erscheint das Startbild (kein weißer Bildschirm), danach die Übersicht.
- [ ] Die App läuft im Vollbild ohne Adressleiste.
- [ ] Uhr, Akku und Empfang stehen in Weiß auf dem roten Band und sind gut lesbar – auf jedem Tab, in den Einstellungen und in einem geöffneten Formular.
- [ ] Der Titel im roten Band ist gut lesbar – auf jedem Tab, in den Einstellungen und in einem geöffneten Formular. (Ab iOS 26 zeichnet iOS ihn leicht weich; bekannt und so belassen, Änderungslog 18.12.)
- [ ] Nichts Bedienbares liegt unter der Dynamic Island oder unter dem Home-Indikator; die Tab-Leiste steht vollständig über dem Home-Indikator.
- [ ] Der Inhalt füllt die ganze Höhe; es gibt keinen leeren Streifen unten und die Seite federt nicht als Ganzes.
- [ ] Querformat (falls das iPhone dreht): Die App bleibt bedienbar, nichts ist abgeschnitten.
- [ ] Tastatur: In einem Formular ein Textfeld antippen – das Feld bleibt sichtbar, die Tab-Leiste verschwindet, und nach „Fertig“ ist sie wieder da.
- [ ] Datumsfeld: Ein Datum wählen – danach ist die Tab-Leiste wieder da.
- [ ] Flugmodus einschalten, App vollständig beenden und neu öffnen: Sie startet und alle Tabs funktionieren.
- [ ] Einstellungen → App: Die Versionszeile zeigt Version, Build-Zeit und Commit; darunter steht der Speicherstatus. Bitte den Wortlaut des Speicherstatus melden.
- [ ] „Nach Updates suchen“ meldet „Die App ist aktuell.“; im Flugmodus „Prüfung nicht möglich. Besteht eine Verbindung?“.
- [ ] Nach einer neuen Auslieferung: App aus dem Hintergrund zurückholen – über der Tab-Leiste erscheint „Neue Version“ mit „Aktualisieren“. Tippen lädt einmal neu; die Versionszeile zeigt den neuen Stand; die Daten sind noch da.
- [ ] Einstellungen → Sicherung → „Sicherung exportieren“: Das Teilen-Menü von iOS öffnet sich; „In Dateien sichern“ legt eine Datei `double-joy-…json` ab.
- [ ] „Sicherung einspielen“: Die Datei lässt sich wählen; nach der Rückfrage ist der Stand wieder da.
- [ ] Sprache auf „Tiếng Việt“ stellen: Alle Tabs und die Einstellungen sind vietnamesisch, Tonzeichen sind sauber gesetzt, nichts ist abgeschnitten.
- [ ] App eine Woche nicht öffnen (ein Gerät genügt): Die Daten sind danach noch da.

## Phase 3 – Kopplung und Abgleich

**Entscheidungsregel:** Klappt der QR-Code nicht, gilt Eintippen oder Einfügen als gleichwertiger Weg.
Gleicht ein Gerät nicht ab, werden bis zur Klärung nur auf **einem** Gerät Daten eingegeben und vorher
eine Sicherung exportiert.

- [ ] Gerät 1: Einstellungen → Abgleich → „Code erzeugen“ → „Erzeugen“. Code und QR-Code erscheinen.
- [ ] Gerät 2: Einstellungen → Abgleich → „Code scannen oder eingeben“ → „QR-Code scannen“: iOS fragt nach der Kamera; nach dem Erlauben wird der Code erkannt.
- [ ] Rückfall: Auf Gerät 1 „Code kopieren“ und sich selbst schicken; auf Gerät 2 in das Feld einfügen – der Code wird angenommen (Trennstriche und Kleinschreibung stören nicht).
- [ ] Ein Tippfehler im Code wird gemeldet („Der Code enthält einen Tippfehler …“), ohne dass etwas passiert.
- [ ] Nach dem Koppeln zeigt Gerät 2 den Stand von Gerät 1 (z. B. dieselben Aufgaben), ohne weitere Frage.
- [ ] Änderung auf Gerät 1 (z. B. Aufgabe abhaken) erscheint auf Gerät 2 nach spätestens einer halben Minute oder sofort nach „Jetzt abgleichen“ – und umgekehrt.
- [ ] Übersicht und Einstellungen zeigen den Status „Aktuell“ mit „Zuletzt abgeglichen: …“.
- [ ] Gerät 2 in den Flugmodus: Status „Offline“; zwei Änderungen eingeben; Flugmodus aus – die Änderungen kommen auf Gerät 1 an, der Status wird wieder „Aktuell“.
- [ ] Beide Geräte im Flugmodus denselben Eintrag verschieden ändern, dann beide online: Beide zeigen danach denselben Stand (die spätere Änderung).
- [ ] App auf Gerät 2 löschen, neu installieren und mit demselben Code koppeln: Der ganze Stand ist wieder da.
- [ ] „Neuen Code erzeugen“ auf Gerät 1: Gerät 2 zeigt „Neuer Code nötig“ und gleicht nach dem Scannen des neuen Codes wieder ab.
- [ ] Beide Geräte tippen kurz nacheinander auf „Neuen Code erzeugen“: Eines zeigt den neuen Code, das andere „Neuer Code nötig“ – nach dem Scannen gleichen beide wieder ab.
- [ ] Die Uhrzeit beider Geräte steht auf „Automatisch einstellen“.

## Phase 4 – Listen, Kurs, CSV

**Entscheidungsregel:** Zeigt Excel falsche Zeichen, bitte die Datei und die Excel-Version (Windows, Mac,
iPhone) nennen; bis zur Korrektur lässt sich die Datei in Numbers öffnen. Ruckelt eine Liste spürbar,
bitte Gerät und Anzahl der Einträge nennen.

- [ ] Gäste: Über das Schnellformular zehn Gäste nacheinander eingeben (Name, Eingabetaste) – die Tastatur bleibt offen, jeder Gast erscheint sofort.
- [ ] Gäste: Suche nach einem Namen ohne Tonzeichen (z. B. „nguyen“) findet den Eintrag mit Tonzeichen.
- [ ] Eine lange Liste (mindestens 100 Gäste, z. B. nach dem Einspielen einer Sicherung) scrollt flüssig; die Kopfzeile bleibt stehen.
- [ ] Budget: Ein Betrag in VND und einer in EUR; die Summen zeigen beide Währungen und den Hinweis, mit welchem Kurs gerechnet wurde.
- [ ] Einstellungen → Wechselkurs → „Kurs jetzt abrufen“ meldet „Kurs aktualisiert“; im Flugmodus „Abruf nicht möglich“.
- [ ] Dienstleister: Telefonnummer antippen öffnet die Telefon-App; Zalo, E-Mail und Kartenlink öffnen die jeweilige App; danach kommt man in die App zurück, ohne dass etwas verloren ist.
- [ ] Angebotsvergleich: Zwei Angebote einer Kategorie stehen nebeneinander und lassen sich seitlich wischen.
- [ ] Einstellungen → Export → „Gäste als CSV“, „Budget als CSV“, „Dienstleister als CSV“: Das Teilen-Menü öffnet sich; die Datei lässt sich per AirDrop oder Mail an einen Rechner schicken.
- [ ] Die CSV-Dateien öffnen in **Excel** per Doppelklick mit richtigen Umlauten und vietnamesischen Zeichen, jede Angabe in ihrer eigenen Spalte, Beträge als Zahlen.
- [ ] In Excel erscheinen Telefonnummern und Zalo-Nummern mit führender Null vollständig (z. B. 0912345678); ein vorangestellter Apostroph kann sichtbar sein.
- [ ] Übersicht: Der Countdown stimmt; unter „Als Nächstes“ stehen Überfälliges und die nächsten Fristen.
- [ ] Vietnamesisch: Zahlen und Beträge sind vietnamesisch formatiert (Punkt als Tausendertrenner, „₫“).

## Phase 5 – Tischplan und PDF

**Entscheidungsregel:** Klappt das Ziehen auf dem Gerät nicht zuverlässig, gilt „Gast antippen, dann Tisch
antippen“ als Weg; das Ziehen wird dann nachgebessert. Zeigt das PDF leere Seiten oder falsche Zeichen,
bitte die Datei schicken.

- [ ] Gäste → Tischplan: Drei Tische anlegen; die Kreise zeigen Namen und Belegung.
- [ ] Zuweisen per Tippen: Gast antippen, Tisch antippen – der Gast sitzt am Tisch.
- [ ] Zuweisen per Ziehen: Gast am Griff (sechs Punkte) anfassen und auf einen Tisch ziehen. Die Seite scrollt dabei nicht mit, der Tisch unter dem Finger wird hervorgehoben, es erscheint keine Lupe und kein Auswahl-Menü.
- [ ] Wischen neben dem Griff scrollt die Liste wie gewohnt.
- [ ] Ziehen an den unteren oder oberen Rand scrollt den Plan weiter.
- [ ] Ziehen von Tisch zu Tisch und zurück auf „Ohne Platz“ funktioniert.
- [ ] Mehr Personen als Plätze: Der Tisch zeigt ein Warnzeichen und „+n zu viel“.
- [ ] Beide Geräte: Derselbe Gast wird fast gleichzeitig an zwei Tische gesetzt – nach dem Abgleich zeigen beide denselben Tisch.
- [ ] Einstellungen → Export → „Übersicht als PDF“: Nach „Wird vorbereitet …“ öffnet sich das Teilen-Menü; in der Vorschau sind Budget, Gästeliste und Tischplan lesbar, vietnamesische Namen mit richtigen Tonzeichen.
- [ ] Dasselbe im Flugmodus: Das PDF entsteht auch ohne Netz.
- [ ] PDF per AirDrop oder Nachricht teilen: Die Datei kommt an und heißt `double-joy-…pdf`.

## Phase 7 – neue Gestaltung und neue Bereiche

**Zuerst beide iPhones aktualisieren** (Hinweis „Neue Version“ antippen). Solange nur eines aktualisiert ist, zeigt
das andere „Update nötig“ und wartet; Daten gehen dabei nicht verloren.

- [ ] Startseite: Das Lackbild steht sofort scharf da, Wasser und Laternen bewegen sich ruhig; beim Scrollen ruckelt nichts.
- [ ] Startseite: Eine Aufgabe mit der Laterne abhaken – auf dem Wasser schwimmt eine mehr; „Rückgängig“ nimmt sie zurück.
- [ ] Seitenwechsel: Unterseiten schieben sich von rechts herein; Wischen vom linken Bildrand geht zurück.
- [ ] Zurück aus einer Unterseite steht die Liste noch an derselben Stelle.
- [ ] Suche öffnen: Die Tastatur geht auf (wenn nicht: einmal ins Feld tippen und bitte melden).
- [ ] Kalender: Drei bekannte Tage mit einem gedruckten vietnamesischen Kalender vergleichen – Monddatum, Tagesname, Tagesstern (hoàng đạo/hắc đạo) und gute Stunden.
- [ ] Kalender → „In den iPhone-Kalender“ und Festprogramm → Teilen → „Als Kalenderdatei teilen“: Die Termine erscheinen im iPhone-Kalender am richtigen Tag zur richtigen Uhrzeit.
- [ ] Sätze: Der Lautsprecher spricht Vietnamesisch (Stummschalter aus); auf dem vietnamesisch eingestellten Gerät Deutsch.
- [ ] Kalender: „+ Termin“ mit Uhrzeit und Ort eines Dienstleisters eintragen – er steht auf der Startseite, im Kalender und beim Dienstleister, nicht im Festprogramm.
- [ ] Aufgabe öffnen: „Weiter zu: …“ führt in den passenden Bereich.
- [ ] Budget (solange es leer ist): Gesamtsumme eintippen, Bereiche weglassen, „Als Plan übernehmen“; darüber steht danach, ob ihr im Rahmen liegt.
- [ ] Dienstleister ohne Angebot: „Anfrage schreiben“, Nachricht kopieren und in Zalo einfügen; „Teilen“ öffnet das Teilen-Menü.
- [ ] Festprogramm: Vorlage laden, Zeiten und Orte an die eigene Feier anpassen; Reihenfolge und Bräuche mit der Familie abgleichen.
- [ ] Einladungskarten: Karte für einen Gast erzeugen und teilen – Name und Text stimmen, das Bild ist scharf.
- [ ] Gäste → „Mehrere einfügen“: Eine Namensliste aus Notizen oder Zalo einfügen; jeder Name wird ein Eintrag.
- [ ] Tischplan: „Sitzvorschlag“ ausprobieren und mit „Rückgängig“ zurücknehmen.
- [ ] Vietnamesische Texte der neuen Bereiche (Bräuche, Sätze, Programm, Listen, Kalender) gegenlesen.
- [ ] Einstellungen → Bedienungshilfen → „Bewegung reduzieren“ einschalten: Die App bewegt sich nicht mehr, alles bleibt bedienbar.

## Phase 8 – die App führt: Startseite, Gästezahl, Saal und Geld

**Zuerst beide iPhones aktualisieren** (Hinweis „Neue Version“ antippen). Solange nur eines aktualisiert ist, zeigt
das andere „Update nötig“ und wartet; Daten gehen dabei nicht verloren.

- [ ] Startseite: „Mit wie vielen Gästen rechnet ihr ungefähr?“ beantworten. Die Zahl steht danach bei den Gästen („0 von etwa … eingetragen“) und auf dem anderen iPhone.
- [ ] Beide iPhones gleichzeitig: eines beantwortet die Gästefrage, das andere die Geldfrage. Nach dem Abgleich stehen auf beiden beide Antworten.
- [ ] Startseite: Der Satz oben und die Dinge dieser Woche passen zu eurem Stand; jede Zeile führt dorthin, wo sie sich erledigen lässt.
- [ ] Dienstleister buchen: Die passende Aufgabe hakt sich ab und nennt den Grund. Von Hand wieder öffnen: Sie bleibt offen.
- [ ] Angebot mit Preis je Tisch, Service und Steuer eintragen: Der Endpreis stimmt mit der Rechnung des Saals überein.
- [ ] Budgetposten → „Termin und Raten“: Raten anlegen; jede steht einzeln unter „Fällige Zahlungen“ und im Kalender. „Bezahlt“ trägt sie ein, „Rückgängig“ nimmt sie zurück.
- [ ] Budget → „Reicht das Geld?“: Rücklage und Monatsbetrag eintragen; mit dem Finger über das Balkenbild streichen liest die Monate vor.
- [ ] Budget → „Mehr oder weniger Gäste?“: Den Regler mit dem Finger ziehen; die Seite dahinter bewegt sich nicht mit.
- [ ] Zahlenfelder (Prozent, Beträge): Die Zifferntastatur hat ein Komma.
- [ ] Vietnamesische Texte der neuen Stellen gegenlesen (Startseite, Raten, Endpreis, Rücklage).

## Phase 9 – Papierkram fürs Standesamt

**Zuerst beide iPhones aktualisieren** (Datenformat 6, bis dahin „Update nötig“ auf dem anderen).

- [ ] Aufgaben: Die Karte „Papierkram fürs Standesamt“ steht oben und nennt euren Stand; ein Tipp öffnet die Seite.
- [ ] Die Liste mit dem Merkblatt eures Standesamts vergleichen: Fehlt etwas, mit „Unterlage ergänzen“ eintragen; was ihr nicht braucht, mit „Brauchen wir nicht“ weglassen.
- [ ] „Euer Standesamt“: Name, Anschrift und Aktenzeichen eintragen. Sie stehen danach auch auf dem anderen iPhone.
- [ ] Beide iPhones gleichzeitig: jedes hakt eine andere Unterlage ab. Nach dem Abgleich stehen auf beiden beide Haken.
- [ ] Eine Urkunde aus Vietnam öffnen: „Auf Vietnamesisch teilen“ öffnet das Teilen-Menü, die Nachricht kommt vollständig an.
- [ ] In „Legalisieren lassen“ den Link zur Seite der deutschen Vertretung öffnen, einmal auf Deutsch, einmal auf Vietnamesisch.
- [ ] Vietnamesische Texte der Seite und die Nachricht an die Familie gegenlesen.
