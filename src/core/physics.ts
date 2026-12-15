/** Leistung → Tempo. Standardmodell aus Hangabtrieb, Rollwiderstand und Luftwiderstand. */

export interface RiderSetup {
  riderKg: number
  bikeKg: number
}

export const CRR = 0.004
export const CDA = 0.32
export const RHO = 1.2
const G = 9.81
/** Schneller wird es auch bergab nicht; hält Abfahrten überschaubar. */
const MAX_SPEED = 75 / 3.6

export function resistanceForce(v: number, gradePercent: number, massKg: number): number {
  const slope = Math.atan(gradePercent / 100)
  return massKg * G * (Math.sin(slope) + CRR * Math.cos(slope)) + 0.5 * RHO * CDA * v * v
}

/** Ein Zeitschritt. `assist` ist zusätzliche Leistung durch den Boost in Watt. */
export function stepSpeed(
  v: number, power: number, gradePercent: number, setup: RiderSetup, dt: number, assist = 0,
): number {
  const mass = setup.riderKg + setup.bikeKg
  // Beim Anfahren wäre P/v unendlich, deshalb mit mindestens 2 m/s rechnen.
  const drive = (power + assist) / Math.max(v, 2)
  const accel = (drive - resistanceForce(v, gradePercent, mass)) / (mass * 1.02)
  return Math.max(0, Math.min(MAX_SPEED, v + accel * dt))
}

/** Leistung, die dieses Tempo hält. */
export function powerForSpeed(v: number, gradePercent: number, setup: RiderSetup): number {
  return Math.max(0, resistanceForce(v, gradePercent, setup.riderKg + setup.bikeKg) * v)
}
