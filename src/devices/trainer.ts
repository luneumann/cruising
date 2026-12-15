export interface Reading {
  power: number
  cadence?: number
  heartRate?: number
}

export type ConnectionState = 'connected' | 'reconnecting' | 'disconnected'

/** Gemeinsame Schnittstelle für echten Trainer und Simulator. */
export interface Trainer {
  readonly name: string
  readonly simulated: boolean
  state: ConnectionState
  /** Letzter Messwert; Leistung ist 0, wenn länger nichts kam */
  read(): Reading
  /** Steigung am Trainer in Prozent. Darf beliebig oft gerufen werden, die Umsetzung drosselt. */
  setGrade(gradePercent: number): void
  disconnect(): Promise<void>
  onChange: (() => void) | null
}
