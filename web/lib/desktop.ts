// Clipeo para PC y Mac: installers built by .github/workflows/desktop.yml and published
// as a GitHub release. The app works fully on the customer's computer once activated
// with a code (see api/app/routers/desktop.py).
export const DESKTOP_BASE = "https://github.com/artcoderd/Clipsklk/releases/latest/download";

export type DesktopOS = "mac" | "win";
export type DesktopOffer = { price_label: string; devices: number };

export const DESKTOP_FILES: Record<DesktopOS, { file: string; name: string; sub: string; icon: string }> = {
  // The Intel build also runs on Apple M1–M4 (macOS translates it with Rosetta). GitHub has
  // had no Apple-chip build machines free; when Clipeo-Mac-Apple.dmg exists it can be offered here.
  mac: { file: "Clipeo-Mac-Intel.dmg", name: "Mac", sub: "Intel y Apple M1, M2, M3 y M4 · macOS 13.4+", icon: "🍎" },
  win: { file: "Clipeo-Windows.exe", name: "Windows", sub: "Windows 10 y 11 (64 bits)", icon: "🪟" },
};

export const desktopUrl = (os: DesktopOS) => `${DESKTOP_BASE}/${DESKTOP_FILES[os].file}`;

// ---------------------------------------------------------------- inside the app
export type UpdateState = {
  status: "idle" | "checking" | "none" | "available" | "downloading" | "ready" | "error";
  current: string; latest?: string | null; progress?: number; size?: number; canInstall?: boolean;
  reason?: string | null; error?: string | null;
};
export type Diagnosis = {
  memory: { total: number; free: number }; cpu: { model: string; cores: number };
  disk: { free: number; total: number } | null; gpu: string | null; system: string; tips: string[];
};
export type DesktopBridge = {
  platform: string;
  info: () => Promise<{ version: string; platform: string; arch: string; rosetta: boolean; videos: string | null } | null>;
  checkUpdate: () => Promise<UpdateState | null>;
  updateState: () => Promise<UpdateState | null>;
  update: () => Promise<UpdateState | null>;
  onUpdate: (fn: (st: UpdateState) => void) => () => void;
  supportReport: () => Promise<{ file: string } | null>;
  diagnose: () => Promise<Diagnosis | null>;
  saveReaction: (name: string, bytes: ArrayBuffer) => Promise<{ file: string; converted: boolean } | null>;
  showFile: (file: string) => Promise<void>;
  showFolder: () => Promise<void>;
  siteInfo?: () => Promise<Record<string, unknown> | null>;
};

/** The PC/Mac app's bridge (desktop/preload.js), or null on the website and in older app
 * versions that don't have the newer functions. */
export function desktopBridge(): DesktopBridge | null {
  if (typeof window === "undefined") return null;
  const b = (window as unknown as { clipeoDesktop?: Partial<DesktopBridge> }).clipeoDesktop;
  return b && typeof b.info === "function" ? (b as DesktopBridge) : null;
}
