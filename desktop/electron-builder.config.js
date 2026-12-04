// Installers of Clipeo para PC y Mac. Clipeo runs entirely on the customer's computer,
// so each installer carries the engine for its processor (built by PyInstaller, see
// api/clipeo-engine.spec), the website (Next.js standalone) and ffmpeg, all prepared
// in build/local/ by .github/workflows/desktop.yml:
//   Clipeo-Mac-Apple.dmg   Mac with Apple M1/M2/M3/M4
//   Clipeo-Mac-Intel.dmg   Mac with Intel
//   Clipeo-Windows.exe     Windows 10/11 (64 bits)
// Without Apple/Windows certificates the Mac app is signed "ad hoc" (required on Apple
// chips); add the certificates as GitHub secrets to sign for real (desktop/README.md).
const signing = Boolean(process.env.CSC_LINK);
const macName = process.argv.includes("--x64") ? "Clipeo-Mac-Intel.${ext}" : "Clipeo-Mac-Apple.${ext}";

module.exports = {
  appId: "us.clipeo.desktop",
  productName: "Clipeo",
  copyright: "Clipeo",
  directories: { output: "dist", buildResources: "build" },
  files: ["main.js", "engine.js", "updater.js", "support.js", "preload.js", "offline.html", "starting.html", "activate.html", "package.json"],
  afterPack: "./scripts/after-pack.js",
  extraResources: [
    { from: "build/local/engine", to: "engine", filter: ["**/*"] },
    { from: "build/local/web", to: "web", filter: ["**/*"] },   // + node_modules: scripts/after-pack.js
    { from: "build/local/ffmpeg", to: "ffmpeg", filter: ["**/*"] },
  ],
  mac: {
    target: ["dmg"],
    icon: "build/icon.png",
    category: "public.app-category.video",
    artifactName: macName,
    identity: signing ? undefined : "-",
    hardenedRuntime: signing,
    notarize: signing && Boolean(process.env.APPLE_ID),
    minimumSystemVersion: "13.4",
    // Reacción uses the camera and the microphone.
    extendInfo: {
      NSCameraUsageDescription: "Clipeo usa la cámara para grabar tus reacciones a los clips.",
      NSMicrophoneUsageDescription: "Clipeo usa el micrófono para grabar tu voz en las reacciones.",
    },
    entitlementsInherit: "build/entitlements.mac.plist",
    entitlements: "build/entitlements.mac.plist",
  },
  dmg: { title: "Clipeo", artifactName: macName },
  win: {
    target: ["nsis"],
    icon: "build/icon-win.png",
    artifactName: "Clipeo-Windows.${ext}",
  },
  nsis: {
    artifactName: "Clipeo-Windows.${ext}",
    oneClick: true,
    perMachine: false,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: "Clipeo",
  },
  linux: {
    target: ["AppImage"],
    icon: "build/icon.png",
    category: "Video",
    artifactName: "Clipeo-Linux-${arch}.${ext}",
  },
};
