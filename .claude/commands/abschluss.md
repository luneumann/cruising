---
description: Iteration abschließen — prüfen, Stand fortschreiben, committen (nicht pushen)
allowed-tools: Read, Edit, Write, Grep, Glob, Bash
---

Schließe die Iteration ab. Reihenfolge einhalten, nichts überspringen.

**Der Aufruf bedeutet nicht „ich bin fertig“, sondern „ich höre für jetzt auf“.** Ob das ein Abschluss oder ein
Zwischenstand ist, entscheidest du in Schritt 3 — danach gefragt wird nicht.

## 1 — Sehen, was passiert ist

`git status --short` und `git diff --stat HEAD`. Wenn nichts geändert wurde: sag das und brich ab.

## 2 — Prüfen

`npm run check`. Wurde `electron/` oder das Bauen angefasst, zusätzlich `npm run dist` — vorher nachsehen, ob die App läuft.
Fehlschläge im Klartext berichten und hier anhalten, statt die Doku über kaputtem Code fortzuschreiben.

## 3 — Einordnen: simuliert oder geprüft

Nur die Punkte, die auf diese Änderung zutreffen. Sag danach je Bereich klar, was gilt.

- Aussehen geändert → Bilder gemacht **und angesehen** ([RUNBOOK §3](../../docs/RUNBOOK.md)), `docs/bilder` erneuert.
- Bildschritte, Figur oder Gelände geändert → Bildrate neu gemessen, [MESSUNGEN.md](../../docs/MESSUNGEN.md) fortgeschrieben.
- Trainersteuerung geändert → ohne echten D100 ist das **simuliert**. Nicht schönreden.
- Aufzeichnung oder FIT geändert → ohne echten Upload **simuliert**.
- Das ursprünglich Gefragte tut, was gefragt war — nicht mehr, nicht weniger.

## 4 — Drift suchen

Die betroffenen Stellen mit `grep` in `docs/`, `CLAUDE.md` und `README.md` suchen und gegen den Code lesen. Widersprüche
jetzt korrigieren, nicht notieren.

## 5 — Stand fortschreiben

- **`docs/STATUS.md`**: Datum, Zustandstabelle, nächste Schritte. Erledigtes **löschen**. Bei Zwischenstand ein Punkt unter
  „Angefangen“: was steht, was fehlt, welche Dateien, nächster Handgriff. Er muss für einen Kaltstart reichen.
- **`docs/DECISIONS.md`**: nur bei einer Entscheidung mit echten Alternativen. **Ganz oben**, nächste freie ADR-Nummer,
  Format Kontext · Entscheidung · Verworfen · Folge.
- **`docs/BACKLOG.md`**: abgearbeiteten Punkt entfernen. War er verworfen, steht der Grund in DECISIONS.

## 6 — Prozess prüfen

Frag in einem Satz, ob heute eine Regel aus `CLAUDE.md` im Weg stand. Wenn ja: die Regel ändern, nicht umgehen.

## 7 — Committen

Zeig Betreff und Rumpf, dann führ den Commit aus: Conventional Commits, **deutscher Betreff**, klein nach dem Doppelpunkt
(`feat(fahrer): Rücken biegsam machen`). Der Rumpf sagt, warum. Ist etwas nur simuliert, steht es dort.

Nur eigene Pfade stagen, nie `git add .` oder `-A`. Danach den Commit in die Kopfzeile von STATUS eintragen und als
`docs: Stand auf den Commit setzen, der ihn beschreibt` nachschieben.

**Nicht pushen.** Das bleibt Lukis Wort.
