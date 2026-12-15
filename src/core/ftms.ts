/** FTMS-Codecs (Fitness Machine Service, Bluetooth SIG v1.0). Überblick: docs/TRAINER.md */

export interface BikeData {
  speedKmh?: number
  cadence?: number
  power?: number
  heartRate?: number
}

/** Indoor Bike Data (0x2AD2). Wirft nie: unvollständige Pakete liefern, was lesbar war. */
export function parseBikeData(dv: DataView): BikeData {
  const out: BikeData = {}
  if (dv.byteLength < 2) return out
  const flags = dv.getUint16(0, true)
  let pos = 2
  const take = (bytes: number): number | null => {
    const at = pos
    pos += bytes
    return pos <= dv.byteLength ? at : null
  }
  const has = (bit: number) => (flags & (1 << bit)) !== 0
  let at: number | null

  // Bit 0 heißt "More Data" und ist invertiert: 0 = Tempo ist dabei.
  if (!has(0) && (at = take(2)) !== null) out.speedKmh = dv.getUint16(at, true) / 100
  if (has(1)) take(2) // Durchschnittstempo
  if (has(2) && (at = take(2)) !== null) out.cadence = dv.getUint16(at, true) / 2
  if (has(3)) take(2) // Durchschnittskadenz
  if (has(4)) take(3) // Distanz
  if (has(5)) take(2) // Widerstandsstufe
  if (has(6) && (at = take(2)) !== null) out.power = Math.max(0, dv.getInt16(at, true))
  if (has(7)) take(2) // Durchschnittsleistung
  if (has(8)) take(5) // Energie
  if (has(9) && (at = take(1)) !== null) out.heartRate = dv.getUint8(at) || undefined
  return out
}

export const OP = {
  requestControl: 0x00,
  reset: 0x01,
  targetPower: 0x05,
  start: 0x07,
  stop: 0x08,
  simulation: 0x11,
  response: 0x80,
} as const

export const RESULT_OK = 0x01

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export const encodeRequestControl = () => new Uint8Array([OP.requestControl])
export const encodeStart = () => new Uint8Array([OP.start])
export const encodeStop = () => new Uint8Array([OP.stop, 0x01])

/** ERG: der Trainer hält diese Leistung unabhängig von der Trittfrequenz. */
export function encodeTargetPower(watts: number): Uint8Array<ArrayBuffer> {
  const buf = new Uint8Array(3)
  const dv = new DataView(buf.buffer)
  buf[0] = OP.targetPower
  dv.setInt16(1, Math.round(clamp(watts, 0, 4000)), true)
  return buf
}

export interface SimulationParams {
  gradePercent: number
  windMs?: number
  crr?: number
  /** Luftwiderstand in kg/m (0.5 · rho · CdA) */
  cw?: number
}

export function encodeSimulation(p: SimulationParams): Uint8Array<ArrayBuffer> {
  const buf = new Uint8Array(7)
  const dv = new DataView(buf.buffer)
  buf[0] = OP.simulation
  dv.setInt16(1, Math.round(clamp(p.windMs ?? 0, -32, 32) * 1000), true)
  dv.setInt16(3, Math.round(clamp(p.gradePercent, -40, 40) * 100), true)
  dv.setUint8(5, Math.round(clamp(p.crr ?? 0.004, 0, 0.0254) * 10000))
  dv.setUint8(6, Math.round(clamp(p.cw ?? 0.2, 0, 2.54) * 100))
  return buf
}

export interface ControlResponse {
  op: number
  ok: boolean
  code: number
}

export function parseControlResponse(dv: DataView): ControlResponse | null {
  if (dv.byteLength < 3 || dv.getUint8(0) !== OP.response) return null
  const code = dv.getUint8(2)
  return { op: dv.getUint8(1), ok: code === RESULT_OK, code }
}
