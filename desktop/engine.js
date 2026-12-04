// Clipeo para PC y Mac: everything runs on this computer.
//
//   engine   the Clipeo API + video worker (Python, bundled with PyInstaller), SQLite database
//   web      the Clipeo website (Next.js standalone server, run by Electron's own Node)
//   proxy    one local address for the window: /api/* -> engine, everything else -> web
//
// The three listen on 127.0.0.1 only, on free ports picked at start. Videos and clips are
// kept in the user's Videos/Clipeo folder; the database and models in the app data folder.
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

const SESSION_COOKIE = "clipeo_session";

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

function waitFor(url, ms, isDead) {
  const until = Date.now() + ms;
  return new Promise((resolve, reject) => {
    const tick = () => {
      if (isDead()) return reject(new Error("exited"));
      const req = http.get(url, (res) => { res.resume(); res.statusCode < 500 ? resolve() : retry(); });
      req.on("error", retry);
      req.setTimeout(2000, () => req.destroy());
    };
    const retry = () => (Date.now() > until ? reject(new Error("timeout")) : setTimeout(tick, 400));
    tick();
  });
}

// Where the bundled pieces are: inside the installed app, or (for development) from env.
function locate(app) {
  const res = app.isPackaged ? process.resourcesPath : path.join(__dirname, "build", "local");
  const exe = process.platform === "win32" ? ".exe" : "";
  const engineCmd = process.env.CLIPEO_ENGINE_CMD
    ? process.env.CLIPEO_ENGINE_CMD.split(" ")
    : [path.join(res, "engine", `clipeo-engine${exe}`)];
  return {
    engineCmd,
    webDir: process.env.CLIPEO_WEB_DIR || path.join(res, "web"),
    ffmpegDir: process.env.CLIPEO_FFMPEG_DIR || path.join(res, "ffmpeg"),
  };
}

class Local {
  constructor(app, log) {
    this.app = app;
    this.log = log;
    this.children = [];
    this.secret = crypto.randomBytes(32).toString("hex");
    this.dead = new Set();
    this.lastError = "";
  }

  get videosDir() {
    return process.env.CLIPEO_VIDEOS || path.join(this.app.getPath("videos"), "Clipeo");
  }

  get dataDir() {
    return process.env.CLIPEO_DATA || path.join(this.app.getPath("userData"), "engine");
  }

  run(name, cmd, args, env) {
    const logFile = path.join(this.dataDir, `${name}.log`);
    const out = fs.openSync(logFile, "a");
    const child = spawn(cmd, args, {
      env: { ...process.env, ...env }, stdio: ["ignore", out, out], windowsHide: true,
    });
    child.on("exit", (code) => {
      this.dead.add(name);
      this.log(`${name} exited (${code})`);
      if (!this.stopping && this.onCrash) this.onCrash(name);
    });
    child.on("error", (e) => { this.lastError = String(e); this.dead.add(name); });
    this.children.push(child);
    return child;
  }

  async start() {
    const where = locate(this.app);
    fs.mkdirSync(this.dataDir, { recursive: true });
    fs.mkdirSync(this.videosDir, { recursive: true });
    const [enginePort, webPort] = [await freePort(), await freePort()];
    this.engineUrl = `http://127.0.0.1:${enginePort}`;
    this.webUrl = `http://127.0.0.1:${webPort}`;

    const pathSep = process.platform === "win32" ? ";" : ":";
    this.run("engine", where.engineCmd[0], where.engineCmd.slice(1), {
      CLIPEO_DATA: this.dataDir, CLIPEO_VIDEOS: this.videosDir, CLIPEO_PORT: String(enginePort),
      CLIPEO_LOCAL_SECRET: this.secret, PATH: `${where.ffmpegDir}${pathSep}${process.env.PATH || ""}`,
      PYTHONUNBUFFERED: "1", PYTHONIOENCODING: "utf-8",
    });
    this.run("web", process.execPath, [path.join(where.webDir, "server.js")], {
      ELECTRON_RUN_AS_NODE: "1", NODE_ENV: "production", PORT: String(webPort), HOSTNAME: "127.0.0.1",
      API_URL: this.engineUrl, SESSION_COOKIE_NAME: SESSION_COOKIE, NEXT_TELEMETRY_DISABLED: "1",
    });
    this.url = await this.startProxy();
    // First start unpacks the engine and creates the database: give it time.
    await waitFor(`${this.engineUrl}/health`, 180000, () => this.dead.has("engine"));
    await waitFor(`${this.webUrl}/login`, 60000, () => this.dead.has("web"));
    return this.url;
  }

  // One origin for the window, so cookies and /api work exactly like on clipeo.us.
  startProxy() {
    const engine = new URL(this.engineUrl), web = new URL(this.webUrl);
    this.proxy = http.createServer((req, res) => {
      const api = req.url === "/api" || req.url.startsWith("/api/");
      const to = api ? engine : web;
      const headers = { ...req.headers, host: to.host };
      const up = http.request({
        host: to.hostname, port: to.port, method: req.method, headers,
        path: api ? req.url.slice(4) || "/" : req.url,
      }, (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      });
      up.on("error", () => {
        if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
        res.end("Clipeo se está iniciando…");
      });
      req.pipe(up);
      res.on("close", () => up.destroy());
    });
    this.proxy.keepAliveTimeout = 30000;
    return new Promise((resolve) => {
      this.proxy.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${this.proxy.address().port}`));
    });
  }

  // The window signs in as the one local user; the secret never leaves this process.
  signIn() {
    return new Promise((resolve, reject) => {
      const u = new URL(`${this.engineUrl}/auth/local-session`);
      const req = http.request({ host: u.hostname, port: u.port, path: u.pathname, method: "POST",
                                 headers: { "x-clipeo-local": this.secret, "content-length": 0 } }, (res) => {
        res.resume();
        const raw = [].concat(res.headers["set-cookie"] || []).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
        if (res.statusCode !== 200 || !raw) return reject(new Error(`sign-in ${res.statusCode}`));
        resolve(decodeURIComponent(raw.split(";")[0].slice(SESSION_COOKIE.length + 1)));
      });
      req.on("error", reject);
      req.end();
    });
  }

  stop() {
    this.stopping = true;
    if (this.proxy) this.proxy.close();
    for (const c of this.children) {
      if (c.exitCode !== null) continue;
      if (process.platform === "win32") {
        spawn("taskkill", ["/pid", String(c.pid), "/T", "/F"], { windowsHide: true });   // ffmpeg children too
      } else {
        c.kill("SIGTERM");
      }
    }
  }
}

module.exports = { Local, SESSION_COOKIE, locate };
