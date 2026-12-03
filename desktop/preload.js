// Lets the website know it runs inside the desktop app (nothing else is exposed).
const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("clipeoDesktop", {
  platform: process.platform,
});
