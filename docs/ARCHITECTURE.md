# Architektur

```
 D100 ──Bluetooth FTMS──┐
 Pulsgurt / Uhr ────────┤  src/devices   Geräte → einheitliche Messwerte
 Simulator (Tastatur) ──┘       │
                                ▼
                          src/session.ts   eine Fahrt: Takt, Physik, Boost, Aufzeichnung
                          │     │     │
             src/core ◄───┘     │     └───► src/world   Three.js-Szene
             reine Logik        ▼
                             src/ui        Menü, Anzeige, Auswertung
                                │
                             src/platform.ts ──► electron/   Dateien, Gerätewahl, Wachhalten
```

## Schichten

| Ordner | Aufgabe | Darf importieren |
|---|---|---|
| `src/core` | Protokoll-Codecs, Strecke, Physik, Programme, Spielregeln, Statistik, FIT. Kein DOM, kein Three.js, kein Bluetooth. Vollständig in Node testbar. | nur `core` |
| `src/devices` | Web-Bluetooth-Geräte und der Simulator. Beide Trainer erfüllen dasselbe Interface `Trainer`. | `core` |
| `src/world` | Alles Sichtbare in 3D. Liest den Zustand einer Fahrt, ändert ihn nie. | `core` |
| `src/ui` | HTML/CSS-Oberfläche ohne Framework. | `core` |
| `src/session.ts` | Verbindet Trainer, Strecke, Physik, Boost und Recorder. | `core`, `devices` |
| `src/main.ts` | Verdrahtet alles und hält den aktuellen Bildschirm. | alles |
| `electron/` | Fenster, Gerätewahl, Dateien speichern. Kein Build-Schritt, reines CommonJS. | – |

## Datenfluss während der Fahrt

1. Der Trainer meldet etwa einmal pro Sekunde seine Leistung.
2. `Session.update(dt)` läuft in jedem Bild: Leistung + Steigung → Tempo (`core/physics.ts`) → Position.
   Das Tempo des Trainers wird **nicht** benutzt, weil es am echten Berg nicht stimmt.
3. Einmal pro Sekunde geht die *gefühlte* Steigung an den Trainer (`core/feel.ts`):
   Streckensteigung → Boost-Abzug → manuelle Anpassung → Stauchung auf das Limit des D100.
4. Einmal pro Sekunde schreibt der Recorder einen Messpunkt, alle 15 Punkte landet er als Sicherung in IndexedDB.
5. Am Ende: Auswertung, FIT-Datei (`core/fit.ts`) und Bild (`ui/shareImage.ts`).

## Weltaufbau

Die Strecke ist ein Graph: Position `s` (Meter) → `x`, `z`, Höhe, Steigung. Die Fahrtrichtung
weicht nie mehr als ~50° von „geradeaus“ ab. Dadurch überschneidet sich das Gelände nie und lässt
sich in Streifen (`world/terrain.ts`, 100 m lang) vor dem Fahrer bauen und hinter ihm wegwerfen.
Echte Serpentinen gehen damit nicht, siehe [ADR-005](DECISIONS.md).

Jedes Programm hat eine **Stimmung** (`world/moods.ts`): Farben, Licht, Nebel, Geländeform, Bewuchs.

Der Fahrer: `world/body.ts` (Maße) → `world/figures.ts` (Formen) → `world/spine.ts` (biegsamer Rumpf) → `world/rider.ts` (Rad und Bewegung).

Der Look ist ein Ölgemälde: `world/brush.ts` erzeugt die Strichtextur, `world/style.ts` legt sie mit `painted()` und `unlit()` auf
alle Oberflächen, `world/oil.ts` zieht das Bild zu Farbflecken zusammen. Reihenfolge: Szene → zarte Kontur (`InkPass`) → Öl (`OilPass`)
→ Bloom → Ausgabe. Der Alphakanal der Szene trägt das Strichrelief; Alpha 1 heißt „keine Striche“. Begründung: [ADR-011](DECISIONS.md).
Neue Objekte bekommen deshalb `painted({ color })` statt eines Three.js-Standardmaterials.
