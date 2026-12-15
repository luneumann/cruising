import { CadenceDecoder, parseHeartRate } from '../core/sensors'

const STALE_MS = 5000

/** Pulsgurt, Uhr im Sende-Modus oder Trittfrequenzsensor. Verbindet sich nach Abbruch selbst neu. */
export class Sensor {
  connected = false
  onChange: (() => void) | null = null
  private last: number | undefined
  private lastAt = 0
  private closing = false
  private decoder = new CadenceDecoder()

  private constructor(readonly kind: 'heartRate' | 'cadence', private readonly device: BluetoothDevice) {
    device.addEventListener('gattserverdisconnected', () => void this.retry())
  }

  get name() { return this.device.name || (this.kind === 'heartRate' ? 'Pulssensor' : 'Trittfrequenz') }
  get value() { return Date.now() - this.lastAt < STALE_MS ? this.last : undefined }

  static async connect(kind: Sensor['kind']): Promise<Sensor> {
    const service = kind === 'heartRate' ? 0x180d : 0x1816
    const device = await navigator.bluetooth.requestDevice({ filters: [{ services: [service] }] })
    const sensor = new Sensor(kind, device)
    await sensor.open()
    return sensor
  }

  private async open() {
    const [service, characteristic] = this.kind === 'heartRate' ? [0x180d, 0x2a37] : [0x1816, 0x2a5b]
    const server = await this.device.gatt!.connect()
    const c = await (await server.getPrimaryService(service)).getCharacteristic(characteristic)
    c.addEventListener('characteristicvaluechanged', () => {
      this.last = this.kind === 'heartRate' ? parseHeartRate(c.value!) : this.decoder.push(c.value!)
      this.lastAt = Date.now()
    })
    await c.startNotifications()
    this.connected = true
    this.onChange?.()
  }

  private async retry() {
    if (!this.connected || this.closing) return
    this.connected = false
    this.onChange?.()
    while (!this.connected && !this.closing) {
      await new Promise((r) => setTimeout(r, 4000))
      if (this.closing) return
      try { await this.open() } catch { /* nächster Versuch */ }
    }
  }

  disconnect() {
    this.closing = true
    this.connected = false
    this.device.gatt?.disconnect()
  }
}
