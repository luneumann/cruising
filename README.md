# Cruising

Persönliche Rollentrainer-App für den Mac: verbindet sich mit dem Van Rysel D100, zeigt die Leistung live, fährt Programme
durch eine gemalte 3D-Welt und exportiert für Garmin und Strava. Keine anderen Fahrer, kein Konto, kein Server.

![Küste im Abendlicht](docs/bilder/kueste.jpg)

| Hügelland (Training) | Passhöhe (Berg) | Lichterjagd (Spiel) |
|---|---|---|
| ![Hügelland](docs/bilder/huegelland.jpg) | ![Passhöhe](docs/bilder/passhoehe.jpg) | ![Lichterjagd](docs/bilder/lichterjagd.jpg) |

## Schnellstart

```bash
npm install
npm run dist
open release/mac-arm64/Cruising.app
```

Beim ersten Verbinden fragt macOS nach der Bluetooth-Erlaubnis. Ohne Trainer geht es mit „Ohne Trainer testen“.
Zum Entwickeln: `npm run dev`, dann http://localhost:5199 in **Chrome** (Safari und Firefox können kein Web Bluetooth).

## Vor der Fahrt

1. Zwift, OneLap Fit und andere Apps beenden. Der D100 erlaubt nur **eine** Bluetooth-Verbindung.
2. Kurz treten, damit der Trainer aufwacht, dann „Trainer verbinden“.
3. Unter Einstellungen Gewicht und FTP eintragen. Beides bestimmt Tempo und Spielziele.

## Tastatur

| Taste | Wirkung |
|---|---|
| `Leertaste` | Boost zünden (zündet sonst nach 6 s von selbst) |
| `↑` `↓` | schwerer / leichter treten |
| `C` | Kamera wechseln |
| `F` | Foto merken |
| `Esc` | Pause |
| `A` `D` | nur Simulator: weniger / mehr Watt |

## Export

In der Auswertung „FIT-Datei sichern“ und „Bild sichern“. Die Mac-App legt beides in `Dokumente/Cruising` ab.
Die FIT-Datei bei Garmin Connect und bei Strava **getrennt** hochladen, das Bild bei Strava an die Aktivität hängen.

## Wo was steht

| Frage | Datei |
|---|---|
| Wo steht das Projekt, was ist geprüft? | [docs/STATUS.md](docs/STATUS.md) |
| Warum ist etwas so, was wurde verworfen? | [docs/DECISIONS.md](docs/DECISIONS.md) |
| Wie hängen die Teile zusammen? | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| Was kann der Trainer? | [docs/TRAINER.md](docs/TRAINER.md) |
| Wie schnell ist das? | [docs/MESSUNGEN.md](docs/MESSUNGEN.md) |
| Testen, bauen, Fehlersuche | [docs/RUNBOOK.md](docs/RUNBOOK.md) |

[CLAUDE.md](CLAUDE.md) beschreibt die Arbeitsweise im Projekt und ist gleichzeitig der Kaltstart für eine neue Sitzung.

## Stand in einem Satz

Alle vier Programme, Look, Fahrer und Export sind gebaut und laufen in der Mac-App mit dem Simulator; am echten D100 und mit
echten Uploads ist noch nichts geprüft. Details in [STATUS](docs/STATUS.md).
