# Stand und nächste Schritte

Stand: 15.12.2026, Version 0.1

## Fertig und getestet (mit Simulator)

- Vier Programme: Küste (cruisen), Hügelland (Training), Passhöhe (Berg), Lichterjagd (Spiel), je drei Längen und Härten
- Physik, Boost, Tore mit Zielleistung, Serie, Punkte
- Live-Anzeige, Pause, automatische Pause, Kameras
- Auswertung, Verlauf, Absturzsicherung, FIT-Export, Bild zum Teilen
- Trainer-Anbindung gegen einen nachgebauten D100 (`tests/ftmsTrainer.test.ts`)
- Puls- und Trittfrequenzsensor (nur Codecs getestet)
- Mac-App startet, Bluetooth verfügbar, 60 Bilder/s auf dem M3

## Noch nicht geprüft

- [ ] **Echter D100.** Verbinden, Leistung, Steigung, Neuverbinden. Ergebnis in [TRAINER.md](TRAINER.md) eintragen.
- [ ] FIT-Datei wirklich bei Garmin Connect und Strava hochladen (bisher nur mit Garmins SDK geprüft)
- [ ] Speichern nach `Dokumente/Cruising` in der Mac-App (im Browser geprüft)
- [ ] Pulsgurt oder Garmin-Uhr im Sende-Modus

## Als Nächstes

1. **Stil mit dem Nutzer durchgehen.** Erste Fassung im Geist von Arcane und Edgerunners steht
   (Bilder in `docs/bilder`, Technik in `src/world/style.ts`, Farben in `src/world/moods.ts`).
   Offen ist vor allem die **Figur**: Sie besteht noch aus einfachen Körpern (`src/world/rider.ts`).
   Weitere Ideen waren: Fahrer aus Lichtpunkten, flächiges Plakat, Tusche, ganz ohne Figur.
2. Test am echten Trainer und Feinabstimmung des Widerstands

## Später

- Intervalltraining mit fester Wattzahl (ERG; `encodeTargetPower` existiert schon)
- Eigene Programme im Menü zusammenstellen
- GPX-Dateien als Höhenprofil fahren
- Direkter Strava-Upload (braucht eine API-Anmeldung durch den Nutzer)
- Automatisch mit dem zuletzt genutzten Trainer verbinden
