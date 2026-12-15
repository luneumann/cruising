# Van Rysel D100: was wir wissen

Baugleich mit dem Magene T110. Stand Dezember 2026, aus Tests und Herstellerseiten.
**Noch nicht am eigenen Gerät nachgemessen** – bitte hier ergänzen, sobald das passiert ist.

| Eigenschaft | Wert | Folge für die App |
|---|---|---|
| Protokoll | Bluetooth FTMS | Dienst `0x1826` |
| Verbindungen | **nur eine gleichzeitig** | Zwift, OneLap und Handy vorher trennen |
| Steigung | max. 6 % | `core/feel.ts` staucht: bis 4 % echt, darüber flacher (12 % → 6 %) |
| Leistung | max. 600 W, darüber flache Linie | Sprintziele bleiben weit darunter |
| Genauigkeit | ±5 % laut Hersteller, im Test um 3 % | Zielbereiche im Spiel sind breit |
| Trittfrequenz | unbrauchbar, meldet fast konstant ~30 | wird ignoriert; eigener Sensor möglich |
| Trägheit | Leistung kommt 1×/s, Nachlauf 5–10 s nach Pedalstopp | Spielregeln rechnen mit 3-s-Mittel |
| Kalibrierung | alle 2 Wochen nach 10 min Einrollen | geht nur in der App OneLap Fit |
| Zwift Cog | **hat der Nutzer.** Ein einzelnes Ritzel, virtuelles Schalten nur über Zwift-Protokoll | ↑/↓ ändert den Widerstand, siehe [ADR-009](DECISIONS.md) |

## FTMS in Kürze

- `0x2AD2` Indoor Bike Data (notify): Flags + Felder. Bit 0 ist **invertiert**: 0 = Tempo vorhanden.
- `0x2AD9` Control Point (write + indicate). Antwort: `[0x80, Befehl, Ergebnis]`, Ergebnis 1 = ok.
  - `0x00` Kontrolle anfordern (immer zuerst), `0x07` Start, `0x08 01` Stopp, `0x01` Reset
  - `0x05` Zielleistung (sint16 W) = ERG
  - `0x11` Simulation: Wind (sint16, 0,001 m/s), Steigung (sint16, 0,01 %), Crr (uint8, 0,0001), cw (uint8, 0,01 kg/m)
- Immer nur ein Befehl gleichzeitig, auf die Antwort warten. Macht `devices/ftmsTrainer.ts`.

## Quellen

- [DC Rainmaker, Test Februar 2025](https://dcrainmaker.com/2025/02/decathlon-van-rysel-d100-smart-trainer-review.html)
- [BikeRadar, Test](https://www.bikeradar.com/van-rysel-d100-home-trainer-with-zwift-cog-and-click-review)
- [Decathlon Support](https://support.decathlon.co.uk/van-rysel-d100)
- [the5krunner, Magene T110](https://the5krunner.com/specs/magene/t110/)
