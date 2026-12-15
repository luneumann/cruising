import type { Ride } from './core/recorder'

/** Fahrten in IndexedDB. Laufende Fahrten werden zwischengespeichert und überleben so einen Absturz. */
const open = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('cruising', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('rides', { keyPath: 'id' })
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

async function run<T>(mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = action(db.transaction('rides', mode).objectStore('rides'))
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally {
    db.close()
  }
}

export const saveRide = (ride: Ride) => run('readwrite', (s) => s.put(ride))
export const deleteRide = (id: string) => run('readwrite', (s) => s.delete(id))
export const listRides = async () =>
  (await run<Ride[]>('readonly', (s) => s.getAll())).sort((a, b) => b.startedAt - a.startedAt)
