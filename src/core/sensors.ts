/** Codecs für Zusatzsensoren: Herzfrequenz (0x2A37) und Trittfrequenz (CSC, 0x2A5B). */

export function parseHeartRate(dv: DataView): number | undefined {
  if (dv.byteLength < 2) return undefined
  const wide = (dv.getUint8(0) & 1) !== 0
  if (wide && dv.byteLength < 3) return undefined
  return (wide ? dv.getUint16(1, true) : dv.getUint8(1)) || undefined
}

/** CSC meldet Kurbelumdrehungen und Zeitpunkt; die Frequenz ergibt sich aus zwei Meldungen. */
export class CadenceDecoder {
  private last: { revs: number; time: number } | null = null
  private sameCount = 0
  private cadence: number | undefined

  push(dv: DataView): number | undefined {
    if (dv.byteLength < 1) return this.cadence
    const flags = dv.getUint8(0)
    if (!(flags & 2)) return this.cadence
    const at = flags & 1 ? 7 : 1
    if (dv.byteLength < at + 4) return this.cadence
    const now = { revs: dv.getUint16(at, true), time: dv.getUint16(at + 2, true) }
    if (this.last) {
      const revs = (now.revs - this.last.revs) & 0xffff
      const ticks = (now.time - this.last.time) & 0xffff // 1/1024 s
      if (revs > 0 && ticks > 0) {
        const rpm = (revs * 60 * 1024) / ticks
        if (rpm < 220) this.cadence = rpm
        this.sameCount = 0
      } else if (++this.sameCount >= 3) {
        this.cadence = 0
      }
    }
    this.last = now
    return this.cadence
  }
}
