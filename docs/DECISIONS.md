# Cruising — Entscheidungen

Stand: 2026-12-15

Was entschieden wurde, warum, und was dabei verworfen wurde. **Neueste oben** — die ersten Einträge reichen fast immer.
Einträge werden nie gelöscht, nur durch neuere überholt.

Format je Eintrag: Kontext · Entscheidung · Verworfen · Folge. Kurz halten.

Was hier **nicht** hingehört: der Ist-Stand (→ [STATUS.md](./STATUS.md)), gemessene Zahlen
(→ [MESSUNGEN.md](./MESSUNGEN.md)), Abläufe (→ [RUNBOOK.md](./RUNBOOK.md)), unbewertete Einfälle
(→ [BACKLOG.md](./BACKLOG.md)).

---

## ADR-013 — Doku im selben Schema wie Lukis andere Projekte
`2026-12-15`

**Kontext.** Mitten im Projekt soll die KI gewechselt werden können. Milo, PhotoLab und FloraDex haben dafür bereits ein
erprobtes Schema.

**Entscheidung.** `CLAUDE.md` ist der Kaltstart, STATUS hält den Ist-Stand, BACKLOG den Eingang, DECISIONS die Gründe, RUNBOOK
die Abläufe, MESSUNGEN die Zahlen. Dazu `/abschluss` und `/notiz`. `AGENTS.md` verweist nur noch auf `CLAUDE.md`.

**Verworfen.** *`ROADMAP.md` behalten* — mischte Ist-Stand, offene Prüfungen und Ideen in einer Datei.

**Folge.** Wer eines der Projekte kennt, findet sich hier zurecht.

## ADR-012 — Realistischer Rennradfahrer mit biegsamem Rumpf
`2026-12-15`

**Kontext.** Die erste Figur war Luki zu comichaft: kein Helm, zu breite Schultern, unnatürliche Bewegung. Die zweite gefiel,
saß aber „sehr steif“ auf dem Rad. Der Rumpf war ein starrer Keil, Arme und Kopf nur angesteckt.

**Entscheidung.**
- **Aussehen:** 1,80 m mit normalen Maßen, Helm, Brille, Trikot mit Brustband, Radhose, Socken. Farben je Strecke in
  `moods.ts`, das Band hat die Rahmenfarbe.
- **Haltung:** auf den Bremsgriffen, Rücken rund (Becken eher aufrecht, Brustkorb flach), Kopf tief und vorn, Ellbogen um 150°,
  Knie unten rund 140°.
- **Biegsamer Rumpf** (`spine.ts`): ein einziges Netz samt Ärmeln. Seine Punkte folgen weich gewichtet Becken, Lende,
  Brustkorb, Hals, Schultern und Oberarmen.
- **Nichts schwingt im Gleichtakt** (`posture()` in `rider.ts`): Das Becken kippt zur drückenden Seite, der Brustkorb folgt mit
  Verzug, die Schultern ziehen abwechselnd. Dazu Atem, langsames Umsetzen, ab und zu ein Blick nach unten.
- **Wiegetritt** im Boost, über der Schwelle und am Berg: Das Rad kippt unter dem ruhigen Körper. Beim Rollen steht die Kurbel
  waagerecht.

**Verworfen.** *Figur zur Auswahl (Kurier, Läuferin, Lichtgestalt)* — alle drei zu comichaft, der Code ist gelöscht. *Starre
Teile mit mehr Gelenken* — sieht man an jeder Naht. *Größere Bewegungen* — wirken sofort wie ein Zeichentrick; die meisten
bleiben im Sitzen bei wenigen Grad.

**Folge.** Hände bleiben am Griff und Füße am Pedal, Ellbogen und Knie ergeben sich daraus; Tests halten das fest. Die
Schräglage in Kurven ist 1,7-fach übertrieben, sonst liest man sie von hinten nicht.

## ADR-011 — Ölgemälde mit Strichen auf den Oberflächen
`2026-12-15`

**Kontext.** Luki sah im gemalten Look aus [ADR-008](#adr-008--gemalter-look-als-dünne-schicht) weiter nur Polygone. Verglichen
wurden Ölgemälde, Anime-Zeichnung, Zeichnung in Öl und Lichtfäden (`docs/entwuerfe/stile-uebersicht.jpg`).

**Entscheidung.** Ölgemälde. Die Striche sind Teil der Landschaft und bewegen sich mit ihr: `brush.ts` malt beim Start eine
Strichtextur, `painted()`, `unlit()`, Himmel und Meer legen sie auf die Oberflächen. Gelände in Weltkoordinaten, Straße entlang
der Fahrtrichtung, Figur am Körper. Striche verschieben auch Schattengrenzen. Ihr Relief wandert im Alphakanal zum `OilPass`.

**Verworfen.** *Striche nur als Filter über dem Bild* — sie klebten wie eine Scheibe davor, die Landschaft zog dahinter vorbei.
*Die Zeichnungen* — der Fahrer stand darin stur senkrecht zum Bildschirm. *Ölfilter in voller Auflösung* — zu langsam
(→ [MESSUNGEN.md](./MESSUNGEN.md)).

**Folge.** Nie Rauschen in Bildschirmkoordinaten einbauen. Gelände und Laub sind weich schattiert statt in Facetten. Die
Tuschelinien sind nur noch halb so stark, das Druckraster ist weg.

## ADR-010 — Figuren per Code formen
`2026-12-15`

**Kontext.** Zusammengesteckte Zylinder sehen nach Low-Poly aus, und genau das ist ausgeschlossen.

**Entscheidung.** `sculpt.ts` erzeugt weich verschmolzene Körper aus Abstandsfunktionen, `figures.ts` beschreibt damit den
Fahrer.

**Verworfen.** *Fertige 3D-Modelle* — Lizenzen, ein weiteres Werkzeug, und jede Änderung hieße neu exportieren.

**Folge.** Jede Änderung am Körper ist eine Zahl im Code. Formeln müssen echte Entfernungen liefern (Steigung höchstens etwa 2),
sonst überspringt `sculpt` die Stelle.

## ADR-009 — Zwift Cog ohne Zwift-Protokoll
`2026-12-15`

**Kontext.** Am Trainer sitzt ein Zwift Cog, also ein einzelnes Ritzel. Luki will den Zwift-Click nicht bedienen müssen, der
Laptop steht beim Fahren direkt davor.

**Entscheidung.** `↑` und `↓` ändern den Widerstand in Schritten von 0,5 %.

**Verworfen.** *Click und virtuelles Schalten anbinden* — Aufwand für etwas, das zwei Pfeiltasten leisten.

**Folge.** Fühlt sich das auf dem Trainer nicht nach Schalten an, zuerst Schrittweite und Grenzen in `main.ts` und
`core/feel.ts` anpassen.

## ADR-008 — Gemalter Look als dünne Schicht
`2026-12-15` · **in Teilen überholt durch ADR-011**

**Kontext.** Vorgabe: Richtung Arcane und Cyberpunk Edgerunners, ohne die App schwerfällig zu machen.

**Entscheidung.** Die Geometrie bleibt einfach, der Stil kommt aus `world/style.ts`: harte Lichtstufen mit Pinselkanten und ein
Bildschritt für Kontur, farbige Schatten und Boost-Effekt.

**Folge.** Materialien und `InkPass` gibt es weiter, sie tragen jetzt das Ölgemälde.

## ADR-007 — Export von Hand, Strava-Anbindung später
`2026-12-15`

**Kontext.** Garmin bietet Privatpersonen keine Schnittstelle zum Hochladen. Laut Garmin-Forum reicht Garmin importierte
Fremdfahrten nicht an Strava weiter.

**Entscheidung.** Die App sichert FIT-Datei und Bild, hochgeladen wird von Hand bei beiden getrennt.

**Verworfen.** *Strava-API sofort* — braucht eine eigene API-Anmeldung und lohnt erst, wenn der Rest steht.

## ADR-006 — FIT mit Garmins SDK, Typ „Virtual Activity“, ohne GPS
`2026-12-15`

**Entscheidung.** Die Aktivität entsteht mit dem offiziellen SDK und enthält keine Positionen.

**Verworfen.** *Erfundene GPS-Punkte* — ergäben in Garmin und Strava falsche Karten.

## ADR-005 — Strecke als Graph ohne Serpentinen
`2026-12-15`

**Entscheidung.** Die Fahrtrichtung weicht nie weit von „geradeaus“ ab. Das Gelände überschneidet sich dadurch nie und lässt
sich in Streifen vor dem Fahrer bauen.

**Folge.** Endlose Welt ohne Sonderfälle. Dafür keine Kehren, und GPX-Routen später nur als Höhenprofil.

## ADR-004 — Steigung stauchen statt abschneiden
`2026-12-15`

**Kontext.** Der D100 endet bei 6 %.

**Entscheidung.** Bis 4 % echt, darüber flacher, sodass 12 % gerade 6 % ergeben.

**Verworfen.** *Hart abschneiden* — 7 % fühlten sich an wie 12 %.

## ADR-003 — Tempo rechnet die App, nicht der Trainer
`2026-12-15`

**Entscheidung.** Leistung → Tempo über ein Physikmodell. Nur so passen Berg, Abfahrt und Boost zusammen.

**Verworfen.** *Tempo des Trainers übernehmen* — stimmt am Berg nicht.

## ADR-002 — Electron, Web Bluetooth und Three.js, ohne UI-Framework
`2026-12-15`

**Entscheidung.** Electron gibt Mac-App, Dateizugriff und Web Bluetooth ohne natives Modul. Dieselbe App läuft zum Entwickeln
in Chrome.

**Verworfen.** *React für die Oberfläche* — bei wenigen Bildschirmen mehr Gewicht als Nutzen.

## ADR-001 — Selbst bauen statt forken
`2026-12-15`

**Kontext.** Geprüft wurden [GlobeRide](https://github.com/masonwyatt23/globeride) (MIT, Cesium-Globus, braucht Online-Kacheln),
[CrankHog](https://github.com/raytfitzgerald/CrankHog) (MIT, Dashboard mit Cloud und KI) und
[Auuki](https://github.com/dvmarinoff/Auuki) (AGPL, strukturiertes Training ohne 3D).

**Entscheidung.** Selbst bauen. Das Schwierige ist die Welt, und keines der Projekte liefert eine eigene, ruhige.

**Folge.** CrankHog und GlobeRide bleiben Nachschlagewerke (MIT, mit Quellenangabe übernehmbar). Aus Auuki **keinen Code
kopieren**.
