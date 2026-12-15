# Einstieg für KI und Mensch

Lies in dieser Reihenfolge: dieses Dokument → [docs/ROADMAP.md](docs/ROADMAP.md) (Stand, nächste Schritte) →
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) → bei Bedarf [docs/TRAINER.md](docs/TRAINER.md) und [docs/DECISIONS.md](docs/DECISIONS.md).

## Worum es geht

Rollentrainer-App für genau eine Person. Wie Zwift, aber ohne andere Fahrer und mit eigenem Stil.
Der Nutzer spricht Deutsch; Oberfläche, Doku und Kommentare sind deutsch, Bezeichner im Code englisch.

## Regeln vom Nutzer

- **Design vorher abstimmen.** Bei größeren Änderungen am Aussehen erst Richtungen zeigen, dann bauen.
- **Kein Zwift-Look, keine Low-Poly-Figur.** Richtung: Arcane und Cyberpunk Edgerunners, aber flüssig (60 Bilder/s auf einem M3).
- Alles so dokumentieren, dass mitten im Projekt die KI gewechselt werden kann.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklung auf http://localhost:5199 |
| `npm run check` | Typen und Tests, vor jedem Abschluss laufen lassen |
| `npm run dist` | Mac-App nach `release/mac-arm64/Cruising.app` |

## Testen ohne Trainer

- „Ohne Trainer testen“ startet den Simulator (A/D ändert die Leistung).
- `?speed=20` an der Adresse spult Simulatorfahrten vor, mit gültigen Zeitstempeln.
- Im Entwicklungsmodus liegt `window.debug` bereit: `world`, `session`, `trainer`, `tick(dt)`.
  Beispiel: `debug.session.distance = 5000` springt auf km 5.
- Browser drosseln Fenster im Hintergrund. Niedrige Bildraten dort sagen nichts aus.

## Stolperfallen

- `navigator.bluetooth.requestDevice` muss direkt im Klick laufen, vorher kein `await`.
- Die Mac-App zum Bluetooth-Test mit `open …/Cruising.app` starten, nicht über `electron .` aus einem Terminal:
  macOS prüft sonst die Bluetooth-Erlaubnis des aufrufenden Programms und beendet die App.
- FIT erlaubt nur ganze, aufsteigende Sekunden. Darum kümmert sich `Session.record()`.
- Programme sind über feste Saaten reproduzierbar. Wer `core/programs.ts` oder `core/course.ts` ändert, ändert
  auch die Szene auf den Bildern alter Fahrten (nicht deren Daten).
- `core` darf nichts aus `ui`, `world` oder `devices` importieren.

## Ein neues Programm anlegen

1. `core/programs.ts`: Eintrag in `PROGRAMS`, Saat in `SEED`, Streckenbau in `buildPlan`.
2. `world/moods.ts`: Stimmung anlegen oder eine vorhandene zuweisen.
3. `npm run check` prüft jede Länge und Härte automatisch.
