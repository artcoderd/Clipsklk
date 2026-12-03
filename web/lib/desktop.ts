// Clipeo para PC y Mac: installers built by .github/workflows/desktop.yml and published
// as a GitHub release. The app works fully on the customer's computer once activated
// with a code (see api/app/routers/desktop.py).
export const DESKTOP_BASE = "https://github.com/artcoderd/Clipsklk/releases/latest/download";

export type DesktopOS = "mac" | "macintel" | "win";
export type DesktopOffer = { price_label: string; devices: number };

export const DESKTOP_FILES: Record<DesktopOS, { file: string; name: string; sub: string; icon: string }> = {
  mac: { file: "Clipeo-Mac-Apple.dmg", name: "Mac (Apple M1–M4)", sub: "Mac con chip Apple M1, M2, M3 o M4 · macOS 12+", icon: "🍎" },
  macintel: { file: "Clipeo-Mac-Intel.dmg", name: "Mac (Intel)", sub: "Mac con procesador Intel · macOS 12+", icon: "🍏" },
  win: { file: "Clipeo-Windows.exe", name: "Windows", sub: "Windows 10 y 11 (64 bits)", icon: "🪟" },
};

export const desktopUrl = (os: DesktopOS) => `${DESKTOP_BASE}/${DESKTOP_FILES[os].file}`;
