# Cruising — Runbook

Abläufe und Fehlersuche. Kein Ist-Stand (→ [STATUS.md](./STATUS.md)), keine Begründungen (→ [DECISIONS.md](./DECISIONS.md)).

## 1 — Ohne Trainer testen

`npm run dev`, dann im Menü „Ohne Trainer testen“. `A` und `D` ändern die Leistung in Schritten von 10 Watt.
`http://localhost:5199/?speed=20` spult Simulatorfahrten vor, mit gültigen Zeitstempeln.

Im Entwicklungsmodus liegt `window.debug` bereit: `world`, `session`, `trainer`, `tick(dt)`.

```js
debug.session.distance = 5000   // springt auf km 5
```

## 2 — Mac-App bauen

Zuerst prüfen, ob die App läuft; sie würde sonst überschrieben.

```bash
pgrep -fl "Cruising.app"
npm run dist
open release/mac-arm64/Cruising.app
```

## 3 — Bilder der Szene machen

Im Menü das Programm anklicken, dann in der Browser-Konsole. Der letzte Wert von `capture` ist `[zurück, hoch, seitlich, Blickpunkt vor]` in Metern, gemessen am Fahrer.

```js
const state = { distance: 3000, speed: 9, cadence: 85, effort: 0.7, boost: false }
for (let i = 0; i < 150; i++) debug.world.render(state, 1 / 60)      // Haltung einpendeln lassen
const bild = debug.world.capture(state, 1600, 1000, [0, 1.15, -2.9, 0.15])
Object.assign(document.createElement('a'), { href: bild.toDataURL('image/jpeg', 0.9), download: 'szene.jpg' }).click()
```

Nützliche Blickwinkel: `[0, 1.15, -2.9, .15]` Seite, `[2.7, 1.5, .2, .2]` hinten, `[-2.2, 1.3, -1.5, 0]` vorn.
Nach Änderungen am Look die vier Bilder in `docs/bilder` erneuern.

## 4 — Bildrate messen

Nur in der Mac-App und im Vordergrund, sonst drosselt das System. Eigene Instanz mit eigenem Profil, damit eine laufende App
unberührt bleibt:

```bash
open -n release/mac-arm64/Cruising.app --args --remote-debugging-port=9333 --user-data-dir=/tmp/cruising-messung
```

In Chrome `chrome://inspect` öffnen, `localhost:9333` eintragen, in der Konsole 3 Sekunden lang `requestAnimationFrame` zählen.

## 5 — Erste Fahrt am echten D100

1. Zwift, OneLap Fit und das Handy trennen. Der Trainer erlaubt nur eine Verbindung.
2. Kurz treten, „Trainer verbinden“, Gerät wählen.
3. Prüfen: Leistung kommt jede Sekunde. `↑` und `↓` verändern den Widerstand spürbar. Am Berg wird es schwerer.
4. Boost zünden: Der Widerstand lässt nach.
5. Trainer kurz vom Strom nehmen: Die App zeigt einen Hinweis und verbindet sich von selbst wieder.
6. Auffälliges mit Datum in [TRAINER.md](./TRAINER.md) eintragen.

## 6 — Ein neues Programm anlegen

1. `core/programs.ts`: Eintrag in `PROGRAMS`, Saat in `SEED`, Streckenbau in `buildPlan`.
2. `world/moods.ts`: Stimmung anlegen oder eine vorhandene zuweisen.
3. `npm run check` prüft jede Länge und Härte automatisch.

## 7 — Wenn etwas nicht geht

| Symptom | Ursache |
|---|---|
| Trainer taucht nicht in der Liste auf | schläft (kurz treten) oder ist mit einer anderen App verbunden |
| App beendet sich beim Verbinden | aus dem Terminal über `electron .` gestartet; mit `open` starten |
| Trittfrequenz fehlt | gewollt: Der D100 meldet fast konstant 30. Eigener Sensor möglich |
| Widerstand steigt am steilen Berg kaum noch | gewollt: Der D100 endet bei 6 %, siehe ADR-004 |
| Bild ruckelt im Browser | Fenster im Hintergrund; in der Mac-App messen |
| Teile des Fahrers fehlen nach einer Änderung | Formel in `figures.ts` liefert keine echte Entfernung |
