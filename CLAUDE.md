# Cruising — CLAUDE.md

## Kaltstart

Drei Dinge: **diese Datei**, **`git log -1`**, **[docs/STATUS.md](docs/STATUS.md)**. Stimmt der Commit in STATUS mit
`HEAD` oder seinem Vorgänger überein, bist du orientiert. Alles andere wird erst geholt, wenn eine konkrete Frage danach
verlangt — welche Frage in welche Datei führt, steht unten. Der Projektstand gehört ins Repo, nicht ins Memory einer KI:
Mitten im Projekt muss das Werkzeug gewechselt werden können.

## Was Cruising ist

Rollentrainer-App für genau eine Person und genau einen Trainer, den Van Rysel D100. Mac-App (Electron), eigene 3D-Welt,
vier Programme: cruisen, Training, Berg, Spiel. Live-Leistung, Boost, Export für Garmin und Strava mit Szenenbild.
Kein Konto, kein Server.

Luki spricht Deutsch. Oberfläche, Doku und Kommentare sind deutsch, Bezeichner im Code englisch.

## Nicht verhandelbar

- **Keine anderen Fahrer, kein Zwift-Look, keine Low-Poly-Figur.**
- **Stil ist das Ölgemälde** ([ADR-011](docs/DECISIONS.md)). Pinselstriche sitzen auf den Oberflächen und bewegen sich mit
  der Landschaft. Nie Rauschen in Bildschirmkoordinaten.
- **Der Fahrer ist ein realistischer Rennradfahrer** mit Helm, nichts Comichaftes, nichts Steifes
  ([ADR-012](docs/DECISIONS.md)).
- **Design vorher abstimmen.** Bei größeren Änderungen am Aussehen erst Richtungen zeigen, dann bauen.
- **60 Bilder/s auf einem M3.** Stil darf die App nicht schwerfällig machen.
- **Aus Auuki keinen Code übernehmen** (AGPL).

## Struktur

```
src/core/        reine Logik: Protokoll, Strecke, Physik, Programme, Spiel, FIT. Ohne DOM, in Node testbar
src/devices/     Web-Bluetooth-Geräte und Simulator, beide hinter dem Interface `Trainer`
src/session.ts   eine Fahrt: Takt, Physik, Boost, Aufzeichnung
src/world/       alles Sichtbare in 3D
  world.ts         Szene, Kamera, Bildschritte, adaptive Auflösung
  brush.ts         Strichtextur, einmal beim Start gemalt
  style.ts         Materialien `painted()` und `unlit()`, Kontur
  oil.ts           Ölfilter über dem fertigen Bild
  moods.ts         Farben, Licht und Trikot je Programm
  terrain.ts, sky.ts, markers.ts   Gelände, Himmel und Meer, Kilometersteine und Tore
  sculpt.ts        formt Körper aus Abstandsfunktionen
  body.ts          Körpermaße
  figures.ts       Formen des Fahrers: Rumpf, Helm, Trikot, Arme, Beine
  joint.ts         zwei Glieder zwischen zwei Punkten (Knie, Ellbogen)
  spine.ts         biegsamer Rumpf
  rider.ts         Rad und Bewegungsablauf
src/ui/          HTML/CSS-Oberfläche ohne Framework
src/main.ts      verdrahtet alles
electron/        Fenster, Gerätewahl, Dateien speichern
tests/           Vitest
```

Schichten und Datenfluss: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). `core` darf nichts aus `ui`, `world` oder
`devices` importieren.

## Befehle

```bash
npm run dev      # Entwicklung auf http://localhost:5199 (Chrome)
npm run check    # Typen und Tests, vor jedem Commit
npm run dist     # Mac-App nach release/mac-arm64/Cruising.app
```

## Arbeitsweise

**Eine Iteration:** Triage aus [docs/BACKLOG.md](docs/BACKLOG.md) → Plan bei allem, was Trainersteuerung, Aufzeichnung oder
den Look anfasst → bauen → prüfen → `/abschluss`. Wenn der Plan länger wäre als die Änderung, überspring den Plan.

**Kommandos:** `/notiz "…"` hängt einen Einfall an BACKLOG, sonst nichts. `/abschluss` prüft, schreibt STATUS, DECISIONS und
MESSUNGEN fort, räumt die BACKLOG-Zeile weg und committet. Gepusht wird nur auf Zuruf.

**Git:** Conventional Commits mit deutschem Betreff. Nur eigene Pfade stagen, nie `git add .` oder `-A`.

### Simuliert ist nicht geprüft

Grüne Tests und der Simulator sagen nichts über den echten D100. In STATUS steht deshalb je Bereich, was gilt:

- **geprüft** — am echten Gerät oder im echten Dienst gesehen, beim Aussehen am Bild.
- **simuliert** — Tests oder Simulator sind grün, das Gerät fehlt noch.

„Sollte funktionieren“ ist kein Zustand. Was nur Luki prüfen kann (treten, hochladen, Bewegung beurteilen), wird ihm als
Handgriff genannt statt weggelassen. Zahlen werden gemessen und stehen mit Datum in
[docs/MESSUNGEN.md](docs/MESSUNGEN.md); muss geschätzt werden, steht das Wort „geschätzt“ dabei.

**Regeln, die nicht mehr stimmen, werden geändert, nicht umgangen.**

## Fallen, die Zeit kosten

- **`navigator.bluetooth.requestDevice` muss direkt im Klick laufen**, vorher kein `await`.
- **Die Mac-App zum Bluetooth-Test mit `open` starten, nicht über `electron .`.** macOS prüft sonst die Bluetooth-Erlaubnis
  des aufrufenden Terminals und beendet die App.
- **Läuft die App gerade, nicht neu bauen.** `npm run dist` überschreibt sie mitten in der Fahrt.
- **FIT erlaubt nur ganze, aufsteigende Sekunden.** Darum kümmert sich `Session.record()`.
- **Programme sind über feste Saaten reproduzierbar.** Wer `core/programs.ts` oder `core/course.ts` ändert, ändert auch die
  Szene auf den Bildern alter Fahrten, nicht deren Daten.
- **Formeln in `figures.ts` müssen echte Entfernungen liefern** (Steigung höchstens etwa 2), sonst überspringt `sculpt`
  Stellen, und es fehlen Teile ohne Fehlermeldung.
- **Neue Objekte bekommen `painted({ color })`** statt eines Three.js-Standardmaterials, sonst fehlen die Striche.
- **Browser drosseln Fenster im Hintergrund.** Niedrige Bildraten dort sagen nichts aus.

## Welche Frage → welche Datei

| Frage | Datei |
|---|---|
| Wo steht das Projekt, was ist geprüft? | [docs/STATUS.md](docs/STATUS.md) — **Ist-Stand** |
| Warum ist etwas so, was wurde verworfen? | [docs/DECISIONS.md](docs/DECISIONS.md) — neueste oben |
| Wie hängen die Teile zusammen? | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Was kann der D100, wie spricht er? | [docs/TRAINER.md](docs/TRAINER.md) |
| Wie schnell ist das? | [docs/MESSUNGEN.md](docs/MESSUNGEN.md) |
| Wie teste, baue, fotografiere ich? Wie entsteht ein neues Programm? | [docs/RUNBOOK.md](docs/RUNBOOK.md) |
| Mir ist etwas eingefallen | [docs/BACKLOG.md](docs/BACKLOG.md) — via `/notiz` |

Bei Widerspruch zwischen Doku und Code gilt der Code, und die Doku wird in derselben Iteration korrigiert. Bei Widerspruch
zwischen Doku und Trainer gilt der Trainer.
