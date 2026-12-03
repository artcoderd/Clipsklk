// Lets the website know it runs inside the desktop app, and lets the local
// activation screen send the code to the app (nothing else is exposed).
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("clipeoDesktop", {
  platform: process.platform,
  activate: (code) => ipcRenderer.invoke("clipeo:activate", String(code || "")),
  buy: () => ipcRenderer.invoke("clipeo:buy"),
  restart: () => ipcRenderer.invoke("clipeo:restart"),
  showFolder: () => ipcRenderer.invoke("clipeo:show-folder"),
});
