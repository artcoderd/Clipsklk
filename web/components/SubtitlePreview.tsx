"use client";

import { useEffect, useState, type CSSProperties } from "react";

import type { StyleConfig } from "@/lib/api";

export const FONT_FAMILY: Record<StyleConfig["font"], string> = {
  "montserrat-black": "'Montserrat Black'",
  "montserrat-extrabold": "'Montserrat ExtraBold'",
  "montserrat-bold": "'Montserrat Bold'",
  bebas: "'Bebas Neue'",
  anton: "'Anton'",
  bangers: "'Bangers'",
  luckiest: "'Luckiest Guy'",
  "poppins-black": "'Poppins Black'",
  "archivo-black": "'Archivo Black'",
  marker: "'Permanent Marker'",
  bowlby: "'Bowlby One SC'",
  "rubik-mono": "'Rubik Mono One'",
  playfair: "'Playfair Display'",
};

export const FONT_LABELS: [StyleConfig["font"], string][] = [
  ["montserrat-black", "Montserrat Black"], ["montserrat-extrabold", "Montserrat ExtraBold"],
  ["montserrat-bold", "Montserrat"], ["bebas", "Bebas Neue"], ["anton", "Anton"], ["bangers", "Bangers"],
  ["luckiest", "Luckiest Guy"], ["poppins-black", "Poppins Black"], ["archivo-black", "Archivo Black"],
  ["marker", "Permanent Marker"], ["bowlby", "Bowlby One"], ["rubik-mono", "Rubik Mono"], ["playfair", "Playfair (cursiva)"],
];

export const ANIMATION_LABELS: [StyleConfig["animation"], string][] = [
  ["pop", "Salto"], ["bounce", "Rebote"], ["shake", "Temblor"], ["glow", "Brillo"], ["box", "Caja"],
  ["typewriter", "Máquina de escribir"], ["fade", "Aparecer"], ["zoom", "Zoom"], ["rise", "Ascenso"],
  ["highlight", "Solo color"], ["flow", "Flow (revuelo de letras)"], ["none", "Sin animación"],
];

const STOP = new Set("a al de del el en es la las lo los me mi que se si su te tu un una y yo ya o por para con".split(" "));

/** The «Flow» family looks (same names as the server's subtitles.VARIANTS). */
const VARIANTS: Record<string, { key: "color" | "box" | "outline" | "glow" | "stroke"; keyFont: string; font: string;
  elegantEvery: number; single?: boolean; lower?: boolean; keyScale?: number }> = {
  flow: { key: "color", keyFont: "'Montserrat ExtraBold'", font: "'Montserrat ExtraBold'", elegantEvery: 3 },
  fuego: { key: "stroke", keyFont: "'Anton'", font: "'Montserrat ExtraBold'", elegantEvery: 0, keyScale: 1.4 },
  neonflow: { key: "glow", keyFont: "'Montserrat Black'", font: "'Montserrat Bold'", elegantEvery: 0, lower: true },
  caja: { key: "box", keyFont: "'Montserrat Black'", font: "'Montserrat ExtraBold'", elegantEvery: 0 },
  elegante: { key: "color", keyFont: "'Playfair Display'", font: "'Montserrat Bold'", elegantEvery: 1, lower: true },
  una: { key: "stroke", keyFont: "'Montserrat Black'", font: "'Montserrat Black'", elegantEvery: 0, single: true },
  contorno: { key: "outline", keyFont: "'Anton'", font: "'Montserrat ExtraBold'", elegantEvery: 0, keyScale: 1.45 },
  dorado: { key: "stroke", keyFont: "'Playfair Display'", font: "'Archivo Black'", elegantEvery: 1 },
  karaoke: { key: "color", keyFont: "'Montserrat Black'", font: "'Montserrat Black'", elegantEvery: 0 },
  rebote: { key: "stroke", keyFont: "'Luckiest Guy'", font: "'Montserrat ExtraBold'", elegantEvery: 0 },
};

/** «Flow» family: a big key word that stands out, the rest small, words appearing as said. */
function FlowLine({ style, words, k, scale, line }: { style: StyleConfig; words: string[]; k: number; scale: number; line: number }) {
  const v = VARIANTS[style.variant ?? "flow"] ?? VARIANTS.flow;
  if (v.single) words = words.slice(Math.max(0, k), Math.max(0, k) + 1);
  const kk = v.single ? 0 : k;
  const key = v.single ? 0 : words.reduce((best, w, i) => (STOP.has(w.toLowerCase()) ? best : (best < 0 || w.length > words[best].length ? i : best)), -1);
  const base = style.size * scale;
  const elegant = v.elegantEvery > 0 && line % v.elegantEvery === v.elegantEvery - 1;
  const cut = key > 0 ? key : 1;
  return (
    <span className="flex flex-col items-center leading-[1.05]">
      {[words.slice(0, cut), words.slice(cut)].filter((g) => g.length).map((g, gi) => (
        <span key={gi}>
          {g.map((w, j) => {
            const i = gi === 0 ? j : cut + j;
            const isKey = i === key && (words.length > 2 || v.single || words.length === 1);
            const big = words.length <= 2 || isKey;
            const keyFont = elegant ? "'Playfair Display'" : v.keyFont;
            const color = v.single && line % 2 ? style.text_color : style.highlight_color;
            const look: CSSProperties = !isKey ? {} :
              v.key === "box" ? { background: style.highlight_color, color: "#000", borderRadius: "0.15em", padding: "0 .12em" }
              : v.key === "outline" ? { color: "transparent", WebkitTextStroke: `${2 * scale * 3}px ${style.highlight_color}` }
              : v.key === "glow" ? { color: "#fff", textShadow: `0 0 ${12 * scale * 3}px ${style.highlight_color}, 0 0 ${4 * scale * 3}px ${style.highlight_color}` }
              : v.key === "stroke" ? { color, WebkitTextStroke: `${2 * scale * 3}px #000`, paintOrder: "stroke fill" }
              : { color };
            return (
              <span key={i} className="mx-[0.12em] inline-block" style={{
                fontFamily: isKey ? keyFont : v.font, fontStyle: isKey && keyFont.includes("Playfair") ? "italic" : "normal",
                fontWeight: isKey && keyFont.includes("Playfair") ? 700 : undefined,
                fontSize: big ? base * 1.95 * (isKey && !elegant ? v.keyScale ?? 1 : 1) : base * 0.72,
                color: style.text_color, textTransform: isKey && keyFont.includes("Playfair") ? "lowercase" : !isKey && v.lower ? "lowercase" : "uppercase",
                textShadow: "0 3px 6px rgba(0,0,0,.55)", opacity: i <= kk ? 1 : 0.0, animation: i === kk ? "flow-in 160ms ease-out" : undefined,
                ...look,
              }}>{w}</span>
            );
          })}
        </span>
      ))}
    </span>
  );
}

const SAMPLE = "no lo vas a creer lo que pasó después".split(" ");

/** Same look as the burned-in karaoke subtitles (fonts, colours, animation). */
export function wordStyle(style: StyleConfig, scale: number, active: boolean, said: boolean, lineStart: boolean): CSSProperties {
  const outline = style.outline * scale * 1.6;
  const a = style.animation;
  const base: CSSProperties = {
    fontFamily: FONT_FAMILY[style.font],
    fontSize: style.size * scale,
    color: style.text_color,
    WebkitTextStroke: `${outline}px ${style.outline_color}`,
    paintOrder: "stroke fill",
    textShadow: style.shadow ? `${style.shadow * scale}px ${style.shadow * scale}px 0 rgba(0,0,0,.6)` : "none",
    textTransform: style.uppercase ? "uppercase" : "none",
    display: "inline-block",
  };
  if (a === "typewriter" && !said) base.opacity = 0;
  if (lineStart && a === "zoom") base.animation = "sub-zoom 140ms ease-out";
  if (lineStart && a === "rise") base.animation = "sub-rise 160ms ease-out";
  if (lineStart && a === "fade") base.animation = "sub-fade 160ms ease-out";
  if (!active || a === "none" || a === "typewriter") return base;
  if (a === "box") {
    return { ...base, background: style.highlight_color, borderRadius: "0.18em", WebkitTextStroke: "0", textShadow: "none",
             padding: "0 .12em" };
  }
  if (a === "glow") {
    return { ...base, WebkitTextStroke: "0", textShadow: `0 0 ${10 * scale * 3}px ${style.highlight_color}, 0 0 ${4 * scale * 3}px ${style.highlight_color}`,
             transform: "scale(1.08)" };
  }
  const anim = { pop: "pop 170ms ease-out", bounce: "sub-bounce 240ms ease-out", shake: "sub-shake 170ms ease-out" }[a as string];
  return { ...base, color: style.highlight_color, ...(anim ? { animation: anim } : {}),
           ...(a === "shake" ? { transform: "scale(1.1)" } : {}) };
}

export function SubtitlePreview({ style, background, small = false, text }: {
  style: StyleConfig; background?: string; small?: boolean; text?: string;
}) {
  const sample = text ? text.split(" ") : SAMPLE;
  const [k, setK] = useState(0);
  const per = Math.max(1, style.words_per_line);
  useEffect(() => {
    const t = setInterval(() => setK((x) => (x + 1) % sample.length), 420);
    return () => clearInterval(t);
  }, [sample.length]);
  const start = Math.floor(k / per) * per;
  const words = sample.slice(start, start + per);
  const scale = small ? 0.14 : 0.27;
  const pos = { bottom: "bottom-[27%]", middle: "top-1/2 -translate-y-1/2", top: "top-[14%]" }[style.position];

  return (
    <div
      className={`relative mx-auto aspect-[9/16] w-full overflow-hidden ${small ? "rounded-2xl" : "max-w-[290px] rounded-3xl"} border border-white/10`}
      style={{ background: background ?? "linear-gradient(160deg,#3b2a4d,#1b1424 60%,#0d0a12)" }}
      data-no-translate
    >
      <div className={`absolute inset-x-[6%] text-center leading-tight ${style.animation === "flow" ? "top-[56%] -translate-y-1/2" : pos}`}>
        {style.animation === "flow" ? <FlowLine style={style} words={words} k={k - start} scale={scale} line={Math.floor(k / per)} /> : (words.map((w, i) => (
          <span key={`${start}-${i}-${k === start + i}`} className="mx-[0.08em]"
                style={wordStyle(style, scale, start + i === k, start + i <= k, k === start)}>
            {w}
          </span>
        )))}
      </div>
    </div>
  );
}
