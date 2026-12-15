import { Encoder, Profile } from '@garmin/fitsdk'
import { rideStats, type Ride } from './recorder'

/** Baut eine FIT-Aktivität für Garmin Connect und Strava. Ohne GPS, siehe docs/DECISIONS.md ADR-006. */
export function rideToFit(ride: Ride): Uint8Array {
  const { samples, pauses } = ride
  if (!samples.length) throw new Error('Die Fahrt enthält keine Messpunkte.')
  const stats = rideStats(samples)
  const encoder = new Encoder()
  const M = Profile.MesgNum
  // Die Typen des SDK kennen die Felder der einzelnen Nachrichten nicht
  const write = (num: number, mesg: Record<string, unknown>) => encoder.onMesg(num, mesg as never)
  const start = new Date(ride.startedAt)
  const end = new Date(Math.max(ride.endedAt, samples.at(-1)!.at))
  const sport = { sport: 'cycling', subSport: 'virtualActivity' }

  write(M.FILE_ID, {
    type: 'activity', manufacturer: 'development', product: 1, serialNumber: 1, timeCreated: start,
  })
  write(M.DEVICE_INFO, {
    deviceIndex: 'creator', manufacturer: 'development', product: 1, productName: 'Cruising',
    serialNumber: 1, softwareVersion: 0.1, timestamp: start,
  })
  write(M.SPORT, { ...sport, name: 'Cruising' })

  const timer = (at: Date, eventType: string) =>
    write(M.EVENT, { timestamp: at, event: 'timer', eventType })
  timer(start, 'start')
  let nextPause = 0
  for (const s of samples) {
    while (nextPause < pauses.length && pauses[nextPause].to <= s.at) {
      timer(new Date(pauses[nextPause].from), 'stopAll')
      timer(new Date(pauses[nextPause].to), 'start')
      nextPause++
    }
    write(M.RECORD, {
      timestamp: new Date(s.at),
      distance: s.distance,
      enhancedSpeed: s.speed,
      enhancedAltitude: s.elevation,
      grade: s.grade,
      power: Math.round(s.power),
      ...(s.cadence !== undefined && { cadence: Math.round(s.cadence) }),
      ...(s.heartRate !== undefined && { heartRate: Math.round(s.heartRate) }),
    })
  }
  timer(end, 'stopAll')

  const totals = {
    timestamp: end,
    startTime: start,
    totalElapsedTime: (end.getTime() - start.getTime()) / 1000,
    totalTimerTime: stats.time,
    totalDistance: stats.distance,
    totalAscent: Math.round(stats.ascent),
    totalWork: Math.round(stats.kilojoules * 1000),
    totalCalories: Math.round(stats.kilojoules),
    enhancedAvgSpeed: stats.avgSpeed,
    enhancedMaxSpeed: stats.maxSpeed,
    avgPower: Math.round(stats.avgPower),
    maxPower: Math.round(stats.maxPower),
    normalizedPower: Math.round(stats.normalizedPower),
    ...(stats.avgHeartRate && { avgHeartRate: Math.round(stats.avgHeartRate), maxHeartRate: stats.maxHeartRate }),
    ...(stats.avgCadence && { avgCadence: Math.round(stats.avgCadence) }),
    ...sport,
  }
  write(M.LAP, { messageIndex: 0, ...totals, event: 'lap', eventType: 'stop' })
  write(M.SESSION, {
    messageIndex: 0, ...totals, thresholdPower: ride.ftp, firstLapIndex: 0, numLaps: 1,
    event: 'session', eventType: 'stop', trigger: 'activityEnd',
  })
  write(M.ACTIVITY, {
    timestamp: end, totalTimerTime: stats.time, numSessions: 1, type: 'manual',
    event: 'activity', eventType: 'stop',
    // FIT will hier Ortszeit als Sekunden seit der FIT-Epoche (31.12.1989)
    localTimestamp: Math.floor((end.getTime() - end.getTimezoneOffset() * 60000 - Date.UTC(1989, 11, 31)) / 1000),
  })
  return encoder.close()
}
