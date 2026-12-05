// Reacción (Clipeo para PC y Mac): the person's camera and one of their clips, drawn
// together on a canvas that is recorded as a video. Pure layout + drawing helpers.

export type FormatId = "vertical" | "horizontal" | "square" | "feed";
export type LayoutId = "cam-top" | "clip-top" | "pip" | "bubble" | "cam-big";
export type Corner = "tl" | "tr" | "bl" | "br";

export const FORMATS: Record<FormatId, { w: number; h: number; name: string; sub: string; use: string }> = {
  vertical: { w: 1080, h: 1920, name: "Vertical", sub: "9:16 · 1080 × 1920", use: "TikTok, Reels, Shorts" },
  horizontal: { w: 1920, h: 1080, name: "Horizontal", sub: "16:9 · 1920 × 1080", use: "YouTube" },
  feed: { w: 1080, h: 1350, name: "Instagram Feed", sub: "4:5 · 1080 × 1350", use: "Publicación de Instagram" },
  square: { w: 1080, h: 1080, name: "Cuadrado", sub: "1:1 · 1080 × 1080", use: "Feed y anuncios" },
};

export const LAYOUTS: { id: LayoutId; name: string; sub: string }[] = [
  { id: "cam-top", name: "Tú arriba", sub: "Tu cámara arriba y el clip abajo (al lado, en horizontal)" },
  { id: "clip-top", name: "Clip arriba", sub: "El clip arriba y tu cámara abajo" },
  { id: "pip", name: "Ventanita", sub: "El clip grande y tu cámara en una esquina" },
  { id: "bubble", name: "Burbuja", sub: "El clip grande y tu cara en un círculo" },
  { id: "cam-big", name: "Tú en grande", sub: "Tu cámara grande y el clip en una esquina" },
];

export type ReactionOptions = {
  format: FormatId;
  layout: LayoutId;
  split: number;          // share of the screen for the camera in the split layouts (0.3–0.6)
  corner: Corner;
  size: number;           // size of the small window (share of the width, 0.2–0.5)
  mirror: boolean;
  camZoom: number;        // 1–2
  clipFit: "cover" | "contain";
  background: "blur" | "color";
  bgColor: string;
  padding: number;        // px around the pieces (0–60)
  radius: number;         // rounded corners (0–60)
  borderColor: string;
  border: number;         // border of the small window (0–16)
  text: string;
  textPos: "top" | "bottom";
  textColor: string;
  textSize: number;       // px at 1080 wide
  clipVolume: number;     // 0–1.5
  micVolume: number;      // 0–2
};

export const DEFAULTS: ReactionOptions = {
  format: "vertical", layout: "cam-top", split: 0.42, corner: "br", size: 0.34, mirror: true, camZoom: 1,
  clipFit: "cover", background: "blur", bgColor: "#0b0614", padding: 0, radius: 0, borderColor: "#ffffff",
  border: 6, text: "", textPos: "top", textColor: "#ffffff", textSize: 72, clipVolume: 1, micVolume: 1,
};

export type Rect = { x: number; y: number; w: number; h: number };
export type Scene = { clip: Rect; cam: Rect; camRound: boolean; front: "cam" | "clip"; full: "cam" | "clip" | null };

/** Where the clip and the camera go for these options. */
export function layoutScene(o: ReactionOptions): Scene {
  const { w: W, h: H } = FORMATS[o.format];
  const p = o.padding, gap = p;
  const wide = W > H;
  const inner: Rect = { x: p, y: p, w: W - 2 * p, h: H - 2 * p };
  if (o.layout === "cam-top" || o.layout === "clip-top") {
    const camFirst = o.layout === "cam-top";
    if (wide) {
      const cw = Math.round((inner.w - gap) * o.split);
      const a: Rect = { x: inner.x, y: inner.y, w: cw, h: inner.h };
      const b: Rect = { x: inner.x + cw + gap, y: inner.y, w: inner.w - cw - gap, h: inner.h };
      return camFirst ? { cam: a, clip: b, camRound: false, front: "cam", full: null }
        : { clip: { ...a, w: inner.w - cw - gap }, cam: { x: inner.x + inner.w - cw, y: inner.y, w: cw, h: inner.h }, camRound: false, front: "cam", full: null };
    }
    const ch = Math.round((inner.h - gap) * o.split);
    if (camFirst) {
      return { cam: { x: inner.x, y: inner.y, w: inner.w, h: ch }, clip: { x: inner.x, y: inner.y + ch + gap, w: inner.w, h: inner.h - ch - gap },
        camRound: false, front: "cam", full: null };
    }
    const clipH = inner.h - ch - gap;
    return { clip: { x: inner.x, y: inner.y, w: inner.w, h: clipH }, cam: { x: inner.x, y: inner.y + clipH + gap, w: inner.w, h: ch },
      camRound: false, front: "cam", full: null };
  }
  // A big piece and a small window in a corner.
  const margin = Math.round(Math.min(W, H) * 0.04) + p;
  const bubble = o.layout === "bubble";
  const sw = Math.round(W * o.size);
  const sh = bubble ? sw : wide ? Math.round(sw * 9 / 16) : Math.round(sw * 4 / 3);
  const sx = o.corner.endsWith("l") ? margin : W - margin - sw;
  const sy = o.corner.startsWith("t") ? margin : H - margin - sh - (o.textPos === "bottom" && o.text ? Math.round(o.textSize * 2.2) : 0);
  const small: Rect = { x: sx, y: sy, w: sw, h: sh };
  if (o.layout === "cam-big") return { cam: inner, clip: small, camRound: false, front: "clip", full: "cam" };
  return { clip: inner, cam: small, camRound: bubble, front: "cam", full: "clip" };
}

type Source = HTMLVideoElement | HTMLCanvasElement | HTMLImageElement;
const srcSize = (s: Source) =>
  s instanceof HTMLVideoElement ? { w: s.videoWidth, h: s.videoHeight } : { w: s.width, h: s.height };

function roundRect(ctx: CanvasRenderingContext2D, r: Rect, rad: number, circle = false) {
  ctx.beginPath();
  if (circle) ctx.arc(r.x + r.w / 2, r.y + r.h / 2, Math.min(r.w, r.h) / 2, 0, Math.PI * 2);
  else ctx.roundRect(r.x, r.y, r.w, r.h, Math.max(0, Math.min(rad, r.w / 2, r.h / 2)));
}

/** Draws a source inside a box: "cover" fills it (cropping), "contain" shows it whole. */
function drawFit(ctx: CanvasRenderingContext2D, s: Source, box: Rect, fit: "cover" | "contain", zoom = 1, mirror = false) {
  const { w: sw, h: sh } = srcSize(s);
  if (!sw || !sh) return;
  const scale = (fit === "cover" ? Math.max(box.w / sw, box.h / sh) : Math.min(box.w / sw, box.h / sh)) * zoom;
  const dw = sw * scale, dh = sh * scale;
  const dx = box.x + (box.w - dw) / 2, dy = box.y + (box.h - dh) / 2;
  ctx.save();
  if (mirror) {
    ctx.translate(box.x * 2 + box.w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(s, dx, dy, dw, dh);
  ctx.restore();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const t = line ? `${line} ${word}` : word;
      if (ctx.measureText(t).width > max && line) { out.push(line); line = word; } else line = t;
    }
    out.push(line);
  }
  return out.slice(0, 4);
}

/** One frame of the reaction. */
export function drawReaction(ctx: CanvasRenderingContext2D, o: ReactionOptions, clip: Source | null, cam: Source | null) {
  const { w: W, h: H } = FORMATS[o.format];
  const sc = layoutScene(o);
  ctx.save();
  ctx.fillStyle = o.bgColor;
  ctx.fillRect(0, 0, W, H);
  // Background: the clip, blurred, so no empty bars show.
  const backdrop = clip && (o.background === "blur") ? clip : null;
  if (backdrop && srcSize(backdrop).w) {
    ctx.save();
    ctx.filter = "blur(40px) brightness(0.55)";
    drawFit(ctx, backdrop, { x: -60, y: -60, w: W + 120, h: H + 120 }, "cover");
    ctx.restore();
  }
  const piece = (kind: "clip" | "cam") => {
    const r = kind === "clip" ? sc.clip : sc.cam;
    const src = kind === "clip" ? clip : cam;
    const small = sc.full !== null && sc.full !== kind;
    const round = kind === "cam" && sc.camRound;
    ctx.save();
    if (small) {
      ctx.shadowColor = "rgba(0,0,0,.55)";
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 12;
      ctx.fillStyle = o.borderColor;
      const b = o.border;
      roundRect(ctx, { x: r.x - b, y: r.y - b, w: r.w + 2 * b, h: r.h + 2 * b }, (round ? 0 : Math.max(o.radius, 28)) + b, round);
      ctx.fill();
      ctx.shadowColor = "transparent";
    }
    roundRect(ctx, r, small ? Math.max(o.radius, 28) : o.radius, round);
    ctx.clip();
    ctx.fillStyle = "#000";
    if (!(kind === "clip" && !small && o.background === "blur" && o.clipFit === "contain")) ctx.fillRect(r.x, r.y, r.w, r.h);
    if (src) {
      drawFit(ctx, src, r, kind === "clip" ? (small ? "cover" : o.clipFit) : "cover",
        kind === "cam" ? o.camZoom : 1, kind === "cam" && o.mirror);
    } else {
      ctx.fillStyle = kind === "cam" ? "#1f1633" : "#111827";
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = "rgba(255,255,255,.55)";
      ctx.font = `700 ${Math.round(Math.min(r.w, r.h) * 0.07) + 14}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(kind === "cam" ? "📷 Tu cámara" : "🎬 Tu clip", r.x + r.w / 2, r.y + r.h / 2);
    }
    ctx.restore();
  };
  if (sc.front === "cam") { piece("clip"); piece("cam"); } else { piece("cam"); piece("clip"); }
  // The title, in Clipeo's caption look (heavy, white with a dark outline).
  if (o.text.trim()) {
    const size = Math.round(o.textSize * (W / 1080));
    ctx.font = `900 ${size}px "Montserrat", "Arial Black", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    const lines = wrap(ctx, o.text.trim().toUpperCase(), W * 0.86);
    const lh = size * 1.15;
    const top = o.textPos === "top" ? Math.round(H * 0.07) + o.padding : H - Math.round(H * 0.07) - o.padding - lh * (lines.length - 1);
    lines.forEach((ln, i) => {
      const y = top + i * lh;
      ctx.lineWidth = Math.max(6, size * 0.18);
      ctx.strokeStyle = "rgba(0,0,0,.92)";
      ctx.strokeText(ln, W / 2, y);
      ctx.fillStyle = o.textColor;
      ctx.fillText(ln, W / 2, y);
    });
  }
  ctx.restore();
}

/** Best recording format this browser has (the app turns it into MP4 anyway). */
export function recorderMime(): string {
  const options = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4"];
  if (typeof MediaRecorder === "undefined") return "";
  return options.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}
