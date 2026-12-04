/** Glossy 3D app-style icons (generic glyphs, brand colours). */
export type IconKind =
  | "facebook" | "instagram" | "tiktok" | "telegram" | "youtube" | "whatsapp" | "email" | "megaphone"
  | "money" | "support" | "projects" | "publish" | "plan" | "bot" | "live" | "video" | "music" | "frame"
  | "logo" | "sound" | "style" | "trash" | "x" | "store" | "magic" | "camera";

const BG: Record<IconKind, string> = {
  facebook: "linear-gradient(145deg,#4f8cff,#1d4ed8)",
  instagram: "linear-gradient(45deg,#fdd835,#f97316 30%,#e1306c 60%,#8b5cf6)",
  tiktok: "linear-gradient(145deg,#2b2b2b,#050505)",
  telegram: "linear-gradient(145deg,#4fc3f7,#0284c7)",
  youtube: "linear-gradient(145deg,#ff5a5a,#c81e1e)",
  whatsapp: "linear-gradient(145deg,#4ade80,#16a34a)",
  email: "linear-gradient(145deg,#a5b4fc,#6366f1)",
  megaphone: "linear-gradient(145deg,#fcd34d,#f59e0b)",
  money: "linear-gradient(145deg,#fb7185,#f97316)",
  support: "linear-gradient(145deg,#fdba74,#f43f5e)",
  projects: "linear-gradient(145deg,#c084fc,#7c3aed)",
  publish: "linear-gradient(145deg,#f472b6,#db2777)",
  plan: "linear-gradient(145deg,#5eead4,#0d9488)",
  bot: "linear-gradient(145deg,#67e8f9,#0891b2)",
  live: "linear-gradient(145deg,#f87171,#dc2626)",
  video: "linear-gradient(145deg,#93c5fd,#3b82f6)",
  music: "linear-gradient(145deg,#f0abfc,#c026d3)",
  frame: "linear-gradient(145deg,#fde68a,#d97706)",
  logo: "linear-gradient(145deg,#c4b5fd,#7c3aed)",
  sound: "linear-gradient(145deg,#86efac,#059669)",
  style: "linear-gradient(145deg,#fda4af,#e11d48)",
  trash: "linear-gradient(145deg,#fca5a5,#b91c1c)",
  x: "linear-gradient(145deg,#3f3f46,#09090b)",
  store: "linear-gradient(145deg,#fcd34d,#ea580c)",
  magic: "linear-gradient(145deg,#a78bfa,#db2777)",
  camera: "linear-gradient(145deg,#fb7185,#a855f7)",
};

const W = { fill: "none", stroke: "#fff", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

function Glyph({ kind }: { kind: IconKind }) {
  switch (kind) {
    case "facebook":
      return <path d="M13.5 21v-7h2.4l.4-2.8h-2.8V9.4c0-.8.3-1.4 1.4-1.4h1.5V5.5a19 19 0 0 0-2.2-.1c-2.2 0-3.7 1.3-3.7 3.8v2H8.1V14h2.4v7z" fill="#fff" />;
    case "instagram":
      return <g {...W}><rect x="4.5" y="4.5" width="15" height="15" rx="4.5" /><circle cx="12" cy="12" r="3.5" /><circle cx="16.6" cy="7.4" r=".6" fill="#fff" /></g>;
    case "tiktok":
      return <g><path d="M14.5 4v9.6a3.4 3.4 0 1 1-3-3.4" {...W} stroke="#25f4ee" transform="translate(-.8 .6)" />
        <path d="M14.5 4v9.6a3.4 3.4 0 1 1-3-3.4" {...W} stroke="#fe2c55" transform="translate(.8 -.4)" />
        <path d="M14.5 4v9.6a3.4 3.4 0 1 1-3-3.4M14.5 4c.4 2.2 1.8 3.4 4 3.6" {...W} /></g>;
    case "telegram":
      return <path d="M4.5 11.6 18.6 6c.7-.3 1.3.2 1.1 1.2l-2.4 11.2c-.2.8-.7 1-1.4.6l-3.6-2.7-1.8 1.7c-.2.2-.4.4-.8.4l.3-3.7 6.6-6c.3-.3-.1-.4-.4-.2l-8.2 5.2-3.5-1.1c-.8-.2-.8-.8.2-1.2z" fill="#fff" />;
    case "youtube":
      return <path d="M10 8.6v6.8l5.8-3.4z" fill="#fff" />;
    case "whatsapp":
      return <g><path d="M5.2 18.8 6.1 15.6A7.4 7.4 0 1 1 9 18.1z" {...W} /><path d="M9.6 9.3c.2-.4.4-.4.7-.4h.4c.2 0 .3.1.4.3l.6 1.4c0 .2 0 .3-.1.4l-.4.5c-.1.1-.1.3 0 .4.6 1 1.4 1.7 2.4 2.2.1.1.3 0 .4-.1l.5-.6c.1-.1.3-.2.5-.1l1.3.6c.2.1.3.2.3.4 0 .7-.6 1.4-1.4 1.5-.9.1-2.4-.3-4-1.8s-2.2-3-2.1-3.8c0-.4.2-.7.5-.9z" fill="#fff" /></g>;
    case "email":
      return <g {...W}><rect x="4" y="6.5" width="16" height="11" rx="2.5" /><path d="m5 8 7 5 7-5" /></g>;
    case "megaphone":
      return <g {...W}><path d="M4.5 10.5v3a1 1 0 0 0 1 1H8l6 4V5.5l-6 4H5.5a1 1 0 0 0-1 1z" /><path d="M17.5 9a4 4 0 0 1 0 6" /><path d="m8 14.5 1.2 4" /></g>;
    case "camera":
      return <g {...W}><rect x="3.8" y="7" width="11.4" height="10" rx="2.4" /><path d="m15.2 10.6 4.4-2.5v7.8l-4.4-2.5" /><circle cx="7.6" cy="10.4" r=".7" fill="#fff" /></g>;
    case "magic":
      return <g {...W}><path d="m5 19 9.5-9.5" /><path d="m13 8 3 3" /><path d="M17 3.5v3M15.5 5h3M19.5 10v2M18.5 11h2M9.5 4v2M8.5 5h2" /></g>;
    case "store":
      return <g {...W}><path d="M5 8.5h14l-1.2 10.2a1.5 1.5 0 0 1-1.5 1.3H7.7a1.5 1.5 0 0 1-1.5-1.3z" /><path d="M9 10.5V7a3 3 0 0 1 6 0v3.5" /></g>;
    case "money":
      return <g {...W}><path d="M15.5 8.5c-.5-1.2-1.8-2-3.5-2-2 0-3.4 1-3.4 2.5 0 3.5 7 1.8 7 5.3 0 1.5-1.6 2.7-3.6 2.7-1.8 0-3.2-.9-3.7-2.2" /><path d="M12 4.5v15" /></g>;
    case "support":
      return <g {...W}><path d="M5 13v-1.5a7 7 0 0 1 14 0V13" /><rect x="4" y="12.5" width="3.5" height="5.5" rx="1.5" /><rect x="16.5" y="12.5" width="3.5" height="5.5" rx="1.5" /><path d="M18 18.5a3 3 0 0 1-3 2.5h-2" /></g>;
    case "projects":
      return <g {...W}><path d="M4.5 8a2 2 0 0 1 2-2h3.5l2 2h5.5a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z" /></g>;
    case "publish":
      return <g {...W}><path d="M12 15V4.5" /><path d="m7.5 8.5 4.5-4.5 4.5 4.5" /><path d="M5 14v3.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V14" /></g>;
    case "plan":
      return <g {...W}><path d="m12 4 2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 16.4l-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z" /></g>;
    case "bot":
      return <g {...W}><rect x="5" y="8" width="14" height="10" rx="3" /><path d="M12 8V5" /><circle cx="12" cy="4.5" r=".7" fill="#fff" /><circle cx="9.3" cy="13" r="1" fill="#fff" /><circle cx="14.7" cy="13" r="1" fill="#fff" /></g>;
    case "live":
      return <g {...W}><circle cx="12" cy="12" r="2.2" fill="#fff" /><path d="M8.2 8.2a5.4 5.4 0 0 0 0 7.6M15.8 8.2a5.4 5.4 0 0 1 0 7.6M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8" /></g>;
    case "video":
      return <g {...W}><rect x="4" y="6.5" width="11.5" height="11" rx="2.5" /><path d="m15.5 10.5 4.5-2.5v8l-4.5-2.5" /></g>;
    case "music":
      return <g {...W}><path d="M9.5 17V6.5l9-2v10.5" /><circle cx="7.5" cy="17" r="2" /><circle cx="16.5" cy="15" r="2" /></g>;
    case "frame":
      return <g {...W}><rect x="4.5" y="4.5" width="15" height="15" rx="2" /><rect x="8" y="8" width="8" height="8" rx="1" /></g>;
    case "logo":
      return <g {...W}><path d="m12 4.5 2 4.3 4.6.5-3.4 3.1 1 4.6L12 14.6 7.8 17l1-4.6-3.4-3.1 4.6-.5z" /></g>;
    case "sound":
      return <g {...W}><path d="M5 10v4h3l4.5 3.5v-11L8 10z" /><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5M17.8 7.2a6.8 6.8 0 0 1 0 9.6" /></g>;
    case "style":
      return <g {...W}><path d="M6 18 11 6l5 12M8 13.5h6" /><path d="M17.5 6.5v3M16 8h3" /></g>;
    case "trash":
      return <g {...W}><path d="M5.5 7.5h13M10 7.5V5.5h4v2M7 7.5l.8 11a1.5 1.5 0 0 0 1.5 1.4h5.4a1.5 1.5 0 0 0 1.5-1.4l.8-11" /></g>;
    case "x":
      return <path d="M5.5 5h3.6l3.3 4.6L16.3 5h2.1l-5 5.9 5.4 8.1h-3.6l-3.5-5.1L7.4 19H5.3l5.3-6.2z" fill="#fff" />;
  }
}

export function Icon3D({ kind, size = 48, className = "" }: { kind: IconKind; size?: number; className?: string }) {
  return (
    <span className={`icon3d ${className}`} style={{ width: size, height: size, background: BG[kind] }} aria-hidden="true">
      <svg viewBox="0 0 24 24" width={size * 0.58} height={size * 0.58}>
        <Glyph kind={kind} />
      </svg>
    </span>
  );
}
