const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('desktop', {
  load: () => ipcRenderer.invoke('data:load'),
  save: (data) => ipcRenderer.invoke('data:save', data),
  dataPath: () => ipcRenderer.invoke('data:path'),
  openDataFolder: () => ipcRenderer.invoke('data:openFolder'),
  exportFile: (opts) => ipcRenderer.invoke('file:export', opts),
  importFile: () => ipcRenderer.invoke('file:import'),
  notify: (title, body) => ipcRenderer.invoke('notify', { title, body }),
  getAutostart: () => ipcRenderer.invoke('autostart:get'),
  setAutostart: (on) => ipcRenderer.invoke('autostart:set', on),
  getUpdate: () => ipcRenderer.invoke('update:get'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  setFullScreen: (on) => ipcRenderer.invoke('win:fullscreen', on),
  startedVisible: () => ipcRenderer.invoke('win:startedVisible'),
  onIntro: (cb) => { const h = () => cb(); ipcRenderer.on('intro:play', h); return () => ipcRenderer.removeListener('intro:play', h) },
  onUpdate: (cb) => { const h = (_e, s) => cb(s); ipcRenderer.on('update:state', h); return () => ipcRenderer.removeListener('update:state', h) },
})
