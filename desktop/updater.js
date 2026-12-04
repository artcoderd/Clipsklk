// Updates Clipeo para PC y Mac from inside the app: it downloads the new version from
// GitHub (release "desktop-v<version>") and puts it in place of this one, keeping the
// customer's data (activation, videos, database). No reinstalling by hand.
//
//   Windows  runs the new installer silently (/S) and opens Clipeo again.
//   Mac      copies the new Clipeo.app out of the .dmg; when this app closes, a small
//            script swaps the two and opens the new one (works without an Apple
//            certificate, which Electron's own updater would need).
//   Linux    opens the download page.
const { app, net } = require("electron");
const { spawn, execFile } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const REPO = "artcoderd/Clipsklk";
const RELEASES = `https://api.github.com/repos/${REPO}/releases?per_page=20`;

function newer(a, b) {   // is version a newer than b? ("1.2.0" vs "1.1.9")
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 1 << 20 }, (err, stdout, stderr) => (err ? reject(new Error(`${cmd}: ${stderr || err.message}`)) : resolve(stdout)));
  });
}

// The installer this computer needs, in order of preference.
function wantedFiles() {
  if (process.platform === "win32") return ["Clipeo-Windows.exe"];
  if (process.platform === "darwin") {
    // A Mac with Apple chip (also when this Intel build runs under Rosetta) gets the
    // native build when the release has it.
    const apple = process.arch === "arm64" || app.runningUnderARM64Translation;
    return apple ? ["Clipeo-Mac-Apple.dmg", "Clipeo-Mac-Intel.dmg"] : ["Clipeo-Mac-Intel.dmg"];
  }
  return [];
}

// Where this app is installed on a Mac: /Applications/Clipeo.app
function macBundle() {
  return path.resolve(process.execPath, "..", "..", "..");
}

class Updater {
  constructor(log) {
    this.log = log;
    this.state = { status: "idle", current: app.getVersion() };   // idle|checking|none|available|downloading|ready|error
    this.listeners = new Set();
    this.dir = path.join(app.getPath("userData"), "update");
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  set(patch) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) { try { fn(this.state); } catch { /* window closed */ } }
  }

  // Can this copy update itself? (not from the .dmg window, not a development run)
  get canInstall() {
    if (!app.isPackaged) return false;
    if (process.platform === "win32") return true;
    if (process.platform === "darwin") {
      const bundle = macBundle();
      if (!bundle.endsWith(".app")) return false;
      if (bundle.startsWith("/Volumes/") || bundle.includes("AppTranslocation")) return false;
      try { fs.accessSync(path.dirname(bundle), fs.constants.W_OK); return true; } catch { return false; }
    }
    return false;
  }

  async check() {
    if (["downloading", "ready"].includes(this.state.status)) return this.state;
    this.set({ status: "checking", error: null });
    try {
      const r = await net.fetch(RELEASES, { headers: { Accept: "application/vnd.github+json" } });
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
      const rel = (await r.json()).find((x) => !x.draft && !x.prerelease && /^desktop-v\d/.test(x.tag_name));
      const latest = rel ? rel.tag_name.replace(/^desktop-v/, "") : null;
      if (!latest || !newer(latest, app.getVersion())) {
        this.set({ status: "none", latest });
        return this.state;
      }
      const names = new Map((rel.assets || []).map((a) => [a.name, a]));
      const asset = wantedFiles().map((n) => names.get(n)).find(Boolean);
      this.release = { version: latest, asset };
      this.set({
        status: "available", latest, notes: (rel.body || "").slice(0, 1200),
        size: asset ? asset.size : 0, canInstall: Boolean(asset) && this.canInstall,
        reason: !asset ? "no_file" : this.canInstall ? null
          : process.platform === "darwin" ? "move_to_applications" : "manual",
      });
    } catch (e) {
      this.log(`update check failed: ${e.message}`);
      this.set({ status: "error", error: "offline" });
    }
    return this.state;
  }

  async download() {
    if (this.state.status === "downloading" || this.state.status === "ready") return;
    if (!this.release || !this.release.asset || !this.canInstall) throw new Error("not available");
    const { asset, version } = this.release;
    fs.rmSync(this.dir, { recursive: true, force: true });
    fs.mkdirSync(this.dir, { recursive: true });
    const file = path.join(this.dir, asset.name);
    this.set({ status: "downloading", progress: 0, error: null });
    try {
      const r = await net.fetch(asset.browser_download_url);
      if (!r.ok || !r.body) throw new Error(`download ${r.status}`);
      const total = Number(r.headers.get("content-length")) || asset.size || 0;
      const out = fs.createWriteStream(file);
      let got = 0, lastPct = -1;
      const reader = r.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        got += value.length;
        if (!out.write(Buffer.from(value))) await new Promise((res) => out.once("drain", res));
        const pct = total ? Math.floor((got / total) * 100) : 0;
        if (pct !== lastPct) { lastPct = pct; this.set({ progress: pct }); }
      }
      await new Promise((res, rej) => out.end((err) => (err ? rej(err) : res())));
      if (asset.size && fs.statSync(file).size !== asset.size) throw new Error("incomplete download");
      if (process.platform === "darwin") await this.prepareMac(file);
      this.ready = { version, file };
      this.set({ status: "ready", progress: 100 });
      this.log(`update ${version} downloaded`);
    } catch (e) {
      this.log(`update download failed: ${e.stack || e}`);
      this.set({ status: "error", error: "download" });
    }
  }

  // Copies Clipeo.app out of the .dmg (checked: it opens and is signed) next to the download.
  async prepareMac(dmg) {
    const mount = path.join(this.dir, "mnt");
    fs.mkdirSync(mount, { recursive: true });
    await run("hdiutil", ["attach", dmg, "-nobrowse", "-noautoopen", "-readonly", "-mountpoint", mount]);
    try {
      const src = path.join(mount, "Clipeo.app");
      if (!fs.existsSync(src)) throw new Error("Clipeo.app not in the dmg");
      await run("ditto", [src, path.join(this.dir, "Clipeo.app")]);
    } finally {
      await run("hdiutil", ["detach", mount, "-force"]).catch(() => {});
    }
    await run("codesign", ["--verify", "--deep", path.join(this.dir, "Clipeo.app")]);
    fs.rmSync(dmg, { force: true });
  }

  // Starts the swap; the caller quits the app right after. reopen=false when installing
  // on a normal quit (the customer closed Clipeo).
  install(reopen = true) {
    if (!this.ready || this.installing) return false;
    this.installing = true;
    this.log(`installing update ${this.ready.version}`);
    if (process.platform === "win32") {
      const args = ["--updated", "/S"];
      if (reopen) args.push("--force-run");
      spawn(this.ready.file, args, { detached: true, stdio: "ignore", windowsHide: true }).unref();
      return true;
    }
    if (process.platform === "darwin") {
      const script = path.join(this.dir, "swap.sh");
      fs.writeFileSync(script, [
        "#!/bin/bash",
        '# Waits for Clipeo to close, puts the new Clipeo.app in place and opens it.',
        'PID="$1"; OLD="$2"; NEW="$3"; REOPEN="$4"; LOG="$5"',
        "for i in $(seq 1 120); do kill -0 \"$PID\" 2>/dev/null || break; sleep 0.5; done",
        "sleep 1",
        'echo "$(date) swapping $OLD" >> "$LOG"',
        'rm -rf "$OLD.old"',
        'if mv "$OLD" "$OLD.old" && ditto "$NEW" "$OLD"; then rm -rf "$OLD.old" "$NEW"; echo "$(date) updated" >> "$LOG";',
        'else rm -rf "$OLD"; mv "$OLD.old" "$OLD"; echo "$(date) update failed, kept the old version" >> "$LOG"; fi',
        'xattr -dr com.apple.quarantine "$OLD" 2>/dev/null',
        '[ "$REOPEN" = 1 ] && open "$OLD"',
        "exit 0",
      ].join("\n"), { mode: 0o755 });
      spawn("/bin/bash", [script, String(process.pid), macBundle(), path.join(this.dir, "Clipeo.app"), reopen ? "1" : "0",
        path.join(app.getPath("userData"), "clipeo.log")], { detached: true, stdio: "ignore" }).unref();
      return true;
    }
    return false;
  }
}

module.exports = { Updater, newer };
