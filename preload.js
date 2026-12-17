// Small, explicit bridge between the page and the main process (no Node access in the page).
const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('riffLab', {
  appInfo: () => ipcRenderer.invoke('app:info'),
  ytCheck: () => ipcRenderer.invoke('yt:check'),
  ytDownload: (opts) => ipcRenderer.invoke('yt:download', opts),
  ytUpdate: () => ipcRenderer.invoke('yt:update'),
  onYtProgress: (cb) => ipcRenderer.on('yt:progress', (e, line) => cb(line)),
  project: {
    root: () => ipcRenderer.invoke('project:root'),
    list: () => ipcRenderer.invoke('project:list'),
    saveAs: (fromDir, name, text) => ipcRenderer.invoke('project:saveAs', fromDir, name, text),
    write: (dir, text) => ipcRenderer.invoke('project:write', dir, text),
    read: (dir) => ipcRenderer.invoke('project:read', dir),
    addMedia: (dir, srcPath) => ipcRenderer.invoke('project:addMedia', dir, srcPath),
    readMedia: (dir, rel) => ipcRenderer.invoke('project:readMedia', dir, rel),
    openFile: () => ipcRenderer.invoke('project:openFile'),
    reveal: (dir) => ipcRenderer.invoke('project:reveal', dir),
    pathOf: (file) => webUtils.getPathForFile(file),
  },
});
