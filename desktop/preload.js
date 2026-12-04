// Lets the website know it runs inside the desktop app, and lets the local screens and
// the Clipeo pages ask the app for the few things only it can do (nothing else is exposed).
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("clipeoDesktop", {
  platform: process.platform,
  activate: (code) => ipcRenderer.invoke("clipeo:activate", String(code || "")),
  buy: () => ipcRenderer.invoke("clipeo:buy"),
  restart: () => ipcRenderer.invoke("clipeo:restart"),
  showFolder: () => ipcRenderer.invoke("clipeo:show-folder"),
  info: () => ipcRenderer.invoke("clipeo:info"),
  siteInfo: () => ipcRenderer.invoke("clipeo:site-info"),
  // Updates from inside the app (updater.js)
  checkUpdate: () => ipcRenderer.invoke("clipeo:update-check"),
  updateState: () => ipcRenderer.invoke("clipeo:update-state"),
  update: () => ipcRenderer.invoke("clipeo:update-download"),
  onUpdate: (fn) => {
    const h = (_e, st) => fn(st);
    ipcRenderer.on("clipeo:update-state", h);
    return () => ipcRenderer.removeListener("clipeo:update-state", h);
  },
  // Soporte
  supportReport: () => ipcRenderer.invoke("clipeo:support-report"),
  diagnose: () => ipcRenderer.invoke("clipeo:diagnose"),
  // Reacción: saves the recording as MP4 in Videos/Clipeo/Reacciones
  saveReaction: (name, bytes) => ipcRenderer.invoke("clipeo:save-reaction", String(name || ""), bytes),
  showFile: (file) => ipcRenderer.invoke("clipeo:show-file", String(file || "")),
});
