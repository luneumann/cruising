// Brücke zwischen Oberfläche und Mac-Hülle. Gegenstück: src/platform.ts
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('cruising', {
  saveFile: (name, data) => ipcRenderer.invoke('file:save', name, data),
  openExternal: (target) => ipcRenderer.send('open:upload', target),
  keepAwake: (on) => ipcRenderer.send('power:awake', on),
  onDevices: (callback) => ipcRenderer.on('bluetooth:devices', (_event, devices) => callback(devices)),
  pickDevice: (id) => ipcRenderer.send('bluetooth:pick', id),
})
