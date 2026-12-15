import type { Length, Level, ProgramId } from './programs'

export interface Sample {
  /** Zeitstempel in ms seit 1970 */
  at: number
  /** Fahrzeit in s, ohne Pausen */
  t: number
  distance: number
  speed: number
  power: number
  elevation: number
  grade: number
  cadence?: number
  heartRate?: number
}

export interface Pause { from: number; to: number }

export interface Ride {
  id: string
  programId: ProgramId
  length: Length
  level: Level
  startedAt: number
  endedAt: number
  finished: boolean
  simulated: boolean
  ftp: number
  samples: Sample[]
  pauses: Pause[]
  /** Streckenmeter, an denen der Fahrer ein Foto wollte */
  photos: number[]
  game?: { score: number; hits: number; gates: number; bestStreak: number }
}

export interface RideStats {
  /** Fahrzeit in s */
  time: number
  distance: number
  ascent: number
  avgPower: number
  maxPower: number
  normalizedPower: number
  avgSpeed: number
  maxSpeed: number
  /** Mechanische Arbeit; entspricht beim Radfahren grob den verbrannten kcal */
  kilojoules: number
  avgHeartRate?: number
  maxHeartRate?: number
  avgCadence?: number
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)

export function rideStats(samples: Sample[]): RideStats {
  const last = samples.at(-1)
  const power = samples.map((s) => s.power)
  let ascent = 0
  for (let i = 1; i < samples.length; i++) ascent += Math.max(0, samples[i].elevation - samples[i - 1].elevation)
  const hr = samples.flatMap((s) => (s.heartRate ? [s.heartRate] : []))
  const cadence = samples.flatMap((s) => (s.cadence ? [s.cadence] : []))
  const time = last?.t ?? 0
  return {
    time,
    distance: last?.distance ?? 0,
    ascent,
    avgPower: mean(power),
    maxPower: Math.max(0, ...power),
    normalizedPower: normalizedPower(power),
    avgSpeed: time > 0 ? last!.distance / time : 0,
    maxSpeed: samples.reduce((m, s) => Math.max(m, s.speed), 0),
    kilojoules: power.reduce((a, b) => a + b, 0) / 1000,
    avgHeartRate: hr.length ? mean(hr) : undefined,
    maxHeartRate: hr.length ? Math.max(...hr) : undefined,
    avgCadence: cadence.length ? mean(cadence) : undefined,
  }
}

/** Normalized Power: 30-s-Mittel, vierte Potenz. Erst ab 30 s sinnvoll. */
export function normalizedPower(power: number[]): number {
  if (power.length < 30) return mean(power)
  let sum = 0, total = 0, count = 0
  for (let i = 0; i < power.length; i++) {
    sum += power[i]
    if (i >= 30) sum -= power[i - 30]
    if (i >= 29) { total += (sum / 30) ** 4; count++ }
  }
  return (total / count) ** 0.25
}
