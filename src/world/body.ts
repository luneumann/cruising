import type { P3 } from './sculpt'

/**
 * Der Fahrer: 1,80 m, normale Proportionen, Rennradhaltung auf den Bremsgriffen.
 * Einheit Meter, y nach oben, Fahrtrichtung -z. Rumpf, Kopf und Hände sind in ihrer Ruhelage am Rad geformt,
 * Arme und Beine in eigenen Koordinaten (Gelenk oben bei +Länge/2, unten bei -Länge/2, Rückseite +z).
 */
export const THIGH = 0.43
export const SHIN = 0.45
export const UPPER_ARM = 0.29
export const FOREARM = 0.262
export const HIP: P3 = [0.084, 1.048, 0.235]
export const SHOULDER: P3 = [0.147, 1.388, -0.165]
export const WRIST: P3 = [0.198, 1.0, -0.535]
export const NECK: P3 = [0, 1.5, -0.29]
/** Der Kopf ist aufrecht geformt und sitzt am Rad tiefer und weiter vorn */
export const HEAD_SHIFT: P3 = [0, -0.045, -0.03]
/** Fußgelenk, vom Pedal aus gesehen (Schuh waagerecht) */
export const ANKLE: P3 = [0, 0.098, 0.115]
