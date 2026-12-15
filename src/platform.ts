/** Alles, was in der Mac-App anders läuft als im Browser. Gegenstück: electron/preload.cjs */

export interface FoundDevice { id: string; name: string }

interface DesktopBridge {
  saveFile(name: string, data: Uint8Array): Promise<string>
  openExternal(target: 'garmin' | 'strava'): void
  keepAwake(on: boolean): void
  onDevices(callback: (devices: FoundDevice[]) => void): void
  pickDevice(id: string): void
}

declare global { interface Window { cruising?: DesktopBridge } }

const desktop = window.cruising
export const isDesktop = !!desktop
export const hasBluetooth = 'bluetooth' in navigator

const LINKS = {
  garmin: 'https://connect.garmin.com/modern/import-data',
  strava: 'https://www.strava.com/upload/select',
}

/** Speichert eine Datei und liefert einen Text, wo sie liegt. */
export async function saveFile(name: string, data: Uint8Array, type: string): Promise<string> {
  if (desktop) return desktop.saveFile(name, data)
  const url = URL.createObjectURL(new Blob([data as Uint8Array<ArrayBuffer>], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'Downloads'
}

export function openUpload(target: 'garmin' | 'strava') {
  if (desktop) desktop.openExternal(target)
  else window.open(LINKS[target], '_blank', 'noopener')
}

let lock: WakeLockSentinel | null = null
export async function keepAwake(on: boolean) {
  if (desktop) return desktop.keepAwake(on)
  try {
    if (on) lock = await navigator.wakeLock.request('screen')
    else { await lock?.release(); lock = null }
  } catch { /* nicht kritisch */ }
}

/** Chrome zeigt seine eigene Geräteliste; in der Mac-App bauen wir sie selbst. */
export const onDevices = (cb: (devices: FoundDevice[]) => void) => desktop?.onDevices(cb)
export const pickDevice = (id: string) => desktop?.pickDevice(id)
