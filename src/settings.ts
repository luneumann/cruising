import type { Length, Level, ProgramId } from './core/programs'

export interface Settings {
  riderKg: number
  bikeKg: number
  ftp: number
  sound: boolean
  program: ProgramId
  length: Length
  level: Level
}

const KEY = 'cruising.settings'
const DEFAULTS: Settings = {
  riderKg: 75, bikeKg: 9, ftp: 200, sound: true, program: 'cruise', length: 'mittel', level: 'mittel',
}

export function loadSettings(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return { ...DEFAULTS }
  }
}

export const saveSettings = (s: Settings) => localStorage.setItem(KEY, JSON.stringify(s))
