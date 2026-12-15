import type { MoodId } from '../core/programs'

/** Farben, Licht und Geländeform je Programm. Alle Farben sRGB-Hex. */
export interface Mood {
  sky: { top: string; mid: string; horizon: string }
  sun: { color: string; intensity: number; azimuth: number; height: number; glow: number }
  ambient: { sky: string; ground: string; intensity: number }
  fog: { color: string; near: number; far: number }
  /** Silhouetten am Horizont, fern → nah */
  ridges: { far: string; near: string; height: number }
  road: { asphalt: string; line: string }
  /** Geländefarben: Wiese, zweite Wiese, Hang/Fels, Straßenrand */
  ground: { a: string; b: string; rock: string; verge: string }
  foliage: string[]
  terrain: 'coast' | 'rolling' | 'alpine' | 'plain'
  treesPerChunk: number
  stars: number
  bloom: number
  exposure: number
  /** Akzentfarbe von Oberfläche, Rad und Leuchtstreifen */
  accent: string
  /** Konturfarbe, Tönung von Schatten und Licht */
  ink: { line: string; shadow: string; light: string }
  /** Trikot, Rahmen (auch Brustband) und Lichtsaum */
  rider: { jersey: string; bike: string; rim: string }
}

export const MOODS: Record<MoodId, Mood> = {
  // Glühender Abend: Orange gegen Petrol, violette Schatten
  coast: {
    sky: { top: '#1d4f86', mid: '#c9829a', horizon: '#ffb066' },
    sun: { color: '#ffb676', intensity: 3.3, azimuth: -0.36, height: 0.17, glow: 1 },
    ambient: { sky: '#a58fd6', ground: '#c07f90', intensity: 2.3 },
    fog: { color: '#f2a274', near: 160, far: 1050 },
    ridges: { far: '#c27f8c', near: '#86588a', height: 0.055 },
    road: { asphalt: '#6b607c', line: '#ffe9cf' },
    ground: { a: '#b58a3c', b: '#6f8a56', rock: '#d07a50', verge: '#cf9b62' },
    foliage: ['#3f9484', '#6a9c5e', '#3a7c90'],
    terrain: 'coast', treesPerChunk: 12, stars: 0, bloom: 0.24, exposure: 1.0, accent: '#ffb347',
    ink: { line: '#2a1638', shadow: '#4a2a7a', light: '#ffe6c8' },
    rider: { jersey: '#f4ead8', bike: '#d2493a', rim: '#ff9a4d' },
  },
  // Klarer Vormittag: Türkis gegen Gelbgrün
  meadow: {
    sky: { top: '#1683b4', mid: '#62c5d2', horizon: '#f6f0c4' },
    sun: { color: '#fff0c4', intensity: 3.3, azimuth: 0.9, height: 0.75, glow: 0.35 },
    ambient: { sky: '#9cc4f0', ground: '#6a8a7a', intensity: 1.6 },
    fog: { color: '#cdebd6', near: 220, far: 1100 },
    ridges: { far: '#93cdcb', near: '#5fa39c', height: 0.075 },
    road: { asphalt: '#70748c', line: '#ffffff' },
    ground: { a: '#7fb53a', b: '#dcc443', rock: '#b08552', verge: '#a9b04c' },
    foliage: ['#3aa258', '#7cbc40', '#2a8a72', '#c8bc40'],
    terrain: 'rolling', treesPerChunk: 20, stars: 0, bloom: 0.12, exposure: 0.95, accent: '#ffe23f',
    ink: { line: '#15304a', shadow: '#1f4a86', light: '#fffbe0' },
    rider: { jersey: '#f7f3ea', bike: '#2b6fd0', rim: '#fff3a6' },
  },
  // Dünne Höhenluft: kaltes Blau, warmes Streiflicht
  alpine: {
    sky: { top: '#1f3f86', mid: '#6f9be0', horizon: '#ffe0d2' },
    sun: { color: '#ffdcb8', intensity: 3.3, azimuth: -1.0, height: 0.48, glow: 0.5 },
    ambient: { sky: '#9db4ff', ground: '#8a86b8', intensity: 1.75 },
    fog: { color: '#cfd6f2', near: 180, far: 1000 },
    ridges: { far: '#aebbe8', near: '#7486c4', height: 0.2 },
    road: { asphalt: '#626680', line: '#fbfbf6' },
    ground: { a: '#4f8052', b: '#8a9448', rock: '#8c86a0', verge: '#938a7c' },
    foliage: ['#1f5450', '#2f6650', '#1c3f54'],
    terrain: 'alpine', treesPerChunk: 34, stars: 0, bloom: 0.14, exposure: 1.02, accent: '#8fdcff',
    ink: { line: '#1a2050', shadow: '#33419a', light: '#fff0e0' },
    rider: { jersey: '#e8563f', bike: '#f2f2f6', rim: '#ffd9a8' },
  },
  // Neon: Violett und Magenta, Gelb als Signal
  night: {
    sky: { top: '#0d0726', mid: '#3a1466', horizon: '#e0488f' },
    sun: { color: '#b48cff', intensity: 2.5, azimuth: 0.55, height: 0.5, glow: 0.3 },
    ambient: { sky: '#6a48d0', ground: '#5a1f78', intensity: 2.6 },
    fog: { color: '#6a2478', near: 120, far: 850 },
    ridges: { far: '#7a2a82', near: '#3c1660', height: 0.12 },
    road: { asphalt: '#3b2f66', line: '#7df3ff' },
    ground: { a: '#3a2a80', b: '#532a86', rock: '#6a3a98', verge: '#463088' },
    foliage: ['#1f3f7a', '#3a2a86', '#1a5a7c'],
    terrain: 'plain', treesPerChunk: 24, stars: 1, bloom: 0.5, exposure: 1.1, accent: '#f6f13a',
    ink: { line: '#0a0420', shadow: '#3a1a9a', light: '#ffe9f6' },
    rider: { jersey: '#8a78e6', bike: '#37c4e0', rim: '#39e6ff' },
  },
}
