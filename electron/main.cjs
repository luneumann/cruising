// Mac-Hülle um die Web-App: Fenster, Bluetooth-Geräteliste, Dateien, Wachhalten.
const { app, BrowserWindow, ipcMain, net, powerSaveBlocker, protocol, shell } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

const DIST = path.join(__dirname, '..', 'dist')
const UPLOADS = {
  garmin: 'https://connect.garmin.com/modern/import-data',
  strava: 'https://www.strava.com/upload/select',
}

// Eigenes Schema statt file://, damit IndexedDB und Web Bluetooth eine feste, sichere Herkunft haben
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }])

let pickBluetooth = null
let blocker = null

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 960, minHeight: 640, backgroundColor: '#12161c', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true },
  })
  win.once('ready-to-show', () => win.show())

  // Feuert bei jedem neuen Fund erneut; die Auswahl trifft der Nutzer in der Oberfläche
  win.webContents.on('select-bluetooth-device', (event, devices, callback) => {
    event.preventDefault()
    pickBluetooth = callback
    win.webContents.send('bluetooth:devices', devices.map((d) => ({ id: d.deviceId, name: d.deviceName || 'Unbekanntes Gerät' })))
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.loadURL('app://cruising/index.html')
}

ipcMain.on('bluetooth:pick', (_event, id) => {
  pickBluetooth?.(String(id))
  pickBluetooth = null
})

ipcMain.handle('file:save', async (_event, name, data) => {
  const folder = path.join(app.getPath('documents'), 'Cruising')
  await fs.mkdir(folder, { recursive: true })
  const file = path.join(folder, path.basename(String(name)))
  await fs.writeFile(file, Buffer.from(data))
  shell.showItemInFolder(file)
  return file
})

ipcMain.on('open:upload', (_event, target) => { if (Object.hasOwn(UPLOADS, target)) void shell.openExternal(UPLOADS[target]) })

ipcMain.on('power:awake', (_event, on) => {
  if (on && blocker === null) blocker = powerSaveBlocker.start('prevent-display-sleep')
  if (!on && blocker !== null) { powerSaveBlocker.stop(blocker); blocker = null }
})

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const file = path.normalize(path.join(DIST, decodeURIComponent(new URL(request.url).pathname)))
    if (!file.startsWith(DIST + path.sep)) return new Response('Nicht gefunden', { status: 404 })
    return net.fetch(pathToFileURL(file).toString())
  })
  createWindow()
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow() })
})
app.on('window-all-closed', () => app.quit())
