import { Decoder, Stream } from '@garmin/fitsdk'
import { describe, expect, it } from 'vitest'
import { compressGrade, trainerGrade } from '../src/core/feel'
import { rideToFit } from '../src/core/fit'
import { encodeSimulation, encodeTargetPower, parseBikeData, parseControlResponse } from '../src/core/ftms'
import { GameState } from '../src/core/game'
import { powerForSpeed, stepSpeed } from '../src/core/physics'
import { buildPlan, PROGRAMS, type Length, type Level } from '../src/core/programs'
import { normalizedPower, rideStats, type Ride, type Sample } from '../src/core/recorder'
import { CadenceDecoder, parseHeartRate } from '../src/core/sensors'

const view = (...bytes: number[]) => new DataView(new Uint8Array(bytes).buffer)

describe('FTMS', () => {
  it('liest Tempo, Kadenz und Leistung', () => {
    // Flags: Kadenz (Bit 2) + Leistung (Bit 6)
    expect(parseBikeData(view(0x44, 0x00, 0xc4, 0x09, 0xb4, 0x00, 0xfa, 0x00)))
      .toEqual({ speedKmh: 25, cadence: 90, power: 250 })
  })
  it('überspringt Felder vor der Leistung und beachtet das invertierte Bit 0', () => {
    // More Data (kein Tempo), Distanz (3 Byte), Widerstand (2 Byte), Leistung
    expect(parseBikeData(view(0x71, 0x00, 1, 2, 3, 9, 9, 0xc8, 0x00))).toEqual({ power: 200 })
  })
  it('bricht bei abgeschnittenen Paketen nicht ab', () => {
    expect(parseBikeData(view(0x44, 0x00, 0xc4, 0x09))).toEqual({ speedKmh: 25 })
    expect(parseBikeData(view())).toEqual({})
  })
  it('kodiert Steigung und Zielleistung', () => {
    expect([...encodeSimulation({ gradePercent: -1.5, crr: 0.004, cw: 0.19 })]).toEqual([0x11, 0, 0, 0x6a, 0xff, 40, 19])
    expect([...encodeTargetPower(250)]).toEqual([0x05, 0xfa, 0x00])
  })
  it('versteht die Bestätigung', () => {
    expect(parseControlResponse(view(0x80, 0x11, 0x01))).toEqual({ op: 0x11, ok: true, code: 1 })
    expect(parseControlResponse(view(0x80, 0x00, 0x05))?.ok).toBe(false)
  })
})

describe('Sensoren', () => {
  it('liest Puls in 8 und 16 Bit', () => {
    expect(parseHeartRate(view(0, 142))).toBe(142)
    expect(parseHeartRate(view(1, 142, 0))).toBe(142)
  })
  it('berechnet die Trittfrequenz auch beim Zählerüberlauf', () => {
    const d = new CadenceDecoder()
    d.push(view(2, 0xff, 0xff, 0x00, 0xfe))
    // +1 Umdrehung in 683 Ticks ≈ 90 rpm
    expect(d.push(view(2, 0x00, 0x00, 0xab, 0x00))).toBeCloseTo(89.96, 1)
  })
})

describe('Physik und Gefühl', () => {
  const setup = { riderKg: 75, bikeKg: 9 }
  const settle = (power: number, grade: number, assist = 0) => {
    let v = 5
    for (let i = 0; i < 20000; i++) v = stepSpeed(v, power, grade, setup, 0.05, assist)
    return v * 3.6
  }
  it('liefert realistische Geschwindigkeiten', () => {
    expect(settle(200, 0)).toBeGreaterThan(31)
    expect(settle(200, 0)).toBeLessThan(36)
    expect(settle(250, 8)).toBeGreaterThan(11)
    expect(settle(250, 8)).toBeLessThan(14)
  })
  it('ist mit der Umkehrung konsistent', () => {
    expect(powerForSpeed(settle(220, 3) / 3.6, 3, setup)).toBeCloseTo(220, 0)
  })
  it('bleibt im Bereich des D100 und hält Unterschiede spürbar', () => {
    expect(compressGrade(3)).toBe(3)
    expect(compressGrade(12)).toBe(6)
    expect(compressGrade(25)).toBe(6)
    expect(compressGrade(9)).toBeGreaterThan(compressGrade(7))
  })
  it('macht es im Boost leichter', () => {
    expect(trainerGrade(5, true, 0)).toBeLessThan(trainerGrade(5, false, 0))
  })
})

describe('Programme', () => {
  const all = PROGRAMS.flatMap((p) => (['kurz', 'mittel', 'lang'] as Length[])
    .flatMap((l) => (['locker', 'mittel', 'hart'] as Level[]).map((v) => [p, l, v] as const)))
  it.each(all)('$0.name $1 $2 ist fahrbar', (program, length, level) => {
    const { course, pads, gates } = buildPlan(program, length, level)
    expect(course.length).toBeCloseTo(program.km[length] * 1000, 3)
    expect(course.maxGrade).toBeLessThan(14)
    for (const s of [...pads, ...gates.map((g) => g.s)]) {
      expect(s).toBeGreaterThan(0)
      expect(s).toBeLessThan(course.length)
    }
  })
  it('hält die Küste auf Meereshöhe', () => {
    const { course } = buildPlan(PROGRAMS[0], 'lang', 'hart')
    expect(course.minElevation).toBeGreaterThan(-2)
    expect(course.maxElevation).toBeLessThan(9)
  })
})

describe('Spielregeln', () => {
  it('belohnt Treffer, bricht die Serie bei Fehlern und zündet den Boost selbst', () => {
    const gates = [10, 20, 30, 40].map((s) => ({ s, target: 1 }))
    const g = new GameState(gates, [], 200)
    for (const s of [10, 20, 30]) expect(g.update(s, 205, 0.1).gates[0].hit).toBe(true)
    expect(g.boostReady).toBe(true)
    expect(g.score).toBe(100 + 200 + 200)
    expect(g.update(35, 200, 6).boostStarted).toBe(true)
    expect(g.boostActive).toBe(true)
    expect(g.update(40, 120, 0.1).gates[0].hit).toBe(false)
    expect(g.streak).toBe(0)
  })
  it('startet den Boost auf dem Feld genau einmal', () => {
    const g = new GameState([], [50], 200)
    expect(g.update(51, 200, 0.1).boostStarted).toBe(true)
    expect(g.update(52, 200, 0.1).boostStarted).toBe(false)
  })
})

describe('Auswertung und FIT', () => {
  const start = Date.UTC(2026, 11, 15, 17, 0, 0)
  const samples: Sample[] = Array.from({ length: 120 }, (_, i) => ({
    // 60 s Pause nach der Hälfte
    at: start + (i + (i >= 60 ? 60 : 0)) * 1000, t: i, distance: i * 8, speed: 8, power: 200,
    elevation: 100 + i * 0.1, grade: 1.2, heartRate: 140,
  }))
  const ride: Ride = {
    id: 'x', programId: 'hills', length: 'kurz', level: 'mittel', startedAt: start, endedAt: samples.at(-1)!.at,
    finished: true, simulated: false, ftp: 220, samples, photos: [], pauses: [{ from: start + 59_000, to: start + 120_000 }],
  }
  it('berechnet Kennzahlen', () => {
    const s = rideStats(samples)
    expect(s.avgPower).toBe(200)
    expect(s.ascent).toBeCloseTo(11.9)
    expect(s.kilojoules).toBe(24)
    expect(normalizedPower(samples.map((x) => x.power))).toBeCloseTo(200)
  })
  it('erzeugt eine Datei, die Garmins eigener Decoder fehlerfrei liest', () => {
    const decoder = new Decoder(Stream.fromByteArray([...rideToFit(ride)]))
    expect(decoder.isFIT()).toBe(true)
    expect(decoder.checkIntegrity()).toBe(true)
    const { messages, errors } = decoder.read()
    expect(errors).toEqual([])
    expect(messages.recordMesgs).toHaveLength(120)
    expect(messages.recordMesgs![10]).toMatchObject({ power: 200, heartRate: 140, distance: 80 })
    expect(messages.recordMesgs![0].enhancedAltitude).toBeCloseTo(100, 0)
    const session = messages.sessionMesgs![0]
    expect(session).toMatchObject({ sport: 'cycling', subSport: 'virtualActivity', avgPower: 200, totalTimerTime: 119, totalElapsedTime: 179 })
    expect(messages.eventMesgs!.map((e) => e.eventType)).toEqual(['start', 'stopAll', 'start', 'stopAll'])
  })
})
