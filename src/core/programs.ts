import { Course, type Segment } from './course'
import { rng } from './random'

export type ProgramId = 'cruise' | 'hills' | 'pass' | 'chase'
export type Length = 'kurz' | 'mittel' | 'lang'
export type Level = 'locker' | 'mittel' | 'hart'
export type MoodId = 'coast' | 'meadow' | 'alpine' | 'night'

/** Lichttor im Spiel: Wer beim Durchfahren die Zielleistung trifft, punktet. */
export interface Gate {
  s: number
  /** Ziel als Anteil der FTP */
  target: number
}

export interface Plan {
  program: Program
  length: Length
  level: Level
  course: Course
  gates: Gate[]
  /** Boost-Felder auf der Straße, Position in Metern */
  pads: number[]
}

export interface Program {
  id: ProgramId
  name: string
  summary: string
  mood: MoodId
  /** Streckenlänge je Auswahl in km */
  km: Record<Length, number>
  startElevation: number
  curviness: number
}

export const PROGRAMS: Program[] = [
  {
    id: 'cruise', name: 'Küste', mood: 'coast',
    summary: 'Flach am Meer entlang. Keine Aufgaben, einfach rollen.',
    km: { kurz: 10, mittel: 20, lang: 60 }, startElevation: 0, curviness: 1,
  },
  {
    id: 'hills', name: 'Hügelland', mood: 'meadow',
    summary: 'Rauf und runter im Wechsel. Auf jeder Kuppe wartet ein Boost.',
    km: { kurz: 8, mittel: 15, lang: 30 }, startElevation: 240, curviness: 1.05,
  },
  {
    id: 'pass', name: 'Passhöhe', mood: 'alpine',
    summary: 'Ein langer Anstieg vom Wald bis in den Schnee. Ziel ist oben.',
    km: { kurz: 6, mittel: 11, lang: 18 }, startElevation: 780, curviness: 1.15,
  },
  {
    id: 'chase', name: 'Lichterjagd', mood: 'night',
    summary: 'Spiel bei Nacht. Triff die Wattzahl der Tore, lade den Boost, halte die Serie.',
    km: { kurz: 6, mittel: 12, lang: 20 }, startElevation: 60, curviness: 1.1,
  },
]

const SEED: Record<ProgramId, number> = { cruise: 11, hills: 23, pass: 37, chase: 53 }
const GRADE_FACTOR: Record<Level, number> = { locker: 0.65, mittel: 1, hart: 1.35 }
const TARGET_FACTOR: Record<Level, number> = { locker: 0.85, mittel: 1, hart: 1.12 }

export const programById = (id: ProgramId) => PROGRAMS.find((p) => p.id === id)!

export function buildPlan(program: Program, length: Length, level: Level): Plan {
  const total = program.km[length] * 1000
  const seed = SEED[program.id]
  const random = rng(seed)
  const f = GRADE_FACTOR[level]
  const segments: Segment[] = []
  const pads: number[] = []
  const gates: Gate[] = []
  let s = 0
  const add = (len: number, grade: number) => {
    const l = Math.min(len, total - s)
    if (l <= 0) return
    segments.push({ length: l, grade })
    s += l
  }
  const between = (lo: number, hi: number) => lo + random() * (hi - lo)

  if (program.id === 'cruise') {
    // Paare aus sanftem Auf und Ab, damit die Küstenhöhe erhalten bleibt
    while (s < total) {
      const len = between(250, 500), g = between(0.3, 0.9) * f
      add(len, g); add(between(200, 600), 0); add(len, -g); add(between(200, 600), 0)
    }
  } else if (program.id === 'hills') {
    add(600, 0.5)
    while (s < total - 600) {
      const climb = between(350, 850), g = between(3, 6) * f
      add(climb * 0.6, g * 0.85); add(climb * 0.4, g * 1.2)
      if (s < total - 300) pads.push(s + 30)
      add(120, 0)
      add(climb * between(0.8, 1.05), -g)
      add(between(250, 600), between(-0.5, 0.8))
    }
    add(total - s, 0)
  } else if (program.id === 'pass') {
    add(700, 1.5 * f)
    let nextPad = 2200
    while (s < total - 600) {
      add(between(450, 900), between(5, 7.5) * f)
      add(between(150, 300), between(8, 9.5) * f)
      if (s >= nextPad && s < total - 900) { pads.push(s + 20); nextPad = s + 2200 }
      add(between(150, 300), between(2, 3.5) * f)
    }
    add(total - s, 8 * f)
  } else {
    const t = TARGET_FACTOR[level]
    add(500, 0)
    let climb = false
    while (s < total - 400) {
      const start = s
      if (climb) add(between(260, 380), between(5, 8) * f)
      else add(between(300, 420), between(-1, 1))
      // Am Anstieg hohe, in der Ebene wechselnde Ziele
      gates.push({ s: start + (s - start) * 0.85, target: t * (climb ? between(0.95, 1.2) : between(0.55, 0.9)) })
      if (climb) { pads.push(s + 40); add(260, -4 * f) }
      climb = random() > 0.6 && !climb
    }
    add(total - s, 0)
  }

  return {
    program, length, level, gates, pads,
    course: new Course(segments, seed, program.startElevation, program.curviness),
  }
}
