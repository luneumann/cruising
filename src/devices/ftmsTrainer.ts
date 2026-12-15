import {
  encodeRequestControl, encodeSimulation, encodeStart, encodeStop, parseBikeData, parseControlResponse,
  type BikeData,
} from '../core/ftms'
import { CDA, CRR, RHO } from '../core/physics'
import type { ConnectionState, Reading, Trainer } from './trainer'

const FTMS = 0x1826
const BIKE_DATA = 0x2ad2
const CONTROL_POINT = 0x2ad9
const STALE_MS = 4000
const REPLY_TIMEOUT_MS = 3000
const RECONNECT_MS = [1000, 2000, 4000, 8000]

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Der D100 meldet statt der Trittfrequenz fast konstant ~30, siehe docs/TRAINER.md. */
const hasBrokenCadence = (name: string) => /d100|van\s*rysel/i.test(name)

export class FtmsTrainer implements Trainer {
  readonly simulated = false
  state: ConnectionState = 'disconnected'
  onChange: (() => void) | null = null
  private data: BikeData = {}
  private dataAt = 0
  private control: BluetoothRemoteGATTCharacteristic | null = null
  private awaiting: { op: number; done: (ok: boolean) => void } | null = null
  private wantedGrade: number | null = null
  private sentGrade: number | null = null
  private sending = false
  private closing = false

  private constructor(private readonly device: BluetoothDevice) {
    device.addEventListener('gattserverdisconnected', () => void this.reconnect())
  }

  get name() { return this.device.name || 'Rollentrainer' }

  /** Muss aus einem Klick heraus aufgerufen werden, sonst verweigert der Browser die Suche. */
  static async connect(): Promise<FtmsTrainer> {
    const device = await navigator.bluetooth.requestDevice({ filters: [{ services: [FTMS] }] })
    const trainer = new FtmsTrainer(device)
    try {
      await trainer.open()
    } catch (error) {
      trainer.closing = true
      device.gatt?.disconnect()
      throw error
    }
    return trainer
  }

  private async open() {
    const server = await this.device.gatt!.connect()
    const service = await server.getPrimaryService(FTMS)

    const bikeData = await service.getCharacteristic(BIKE_DATA)
    bikeData.addEventListener('characteristicvaluechanged', () => {
      // Pakete können aufgeteilt sein, deshalb Felder zusammenführen statt ersetzen
      this.data = { ...this.data, ...parseBikeData(bikeData.value!) }
      this.dataAt = Date.now()
    })
    await bikeData.startNotifications()

    const control = await service.getCharacteristic(CONTROL_POINT)
    control.addEventListener('characteristicvaluechanged', () => {
      const reply = parseControlResponse(control.value!)
      if (reply && this.awaiting?.op === reply.op) this.awaiting.done(reply.ok)
    })
    await control.startNotifications()
    this.control = control

    if (!(await this.command(encodeRequestControl()))) {
      throw new Error('Der Trainer gibt die Steuerung nicht frei. Ist noch eine andere App verbunden?')
    }
    await this.command(encodeStart())
    this.sentGrade = null
    this.setState('connected')
    void this.flush()
  }

  private setState(state: ConnectionState) {
    this.state = state
    this.onChange?.()
  }

  private async reconnect() {
    this.control = null
    this.awaiting?.done(false)
    if (this.closing || this.state === 'reconnecting') return
    if (this.state === 'disconnected') return // Abbruch während des ersten Verbindens
    this.setState('reconnecting')
    for (let i = 0; !this.closing; i++) {
      await wait(RECONNECT_MS[Math.min(i, RECONNECT_MS.length - 1)])
      if (this.closing) break
      try {
        await this.open()
        return
      } catch { /* weiter versuchen, bis der Fahrer trennt */ }
    }
  }

  /** Ein Befehl, wartet auf die Bestätigung. Nie parallel aufrufen. */
  private async command(bytes: Uint8Array<ArrayBuffer>): Promise<boolean> {
    const control = this.control
    if (!control) return false
    let timer: ReturnType<typeof setTimeout> | undefined
    const reply = new Promise<boolean>((done) => {
      this.awaiting = { op: bytes[0], done }
      timer = setTimeout(() => done(false), REPLY_TIMEOUT_MS)
    })
    try {
      await control.writeValueWithResponse(bytes)
      return await reply
    } finally {
      clearTimeout(timer)
      this.awaiting = null
    }
  }

  setGrade(grade: number) {
    this.wantedGrade = Math.round(grade * 10) / 10
    void this.flush()
  }

  /** Schickt immer nur den neuesten Wert, höchstens einen Befehl gleichzeitig. */
  private async flush() {
    if (this.sending || this.state !== 'connected') return
    this.sending = true
    try {
      while (this.state === 'connected' && this.wantedGrade !== null && this.wantedGrade !== this.sentGrade) {
        const grade = this.wantedGrade
        const ok = await this.command(encodeSimulation({ gradePercent: grade, crr: CRR, cw: 0.5 * RHO * CDA }))
        if (ok) this.sentGrade = grade
        else break // nächster Versuch beim nächsten setGrade
      }
    } catch (error) {
      console.warn('Steigung konnte nicht gesetzt werden', error)
    } finally {
      this.sending = false
    }
  }

  read(): Reading {
    if (Date.now() - this.dataAt > STALE_MS) return { power: 0 }
    return {
      power: this.data.power ?? 0,
      cadence: hasBrokenCadence(this.name) ? undefined : this.data.cadence,
      heartRate: this.data.heartRate,
    }
  }

  async disconnect() {
    this.closing = true
    try { if (!this.sending) await this.command(encodeStop()) } catch { /* Verbindung ist ohnehin weg */ }
    this.device.gatt?.disconnect()
    this.setState('disconnected')
  }
}
