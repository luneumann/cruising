import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FtmsTrainer } from '../src/devices/ftmsTrainer'

/** Nachgebauter D100 auf GATT-Ebene: bestätigt Befehle und meldet Leistung samt falscher Kadenz. */
class FakeCharacteristic extends EventTarget {
  value?: DataView
  async startNotifications() { return this }
  notify(...bytes: number[]) {
    this.value = new DataView(new Uint8Array(bytes).buffer)
    this.dispatchEvent(new Event('characteristicvaluechanged'))
  }
}
class FakeControl extends FakeCharacteristic {
  writes: number[][] = []
  inFlight = 0
  overlapped = false
  refuse = false
  async writeValueWithResponse(bytes: Uint8Array) {
    if (this.inFlight++) this.overlapped = true
    this.writes.push([...bytes])
    setTimeout(() => { this.inFlight--; this.notify(0x80, bytes[0], this.refuse ? 5 : 1) }, 50)
  }
}
class FakeDevice extends EventTarget {
  name = 'VANRYSEL-D100'
  bike = new FakeCharacteristic()
  control = new FakeControl()
  connects = 0
  gatt = {
    connect: async () => {
      this.connects++
      return { getPrimaryService: async () => ({ getCharacteristic: async (id: number) => (id === 0x2ad2 ? this.bike : this.control) }) }
    },
    disconnect: () => this.drop(),
  }
  drop() { this.dispatchEvent(new Event('gattserverdisconnected')) }
}

let device: FakeDevice
beforeEach(() => {
  vi.useFakeTimers()
  device = new FakeDevice()
  vi.stubGlobal('navigator', { bluetooth: { requestDevice: async () => device } })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const connect = async () => {
  const pending = FtmsTrainer.connect()
  pending.catch(() => {})
  await vi.advanceTimersByTimeAsync(500)
  return pending
}
const grades = () => device.control.writes.filter((w) => w[0] === 0x11).map((w) => new DataView(new Uint8Array(w).buffer).getInt16(3, true) / 100)

describe('FtmsTrainer gegen nachgebauten D100', () => {
  it('fordert Kontrolle an, startet und liest Leistung ohne die falsche Kadenz', async () => {
    const t = await connect()
    expect(t.state).toBe('connected')
    expect(device.control.writes).toEqual([[0x00], [0x07]])
    device.bike.notify(0x44, 0, 0xc4, 0x09, 60, 0, 0xfa, 0)
    expect(t.read()).toMatchObject({ power: 250, cadence: undefined })
    await vi.advanceTimersByTimeAsync(5000)
    expect(t.read().power).toBe(0)
  })
  it('schickt Befehle nie gleichzeitig und überspringt veraltete Werte', async () => {
    const t = await connect()
    for (const g of [1, 2, 3, 4, 5.04]) t.setGrade(g)
    await vi.advanceTimersByTimeAsync(1000)
    expect(device.control.overlapped).toBe(false)
    expect(grades()).toEqual([1, 5])
  })
  it('verbindet sich nach einem Abbruch neu und setzt die Steigung wieder', async () => {
    const t = await connect()
    t.setGrade(3)
    await vi.advanceTimersByTimeAsync(500)
    device.drop()
    expect(t.state).toBe('reconnecting')
    await vi.advanceTimersByTimeAsync(3000)
    expect(t.state).toBe('connected')
    expect(device.connects).toBe(2)
    expect(grades()).toEqual([3, 3])
  })
  it('meldet verständlich, wenn eine andere App die Kontrolle hat', async () => {
    device.control.refuse = true
    await expect(connect()).rejects.toThrow(/andere App/)
  })
  it('verbindet sich nach bewusstem Trennen nicht neu', async () => {
    const t = await connect()
    const done = t.disconnect()
    await vi.advanceTimersByTimeAsync(20000)
    await done
    expect(t.state).toBe('disconnected')
    expect(device.connects).toBe(1)
  })
})
