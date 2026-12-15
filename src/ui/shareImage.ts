import { programById } from '../core/programs'
import { rideStats, type Ride } from '../core/recorder'
import { clock, num } from './dom'

export const SHARE_W = 1080
export const SHARE_H = 1350

/** Legt Titel, Kennzahlen und Höhenprofil über ein Foto der Szene. */
export function shareImage(photo: HTMLCanvasElement, ride: Ride, accent: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = SHARE_W
  canvas.height = SHARE_H
  const c = canvas.getContext('2d')!
  const stats = rideStats(ride.samples)
  const pad = 72
  c.drawImage(photo, 0, 0, SHARE_W, SHARE_H)
  const shade = c.createLinearGradient(0, SHARE_H * 0.55, 0, SHARE_H)
  shade.addColorStop(0, 'rgba(14,18,24,0)')
  shade.addColorStop(0.45, 'rgba(14,18,24,0.72)')
  shade.addColorStop(1, 'rgba(14,18,24,0.94)')
  c.fillStyle = shade
  c.fillRect(0, SHARE_H * 0.55, SHARE_W, SHARE_H * 0.45)

  // Höhenprofil über die gefahrene Strecke
  const samples = ride.samples
  const lo = Math.min(...samples.map((s) => s.elevation)), hi = Math.max(...samples.map((s) => s.elevation))
  const range = Math.max(40, hi - lo), total = Math.max(1, stats.distance)
  const baseY = SHARE_H - pad, height = 90
  c.beginPath()
  samples.forEach((s, i) => {
    const x = pad + (s.distance / total) * (SHARE_W - 2 * pad), y = baseY - ((s.elevation - lo) / range) * height
    if (i) c.lineTo(x, y)
    else c.moveTo(x, y)
  })
  c.strokeStyle = accent
  c.lineWidth = 5
  c.lineJoin = c.lineCap = 'round'
  c.stroke()

  c.fillStyle = '#fff'
  c.textBaseline = 'alphabetic'
  c.font = '600 132px "Barlow Condensed"'
  c.fillText(programById(ride.programId).name, pad - 4, baseY - height - 190)
  const items: [string, string][] = [
    [`${num(stats.distance / 1000, 1)} km`, 'Strecke'], [clock(stats.time), 'Zeit'],
    [`${num(stats.avgPower)} W`, 'Schnitt'],
    ride.game ? [num(ride.game.score), 'Punkte'] : [`${num(stats.ascent)} m`, 'Höhenmeter'],
  ]
  const column = (SHARE_W - 2 * pad) / items.length
  items.forEach(([value, label], i) => {
    c.fillStyle = '#fff'
    c.font = '600 66px "Barlow Condensed"'
    c.fillText(value, pad + i * column, baseY - height - 88)
    c.fillStyle = 'rgba(255,255,255,0.78)'
    c.font = '500 30px "Barlow"'
    c.fillText(label, pad + i * column, baseY - height - 46)
  })
  return canvas
}

export const toPng = (canvas: HTMLCanvasElement) => new Promise<Uint8Array>((resolve, reject) =>
  canvas.toBlob(async (b) => (b ? resolve(new Uint8Array(await b.arrayBuffer())) : reject(new Error('Bild fehlgeschlagen'))), 'image/png'))
