const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('facefxDesktop', {
  isDesktop: true,
  openFloatingWindow: () => ipcRenderer.invoke('facefx:open-floating'),
  closeFloatingWindow: () => ipcRenderer.invoke('facefx:close-floating'),
  minimizeFloatingWindow: () => ipcRenderer.invoke('facefx:minimize-floating'),
  setAlwaysOnTop: (enabled) => ipcRenderer.invoke('facefx:set-always-on-top', enabled),
  setCompactMode: (compact) => ipcRenderer.invoke('facefx:set-compact', compact),
  snapCorner: (corner) => ipcRenderer.invoke('facefx:snap-corner', corner),
  pushState: (state) => ipcRenderer.send('facefx:push-state', state),
  pushFrame: (dataUrl) => ipcRenderer.send('facefx:push-frame', dataUrl),
  sendControlAction: (action) => ipcRenderer.send('facefx:control', action),
  onFrame: (cb) => {
    const handler = (_ev, dataUrl) => cb(dataUrl);
    ipcRenderer.on('facefx:frame', handler);
    return () => ipcRenderer.removeListener('facefx:frame', handler);
  },
  onState: (cb) => {
    const handler = (_ev, state) => cb(state);
    ipcRenderer.on('facefx:state', handler);
    return () => ipcRenderer.removeListener('facefx:state', handler);
  },
  onControlAction: (cb) => {
    const handler = (_ev, action) => cb(action);
    ipcRenderer.on('facefx:control', handler);
    return () => ipcRenderer.removeListener('facefx:control', handler);
  },
  onFloatingClosed: (cb) => {
    const handler = () => cb();
    ipcRenderer.on('facefx:floating-closed', handler);
    return () => ipcRenderer.removeListener('facefx:floating-closed', handler);
  },
});
