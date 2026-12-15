# Cruising — Projektstand

Stand: 2026-12-15 · Commit `428c365` · Version 0.1.0

> **Quelle der Wahrheit für den Ist-Stand.** Prüfe zuerst mit `git log -2`, ob der Commit oben noch der letzte inhaltliche
> ist. Wenn nicht, sind spätere Änderungen hier nicht eingearbeitet — dann den Stand aus dem Code lesen und diesen Kopf
> korrigieren, statt ihn fortzuschreiben.
>
> Hier steht, **was ist**. Warum: [DECISIONS.md](./DECISIONS.md). Zahlen: [MESSUNGEN.md](./MESSUNGEN.md). Abläufe:
> [RUNBOOK.md](./RUNBOOK.md). Unbewertetes: [BACKLOG.md](./BACKLOG.md). Erledigte Punkte werden gelöscht, nicht
> durchgestrichen.

## Kurzfassung

Die App ist vollständig bedienbar: verbinden, Programm wählen, fahren, auswerten, exportieren. Gefahren wurde bisher nur mit
dem Simulator. **Am echten D100 ist noch nichts geprüft.** `npm run check` ist grün (73 Tests).

| Bereich | Zustand |
|---|---|
| Vier Programme, je drei Längen und Härten | **simuliert** — Küste, Hügelland, Passhöhe, Lichterjagd |
| Physik, Boost, Tore, Serie, Punkte | **simuliert** |
| Trainer verbinden und steuern (FTMS) | **simuliert** — gegen einen nachgebauten D100 in `tests/ftmsTrainer.test.ts` |
| Puls- und Trittfrequenzsensor | **simuliert** — nur die Codecs getestet |
| Auswertung, Verlauf, Absturzsicherung | **simuliert** |
| FIT-Export | **simuliert** — mit Garmins SDK gelesen, nie hochgeladen |
| Speichern nach `Dokumente/Cruising` | **simuliert** — nur der Weg im Browser ausprobiert |
| Look: Ölgemälde | **geprüft** — an Bildern aller Strecken, von Luki bestätigt |
| Fahrer: Aussehen | **geprüft** — von Luki als „viel besser“ bewertet |
| Fahrer: Haltung und Bewegung | Einzelbilder und Messwerte angesehen; Lukis Urteil am laufenden Bild fehlt |
| Mac-App | **geprüft** — startet, rund 60 Bilder/s auf allen Strecken |

## Was als Nächstes ansteht

1. **Erste Fahrt am echten D100.** Verbinden, Leistung, Steigung, Boost, Verbindung trennen und wiederfinden. Ablauf in
   [RUNBOOK §5](./RUNBOOK.md), Ergebnis in [TRAINER.md](./TRAINER.md). Danach Widerstand in `core/feel.ts` nachstellen.
2. **Export einmal echt durchspielen.** FIT-Datei und Bild aus der Mac-App sichern, bei Garmin Connect und Strava hochladen,
   Werte vergleichen.
3. **Haltung und Bewegung des Fahrers beim Fahren beurteilen.** Zu viel oder zu wenig lässt sich in `posture()` in
   `src/world/rider.ts` nachstellen.
4. **Pulsgurt oder Garmin-Uhr im Sende-Modus** verbinden.

## Angefangen

Nichts. Keine halbfertige Baustelle im Arbeitsverzeichnis.

## Bekannte Risiken

- **Der D100 könnte sich anders verhalten als beschrieben.** [TRAINER.md](./TRAINER.md) stammt aus Tests und
  Herstellerseiten, nicht aus eigenen Messungen.
- **Garmin oder Strava könnten die FIT-Datei ablehnen** oder als anderen Aktivitätstyp führen.
- **Die App ist nicht notarisiert.** Auf diesem Mac startet sie, auf einem anderen würde macOS warnen.
