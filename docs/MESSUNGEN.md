# Cruising — Messungen

Gemessene Zahlen mit Datum und Stand. Schätzungen tragen das Wort „geschätzt“. Wer Bildschritte, Figur oder Gelände ändert,
misst neu oder markiert die Reihe als veraltet. Ablauf: [RUNBOOK §4](./RUNBOOK.md).

## Bildrate in der Mac-App
`2026-12-15` · M3, Fenster 1873 Pixel breit gerendert, 3 s je Strecke

| Strecke | Bilder/s | längstes Bild |
|---|---|---|
| Küste | 61 | 22 ms |
| Hügelland | 61 | 20 ms |
| Passhöhe | 61 | 18 ms |
| Lichterjagd | 61 | 18 ms |

Die Anzeige begrenzt auf 60 Hz. Wie viel Luft darüber bleibt, sagt diese Reihe nicht.

## Kosten je Bild, Weg zum Ölfilter
`2026-12-15` · vor dem Umbau des Fahrers gemessen

| Stand | Zeit je Bild |
|---|---|
| Ölfilter in voller Auflösung | 68 ms |
| Filter in halber Auflösung | 21 ms |
| dazu Kantenglättung nur in der Szene, Strichrichtung in Viertelauflösung | 11,6 ms |

## Fahrer
`2026-12-15` · aus `npm test`

| | |
|---|---|
| Dreiecke | 142 848 (Grenze im Test: 150 000) |
| Formen beim Start | 0,9 s (Grenze im Test: 4 s) |
| schnellster Punkt am Oberkörper | 0,58 m/s (Grenze im Test: 0,8 m/s) |
| Ellbogenspiel im Sitzen | 16 mm |
