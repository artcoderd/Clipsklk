// Clipeo para PC y Mac: la web de Clipeo en su propia ventana.
// Los videos se procesan en el servidor de Clipeo, así que la app es liviana y
// funciona igual en cualquier computadora (Windows, Mac Intel y Apple M1/M2/M3/M4).
const { app, BrowserWindow, Menu, Notification, dialog, net, session, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");

const START = (process.env.CLIPEO_URL || "https://clipeo.us").replace(/\/$/, "");
const HOME = new URL(START);
const RELEASES = "https://api.github.com/repos/artcoderd/Clipsklk/releases?per_page=20";
const DOWNLOAD_PAGE = `${START}/descargar`;

// Sites that must open inside the app so the login/payment comes back to it
// (connecting Facebook/Instagram/TikTok, Google sign-in, Stripe checkout).
const IN_APP_HOSTS = [
  "facebook.com", "instagram.com", "tiktok.com", "accounts.google.com", "google.com",
  "checkout.stripe.com", "billing.stripe.com", "js.stripe.com", "hooks.stripe.com",
];

function isOurs(url) {
  try {
    const u = new URL(url);
    if (u.origin === HOME.origin) return true;
    const base = HOME.hostname.replace(/^www\./, "");
    return u.protocol === "https:" && (u.hostname === base || u.hostname.endsWith(`.${base}`));
  } catch {
    return false;
  }
}

function inApp(url) {
  if (isOurs(url)) return true;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && IN_APP_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

function openOutside(url) {
  try {
    const u = new URL(url);
    if (["https:", "http:", "mailto:"].includes(u.protocol)) shell.openExternal(u.toString());
  } catch { /* ignore malformed links */ }
}

// ------------------------------------------------------------- window size & position
const stateFile = () => path.join(app.getPath("userData"), "window.json");
function loadState() {
  try { return JSON.parse(fs.readFileSync(stateFile(), "utf8")); } catch { return {}; }
}
function saveState(win) {
  try {
    const b = win.getNormalBounds();
    fs.writeFileSync(stateFile(), JSON.stringify({ ...b, maximized: win.isMaximized() }));
  } catch { /* not important */ }
}

let win = null;

function offline(target) {
  win.loadFile(path.join(__dirname, "offline.html"), { query: { to: target || START } });
}

function createWindow() {
  const s = loadState();
  win = new BrowserWindow({
    width: s.width || 1280, height: s.height || 860, x: s.x, y: s.y,
    minWidth: 380, minHeight: 600,
    title: "Clipeo",
    backgroundColor: "#0b0614",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: true,
    },
  });
  if (s.maximized) win.maximize();
  win.once("ready-to-show", () => win.show());
  win.on("close", () => saveState(win));

  const wc = win.webContents;
  wc.setUserAgent(`${wc.getUserAgent()} ClipeoDesktop/${app.getVersion()}`);

  // Links: Clipeo (and logins/payments) stay in the app; everything else opens in the browser.
  wc.setWindowOpenHandler(({ url }) => {
    if (isOurs(url)) { wc.loadURL(url); return { action: "deny" }; }
    if (inApp(url)) {
      return { action: "allow", overrideBrowserWindowOptions: { width: 620, height: 760, parent: win, autoHideMenuBar: true } };
    }
    openOutside(url);
    return { action: "deny" };
  });
  wc.on("will-navigate", (e, url) => {
    if (url.startsWith("file:")) return;               // the offline screen
    if (!inApp(url)) { e.preventDefault(); openOutside(url); }
  });
  wc.on("did-fail-load", (_e, code, _desc, url, isMain) => {
    // -3 = aborted (a normal redirect/cancel), not a connection problem
    if (isMain && code !== -3 && !url.startsWith("file:")) offline(url);
  });
  wc.on("render-process-gone", () => offline(START));

  wc.loadURL(START);
}

// ------------------------------------------------------------- downloads (clips) with progress
function setupDownloads() {
  session.defaultSession.on("will-download", (_e, item) => {
    item.on("updated", () => {
      const total = item.getTotalBytes();
      if (win && total > 0) win.setProgressBar(item.getReceivedBytes() / total);
    });
    item.once("done", (_ev, state) => {
      if (win) win.setProgressBar(-1);
      if (state === "completed" && Notification.isSupported()) {
        const n = new Notification({ title: "Descarga lista", body: path.basename(item.getSavePath()) });
        n.on("click", () => shell.showItemInFolder(item.getSavePath()));
        n.show();
      }
    });
  });
}

// Only what Clipeo uses: notifications, clipboard and full screen (video preview).
function setupPermissions() {
  const allowed = new Set(["notifications", "clipboard-read", "clipboard-sanitized-write", "fullscreen"]);
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
    cb(isOurs(wc.getURL()) && allowed.has(permission));
  });
}

// ------------------------------------------------------------- menu (Spanish)
function buildMenu() {
  const mac = process.platform === "darwin";
  const go = (p) => () => win && win.loadURL(`${START}${p}`);
  const template = [
    ...(mac ? [{
      label: "Clipeo",
      submenu: [
        { role: "about", label: "Acerca de Clipeo" },
        { label: "Buscar actualizaciones…", click: () => checkForUpdates(true) },
        { type: "separator" },
        { role: "hide", label: "Ocultar Clipeo" }, { role: "hideOthers", label: "Ocultar otros" }, { role: "unhide", label: "Mostrar todo" },
        { type: "separator" },
        { role: "quit", label: "Salir de Clipeo" },
      ],
    }] : [{
      label: "Archivo",
      submenu: [{ role: "quit", label: "Salir" }],
    }]),
    {
      label: "Editar",
      submenu: [
        { role: "undo", label: "Deshacer" }, { role: "redo", label: "Rehacer" }, { type: "separator" },
        { role: "cut", label: "Cortar" }, { role: "copy", label: "Copiar" }, { role: "paste", label: "Pegar" },
        { role: "selectAll", label: "Seleccionar todo" },
      ],
    },
    {
      label: "Ir",
      submenu: [
        { label: "Inicio", accelerator: "CmdOrCtrl+1", click: go("/") },
        { label: "Editor automático", accelerator: "CmdOrCtrl+2", click: go("/auto") },
        { label: "Mis clips", accelerator: "CmdOrCtrl+3", click: go("/clips") },
        { label: "Publicar", accelerator: "CmdOrCtrl+4", click: go("/publicar") },
        { type: "separator" },
        { label: "Atrás", accelerator: mac ? "Cmd+[" : "Alt+Left", click: () => win && win.webContents.navigationHistory.goBack() },
        { label: "Adelante", accelerator: mac ? "Cmd+]" : "Alt+Right", click: () => win && win.webContents.navigationHistory.goForward() },
      ],
    },
    {
      label: "Ver",
      submenu: [
        { role: "reload", label: "Recargar" }, { role: "forceReload", label: "Recargar sin caché" },
        { type: "separator" },
        { role: "resetZoom", label: "Tamaño normal" }, { role: "zoomIn", label: "Acercar" }, { role: "zoomOut", label: "Alejar" },
        { type: "separator" },
        { role: "togglefullscreen", label: "Pantalla completa" },
      ],
    },
    { role: "windowMenu", label: "Ventana" },
    {
      role: "help", label: "Ayuda",
      submenu: [
        { label: "Soporte", click: go("/soporte") },
        ...(mac ? [] : [{ label: "Buscar actualizaciones…", click: () => checkForUpdates(true) }]),
        { label: "Abrir Clipeo en el navegador", click: () => shell.openExternal(START) },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ------------------------------------------------------------- new versions
function newer(a, b) {   // is version a newer than b? ("1.2.0" vs "1.1.9")
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

async function checkForUpdates(manual = false) {
  try {
    const r = await net.fetch(RELEASES, { headers: { Accept: "application/vnd.github+json" } });
    if (!r.ok) throw new Error(String(r.status));
    const rel = (await r.json()).find((x) => !x.draft && !x.prerelease && /^desktop-v\d/.test(x.tag_name));
    const latest = rel ? rel.tag_name.replace(/^desktop-v/, "") : null;
    if (latest && newer(latest, app.getVersion())) {
      const { response } = await dialog.showMessageBox(win, {
        type: "info", buttons: ["Descargar", "Más tarde"], defaultId: 0, cancelId: 1,
        message: `Hay una nueva versión de Clipeo (${latest})`,
        detail: "Descárgala e instálala encima de esta. Tus datos se mantienen.",
      });
      if (response === 0) shell.openExternal(DOWNLOAD_PAGE);
    } else if (manual) {
      dialog.showMessageBox(win, { type: "info", message: "Tienes la última versión", detail: `Clipeo ${app.getVersion()}` });
    }
  } catch {
    if (manual) dialog.showMessageBox(win, { type: "warning", message: "No pudimos buscar actualizaciones", detail: "Revisa tu conexión e inténtalo de nuevo." });
  }
}

// ------------------------------------------------------------- start
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.setAboutPanelOptions({ applicationName: "Clipeo", copyright: "clipeo.us", website: START });
  app.whenReady().then(() => {
    if (process.platform === "win32") app.setAppUserModelId("us.clipeo.desktop");
    setupPermissions();
    setupDownloads();
    buildMenu();
    createWindow();
    if (!process.env.CLIPEO_NO_UPDATE_CHECK) {
      setTimeout(() => checkForUpdates(false), 8000);
      setInterval(() => checkForUpdates(false), 6 * 60 * 60 * 1000);
    }
    app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
}
