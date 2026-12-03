// Clipeo para PC y Mac: installers built by .github/workflows/desktop.yml and published
// as a GitHub release. The app works fully on the customer's computer once activated
// with a code (see api/app/routers/desktop.py).
export const DESKTOP_BASE = "https://github.com/artcoderd/Clipsklk/releases/latest/download";

export type DesktopOS = "mac" | "win";
export type DesktopOffer = { price_label: string; devices: number };

export const DESKTOP_FILES: Record<DesktopOS, { file: string; name: string; sub: string; icon: string }> = {
  // The Intel build also runs on Apple M1–M4 (macOS translates it with Rosetta). GitHub has
  // had no Apple-chip build machines free; when Clipeo-Mac-Apple.dmg exists it can be offered here.
  mac: { file: "Clipeo-Mac-Intel.dmg", name: "Mac", sub: "Intel y Apple M1, M2, M3 y M4 · macOS 12+", icon: "🍎" },
  win: { file: "Clipeo-Windows.exe", name: "Windows", sub: "Windows 10 y 11 (64 bits)", icon: "🪟" },
};

export const desktopUrl = (os: DesktopOS) => `${DESKTOP_BASE}/${DESKTOP_FILES[os].file}`;
