# Entscheidungen

Neue Einträge unten anhängen. Alte nicht löschen, sondern als überholt markieren.

### 1. Selbst bauen statt forken (15.12.2026)
Geprüft: [GlobeRide](https://github.com/masonwyatt23/globeride) (MIT, ~100.000 Zeilen, Cesium-Globus, braucht Online-Kacheln),
[CrankHog](https://github.com/raytfitzgerald/CrankHog) (MIT, Trainings-Dashboard mit Cloud und KI),
[Auuki](https://github.com/dvmarinoff/Auuki) (AGPL, strukturiertes Training ohne 3D).
Keines liefert eine eigene, ruhige 3D-Welt. Das eigentlich Schwierige für uns ist die Welt, der
Bluetooth-Teil ist klein. CrankHog und GlobeRide bleiben gute Nachschlagewerke (MIT, mit Quellenangabe übernehmbar).
Aus Auuki **keinen Code kopieren** (AGPL).

### 2. Electron + Web Bluetooth + Three.js, ohne UI-Framework
Electron gibt uns Mac-App, Dateizugriff und Web Bluetooth ohne natives Modul. Dieselbe App läuft
zum Entwickeln in Chrome. Die Oberfläche hat wenige Bildschirme, React brächte mehr Gewicht als Nutzen.

### 3. Tempo rechnet die App, nicht der Trainer
Leistung → Tempo über ein Physikmodell. Nur so passen Berg, Abfahrt und Boost zusammen.

### 4. Steigung stauchen statt abschneiden
Der D100 endet bei 6 %. Bei hartem Abschneiden fühlt sich 7 % wie 12 % an. Mit Stauchung bleibt jeder Unterschied spürbar.

### 5. Strecke als Graph ohne Serpentinen
Macht endlose Welt einfach und fehlerfrei. Preis: keine Kehren und GPX-Routen später nur als Höhenprofil.

### 6. FIT mit dem offiziellen Garmin-SDK, Typ „Virtual Activity“, ohne GPS
Erfundene GPS-Punkte würden in Garmin und Strava falsche Karten erzeugen.

### 7. Export von Hand, Strava-Anbindung später
Garmin bietet Privatpersonen keine Upload-Schnittstelle. Strava ginge per API, braucht aber eine eigene
API-Anmeldung des Nutzers. Laut Garmin-Forum reicht Garmin importierte Fremdfahrten nicht an Strava weiter,
deshalb die FIT-Datei bei beiden getrennt hochladen.

### 8. Gemalter Look als dünne Schicht (15.12.2026)
Vorgabe des Nutzers: Richtung Arcane und Cyberpunk Edgerunners, ohne die App schwerfällig zu machen.
Die Geometrie bleibt einfach, der Stil kommt aus `world/style.ts`:
drei harte Lichtstufen mit Pinselkanten (`painted()`) und ein Bildschritt für Tuschekontur, farbige Schatten,
Druckraster und Boost-Effekt (`InkPass`). Kosten auf dem M3: rund 3–4 ms pro Bild, die App hält 60 Bilder/s.
Endgültig ist der Stil noch nicht, der Nutzer will ihn später mit uns durchgehen.

### 9. Zwift Cog ohne Zwift-Protokoll (15.12.2026)
Der Nutzer hat die Version mit Zwift Cog (ein einzelnes Ritzel), will den Zwift-Click aber nicht bedienen müssen.
Der Laptop steht beim Fahren direkt vor ihm: ↑ und ↓ ändern den Widerstand in Schritten von 0,5 %, das reicht.
Wir binden weder den Click noch Zwifts virtuelles Schalten an. Falls sich das auf dem Trainer nicht nach
Schalten anfühlt, zuerst Schrittweite und Grenzen in `main.ts` (Tastatur) und `core/feel.ts` anpassen.
