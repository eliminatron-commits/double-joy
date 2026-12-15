-- Eine Zeile je (Raum, blinde Kennung); `data` ist Chiffrat, das der Server nie entschlüsselt.
-- WITHOUT ROWID: Der Primärschlüssel ist der Tabellenbaum selbst, ein Schreiben berührt so nur
-- zwei B-Bäume (Tabelle und Marken-Index) statt drei. STRICT hält Marke und Zeitstempel ganzzahlig.
CREATE TABLE records (
  room       TEXT    NOT NULL,
  id         TEXT    NOT NULL,
  seq        INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  data       TEXT    NOT NULL,
  PRIMARY KEY (room, id)
) STRICT, WITHOUT ROWID;

CREATE UNIQUE INDEX records_room_seq ON records (room, seq);

-- Ausweichlösung der Mengenbegrenzung, solange die Rate-Limiting-Bindung fehlt: eine Zeile je Raum
-- mit festem 60-s-Fenster. Ein neues Fenster überschreibt das alte in derselben Zeile, deshalb
-- sammeln sich keine alten Fenster an.
CREATE TABLE post_rate (
  room         TEXT    NOT NULL PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count        INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
