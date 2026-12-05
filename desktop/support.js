// Soporte de Clipeo para PC y Mac: the support report, a quick performance check and
// saving reactions (Reacción) as MP4 into the customer's Videos/Clipeo folder.
const { execFile } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { locate } = require("./engine");

// Anything that looks like a key or a password never goes into the report.
const SECRET = [
  /\b(?:sk|pk|rk)-[A-Za-z0-9_-]{12,}/g,                   // OpenAI/Anthropic/Stripe style keys
  /\bAIza[0-9A-Za-z_-]{20,}/g,                          // Google keys
  /\b\d{6,12}:AA[0-9A-Za-z_-]{20,}/g,                   // Telegram bot tokens
  /((?:key|token|secret|password|passwd|authorization|cookie)["']?\s*[:=]\s*["']?)[^\s"',;]+/gi,
  /(x-clipeo-local:\s*)\S+/gi,
];
function scrub(text) {
  return SECRET.reduce((t, re) => t.replace(re, (m, p1) => (typeof p1 === "string" && m.startsWith(p1) ? `${p1}[oculto]` : "[oculto]")), text);
}

function tail(file, lines = 400) {
  try {
    const buf = fs.readFileSync(file);
    const text = buf.subarray(Math.max(0, buf.length - 400_000)).toString("utf8");
    return text.split(/\r?\n/).slice(-lines).join("\n");
  } catch {
    return "(no existe)";
  }
}

function freeDisk(dir) {
  try {
    const s = fs.statfsSync(dir);
    return { free: s.bavail * s.bsize, total: s.blocks * s.bsize };
  } catch {
    return null;
  }
}

const gb = (n) => `${(n / 1e9).toFixed(1)} GB`;

async function diagnose({ app, local }) {
  const total = os.totalmem(), free = os.freemem();
  const cpus = os.cpus();
  const dir = local ? local.videosDir : app.getPath("videos");
  const disk = freeDisk(fs.existsSync(dir) ? dir : os.homedir());
  let gpu = null;
  try {
    const info = await app.getGPUInfo("basic");
    gpu = (info.gpuDevice || []).map((d) => d.deviceString || `${d.vendorId}:${d.deviceId}`).filter(Boolean).join(", ") || null;
  } catch { /* not important */ }
  const tips = [];
  if (total < 8e9) tips.push("Tu computadora tiene menos de 8 GB de memoria: haz los clips de uno en uno y cierra otros programas mientras Clipeo trabaja.");
  else if (free < 1.5e9) tips.push("Queda poca memoria libre: cierra programas que no uses (navegadores con muchas pestañas, juegos) mientras Clipeo trabaja.");
  if (cpus.length < 4) tips.push("Tu procesador tiene pocos núcleos: los clips tardan más. Mejor videos cortos o pocos clips a la vez.");
  if (disk && disk.free < 10e9) tips.push(`Queda poco espacio en el disco (${gb(disk.free)}): borra proyectos viejos o mueve clips a otro disco.`);
  if (app.runningUnderARM64Translation) tips.push("Tu Mac tiene chip Apple y Clipeo corre con Rosetta: funciona bien; cuando salga la versión nativa, la actualización te la instala sola.");
  if (!tips.length) tips.push("Todo se ve bien: tu computadora tiene memoria, procesador y espacio suficientes para Clipeo.");
  return {
    memory: { total, free }, cpu: { model: cpus[0] ? cpus[0].model.trim() : "", cores: cpus.length },
    disk, gpu, system: `${os.type()} ${os.release()} (${process.arch})`, tips,
  };
}

async function writeReport({ app, local, updater }) {
  const d = await diagnose({ app, local });
  const data = app.getPath("userData");
  const engineDir = local ? local.dataDir : path.join(data, "engine");
  const lines = [
    "==== Clipeo para PC y Mac · informe para soporte ====",
    `Fecha: ${new Date().toISOString()}`,
    `Versión: ${app.getVersion()} · ${process.platform} ${process.arch}${app.runningUnderARM64Translation ? " (Rosetta)" : ""}`,
    `Sistema: ${d.system}`,
    `Procesador: ${d.cpu.model} · ${d.cpu.cores} núcleos`,
    `Memoria: ${gb(d.memory.total)} (libre ${gb(d.memory.free)})`,
    `Disco de los videos: ${d.disk ? `${gb(d.disk.free)} libres de ${gb(d.disk.total)}` : "?"}`,
    `Tarjeta de video: ${d.gpu || "?"}`,
    `Actualización: ${updater ? JSON.stringify({ status: updater.state.status, latest: updater.state.latest }) : "-"}`,
    `Motor en marcha: ${local && local.url ? "sí" : "no"}`,
    "",
    "==== clipeo.log (la app) ====", tail(path.join(data, "clipeo.log")),
    "", "==== engine.log (motor) ====", tail(path.join(engineDir, "engine.log"), 600),
    "", "==== web.log ====", tail(path.join(engineDir, "web.log"), 150),
  ];
  const name = `Informe-Clipeo-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.txt`;
  const dir = app.getPath("downloads");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  fs.writeFileSync(file, scrub(lines.join("\n")));
  return file;
}

function ffmpegPath() {
  try {
    const dir = locate(require("electron").app).ffmpegDir;
    const exe = path.join(dir, process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
    if (fs.existsSync(exe)) return exe;
  } catch { /* outside the app (tests) */ }
  return "ffmpeg";
}

// A reaction recorded in the page (WebM from the browser) becomes an MP4 that every
// social network accepts, in Videos/Clipeo/Reacciones.
function saveReaction(videosDir, name, bytes) {
  const dir = path.join(videosDir, "Reacciones");
  fs.mkdirSync(dir, { recursive: true });
  const safe = (name.replace(/[^\p{L}\p{N} _-]+/gu, "").trim().slice(0, 60) || "Reaccion").replace(/\s+/g, " ");
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  const webm = path.join(dir, `.${safe}-${stamp}.webm`);
  const mp4 = path.join(dir, `${safe} ${stamp}.mp4`);
  fs.writeFileSync(webm, Buffer.from(bytes));
  return new Promise((resolve) => {
    execFile(ffmpegPath(), ["-hide_banner", "-v", "error", "-y", "-i", webm,
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30",
      "-c:a", "aac", "-b:a", "160k", "-ar", "44100", "-movflags", "+faststart", mp4],
    { windowsHide: true, maxBuffer: 1 << 20 }, (err) => {
      if (err) {
        // Keep what was recorded even if the conversion failed.
        const kept = path.join(dir, `${safe} ${stamp}.webm`);
        try { fs.renameSync(webm, kept); } catch { /* ignore */ }
        return resolve({ file: path.relative(videosDir, kept), converted: false });
      }
      fs.rmSync(webm, { force: true });
      resolve({ file: path.relative(videosDir, mp4), converted: true });
    });
  });
}

module.exports = { diagnose, writeReport, saveReaction, scrub };
