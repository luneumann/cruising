# Cruising

Persönliche Rollentrainer-App für den Mac: verbindet sich mit dem Van Rysel D100, zeigt Leistung live,
fährt Programme durch eine eigene 3D-Welt und exportiert für Garmin und Strava. Keine anderen Fahrer, kein Konto, kein Server.

## Starten

```bash
npm install
npm run dist
open release/mac-arm64/Cruising.app
```

Beim ersten Verbinden fragt macOS nach der Bluetooth-Erlaubnis.

Zum Entwickeln: `npm run dev`, dann http://localhost:5199 in **Chrome** öffnen (Safari und Firefox können kein Web Bluetooth).

## Vor der Fahrt

1. Zwift, OneLap Fit und andere Apps beenden. Der D100 erlaubt nur **eine** Bluetooth-Verbindung.
2. Kurz treten, damit der Trainer aufwacht, dann „Trainer verbinden“.
3. Unter Einstellungen Gewicht und FTP eintragen. Beides bestimmt Tempo und Spielziele.

## Bedienung

| Taste | Wirkung |
|---|---|
| Leertaste | Boost zünden (zündet sonst nach 6 s von selbst) |
| ↑ ↓ | schwerer / leichter treten |
| C | Kamera wechseln |
| F | Foto merken |
| Esc | Pause |
| A D | nur Simulator: weniger / mehr Watt |

## Export

In der Auswertung „FIT-Datei sichern“ und „Bild sichern“. Die Mac-App legt beides in `Dokumente/Cruising` ab.
Die FIT-Datei bei Garmin Connect und bei Strava **getrennt** hochladen, das Bild bei Strava an die Aktivität hängen.

## Für die Weiterarbeit

[AGENTS.md](AGENTS.md) lesen, dann [docs/ROADMAP.md](docs/ROADMAP.md).
