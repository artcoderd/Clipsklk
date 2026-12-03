// Installers: Mac (one file for Intel and Apple M1/M2/M3/M4) and Windows (x64 and ARM).
// Without Apple/Windows signing certificates the app is still signed "ad hoc" on Mac
// (required on Apple chips); add the certificates as GitHub secrets to sign for real
// (see desktop/README.md).
const signing = Boolean(process.env.CSC_LINK);

module.exports = {
  appId: "us.clipeo.desktop",
  productName: "Clipeo",
  copyright: "Clipeo",
  directories: { output: "dist", buildResources: "build" },
  files: ["main.js", "preload.js", "offline.html", "activate.html", "package.json"],
  mac: {
    target: [{ target: "dmg", arch: ["universal"] }],
    icon: "build/icon.png",
    category: "public.app-category.video",
    artifactName: "Clipeo-Mac.${ext}",
    identity: signing ? undefined : "-",
    hardenedRuntime: signing,
    notarize: signing && Boolean(process.env.APPLE_ID),
  },
  dmg: { title: "Clipeo", artifactName: "Clipeo-Mac.${ext}" },
  win: {
    target: ["nsis"],
    icon: "build/icon-win.png",
    artifactName: "Clipeo-Windows-${arch}.${ext}",
  },
  nsis: {
    artifactName: "Clipeo-Windows-${arch}.${ext}",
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
