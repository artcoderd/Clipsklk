// electron-builder leaves every node_modules folder out of extraResources, but the
// website (Next.js standalone) needs its own. Copy it in after packing (before signing).
const fs = require("node:fs");
const path = require("node:path");

exports.default = async function afterPack(context) {
  const { appOutDir, electronPlatformName, packager } = context;
  const resources = electronPlatformName === "darwin"
    ? path.join(appOutDir, `${packager.appInfo.productFilename}.app`, "Contents", "Resources")
    : path.join(appOutDir, "resources");
  const from = path.join(__dirname, "..", "build", "local", "web", "node_modules");
  const to = path.join(resources, "web", "node_modules");
  if (!fs.existsSync(from)) throw new Error(`missing ${from}: build the website first`);
  fs.cpSync(from, to, { recursive: true, verbatimSymlinks: true });
  console.log(`  • copied website modules to ${to}`);
};
