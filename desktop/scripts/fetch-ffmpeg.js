// Downloads ffmpeg + ffprobe for the computer the app is built for into build/local/ffmpeg.
//   node scripts/fetch-ffmpeg.js [platform] [arch]      (defaults: this computer)
// Static builds published by the ffmpeg-static project (with libass for the subtitles).
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const VERSION = "b6.1.1";
const platform = process.argv[2] || process.platform;
const arch = process.argv[3] || process.arch;
const out = path.join(__dirname, "..", "build", "local", "ffmpeg");

async function get(name) {
  const url = `https://github.com/eugeneware/ffmpeg-static/releases/download/${VERSION}/${name}-${platform}-${arch}.gz`;
  const r = await fetch(url, { redirect: "follow" });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const file = path.join(out, name + (platform === "win32" ? ".exe" : ""));
  fs.writeFileSync(file, zlib.gunzipSync(Buffer.from(await r.arrayBuffer())));
  fs.chmodSync(file, 0o755);
  console.log(`${file} (${(fs.statSync(file).size / 1e6).toFixed(1)} MB)`);
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  await get("ffmpeg");
  await get("ffprobe");
})().catch((e) => { console.error(e); process.exit(1); });
