// Clipeo para PC y Mac: Clipeo completo en la computadora del cliente.
// Todo (videos, clips, base de datos) se guarda y se procesa aquí, sin minutos ni
// créditos y sin usar el servidor de Clipeo. clipeo.us solo se usa para el código
// de activación y para avisar de versiones nuevas.
const { app, BrowserWindow, Menu, Notification, dialog, ipcMain, net, session, shell } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const { Local, SESSION_COOKIE } = require("./engine");

// Activation codes and updates. CLIPEO_URL (development) opens that Clipeo instead of
// starting one on this computer.
const SITE = (process.env.CLIPEO_ACTIVATION_URL || "https://clipeo.us").replace(/\/$/, "");
const REMOTE = (process.env.CLIPEO_URL || "").replace(/\/$/, "");
let START = REMOTE;                 // the local Clipeo once started: http://127.0.0.1:<port>
let HOME = REMOTE ? new URL(REMOTE) : null;
let local = null;
const RELEASES = "https://api.github.com/repos/artcoderd/Clipsklk/releases?per_page=20";
const DOWNLOAD_PAGE = `${SITE}/descargar`;

// Sites that must open inside the app so the login/payment comes back to it
// (connecting Facebook/Instagram/TikTok, Google sign-in, Stripe checkout).
const IN_APP_HOSTS = [
  "facebook.com", "instagram.com", "tiktok.com", "accounts.google.com", "google.com",
  "checkout.stripe.com", "billing.stripe.com", "js.stripe.com", "hooks.stripe.com",
];

function isOurs(url) {
  try {
    return Boolean(HOME) && new URL(url).origin === HOME.origin;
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
let activated = false;      // the menu only opens Clipeo pages once the code was accepted

function offline(target) {
  if (!REMOTE) return void win.loadFile(path.join(__dirname, "starting.html"), { query: { error: "1" } });
  win.loadFile(path.join(__dirname, "offline.html"), { query: { to: target || START } });
}

// ------------------------------------------------------------- Clipeo on this computer
function logLine(msg) {
  try { fs.appendFileSync(path.join(app.getPath("userData"), "clipeo.log"), `${new Date().toISOString()} ${msg}\n`); } catch { /* ignore */ }
}

async function openClipeo() {
  if (REMOTE) return void win.loadURL(START);
  if (!local) {
    win.loadFile(path.join(__dirname, "starting.html"));
    local = new Local(app, logLine);
    local.onCrash = (name) => {
      logLine(`${name} stopped unexpectedly`);
      if (win && !win.isDestroyed()) offline();
    };
    try {
      START = await local.start();
      HOME = new URL(START);
      const token = await local.signIn();
      await session.defaultSession.cookies.set({ url: START, name: SESSION_COOKIE, value: token, httpOnly: true, sameSite: "lax" });
    } catch (e) {
      logLine(`start failed: ${e && e.stack ? e.stack : e} ${local.lastError}`);
      local.stop();
      local = null;
      return void offline();
    }
  }
  win.loadURL(START);
}

function restartClipeo() {
  if (local) local.stop();
  local = null;
  if (activated) openClipeo();
}

// ------------------------------------------------------------- activation code
// The app opens Clipeo only on activated computers: the buyer types the code the owner
// gave them (made in the Panel). The server can revoke it at any time.
const licenseFile = () => path.join(app.getPath("userData"), "license.json");
function loadLicense() {
  let lic = {};
  try { lic = JSON.parse(fs.readFileSync(licenseFile(), "utf8")); } catch { /* first start */ }
  if (!lic.device_id) {
    lic.device_id = crypto.randomUUID();
    saveLicense(lic);
  }
  return lic;
}
function saveLicense(lic) {
  try { fs.writeFileSync(licenseFile(), JSON.stringify(lic), { mode: 0o600 }); } catch { /* read-only disk */ }
}

async function callApi(pathname, body) {
  const r = await net.fetch(`${SITE}/api${pathname}`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  let data = null;
  try { data = await r.json(); } catch { /* empty */ }
  return { status: r.status, data };
}

// "ok" | "denied" | "offline"
async function checkActivation() {
  const lic = loadLicense();
  if (!lic.token) return "denied";
  try {
    const r = await callApi("/desktop/verify", { token: lic.token });
    if (r.status === 200) return "ok";
    if (r.status === 403) {
      saveLicense({ device_id: lic.device_id, was_active: true });
      return "denied";
    }
    return "offline";
  } catch {
    return "offline";
  }
}

function showActivation(reason = "") {
  activated = false;
  win.loadFile(path.join(__dirname, "activate.html"), { query: { reason } });
}

async function start() {
  const state = await checkActivation();
  const lic = loadLicense();
  activated = state === "ok" || (state === "offline" && Boolean(lic.token));
  if (activated) openClipeo();
  else showActivation(lic.was_active ? "revoked" : "");
}

function setupActivation() {
  ipcMain.handle("clipeo:activate", async (event, code) => {
    const from = event.senderFrame && event.senderFrame.url;
    if (!from || !from.startsWith("file:") || !from.includes("activate.html")) return { error: "forbidden" };
    const lic = loadLicense();
    try {
      const r = await callApi("/desktop/activate", {
        code: String(code || "").slice(0, 40), device_id: lic.device_id,
        device_name: require("node:os").hostname().slice(0, 120), platform: process.platform,
      });
      if (r.status !== 200) return { error: (r.data && r.data.detail) || "server" };
      saveLicense({ device_id: lic.device_id, token: r.data.token, code: r.data.code, was_active: true });
      activated = true;
      openClipeo();
      return { ok: true };
    } catch {
      return { error: "offline" };
    }
  });
  ipcMain.handle("clipeo:buy", () => shell.openExternal(`${SITE}/planes#pc`));
  ipcMain.handle("clipeo:restart", (event) => {
    const from = event.senderFrame && event.senderFrame.url;
    if (from && from.startsWith("file:") && from.includes("starting.html")) restartClipeo();
  });
  ipcMain.handle("clipeo:show-folder", () => {
    if (local) shell.openPath(local.videosDir);
  });
}

async function deactivateThisComputer() {
  const { response } = await dialog.showMessageBox(win, {
    type: "question", buttons: ["Desactivar", "Cancelar"], defaultId: 1, cancelId: 1,
    message: "¿Desactivar Clipeo en esta computadora?",
    detail: "Tu código queda libre para usarlo en otra computadora. Aquí tendrás que escribirlo de nuevo.",
  });
  if (response !== 0) return;
  const lic = loadLicense();
  if (lic.token) await callApi("/desktop/deactivate", { token: lic.token }).catch(() => null);
  saveLicense({ device_id: lic.device_id });
  showActivation("off");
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
  wc.on("render-process-gone", () => (REMOTE ? offline(START) : win.loadURL(START)));

  start();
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
  const go = (p) => () => win && activated && START && win.loadURL(`${START}${p}`);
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
        { label: "Mi cuenta (claves de IA)", accelerator: "CmdOrCtrl+4", click: go("/cuenta") },
        { type: "separator" },
        { label: "Abrir la carpeta de mis videos", click: () => local && shell.openPath(local.videosDir) },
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
        { label: "Página de Clipeo", click: () => shell.openExternal(SITE) },
        { type: "separator" },
        { label: "Desactivar esta computadora…", click: () => deactivateThisComputer() },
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
  app.setAboutPanelOptions({ applicationName: "Clipeo", copyright: "clipeo.us", website: SITE });
  app.on("will-quit", () => { if (local) local.stop(); });
  app.whenReady().then(() => {
    if (process.platform === "win32") app.setAppUserModelId("us.clipeo.desktop");
    setupPermissions();
    setupActivation();
    setupDownloads();
    buildMenu();
    createWindow();
    if (!process.env.CLIPEO_NO_UPDATE_CHECK) {
      setTimeout(() => checkForUpdates(false), 8000);
      setInterval(() => checkForUpdates(false), 6 * 60 * 60 * 1000);
    }
    // a revoked code locks the app even if it stays open
    setInterval(async () => {
      if (win && (await checkActivation()) === "denied" && !win.webContents.getURL().includes("activate.html")) showActivation("revoked");
    }, 6 * 60 * 60 * 1000);
    app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  // Closing the window quits (also on Mac): the engine must not keep running in the background.
  app.on("window-all-closed", () => app.quit());
}
