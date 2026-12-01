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

/** «Flow»: a big key word in colour (every third one in italic serif), the rest small, fading in as said. */
function FlowLine({ style, words, k, scale, line }: { style: StyleConfig; words: string[]; k: number; scale: number; line: number }) {
  const key = words.reduce((best, w, i) => (STOP.has(w.toLowerCase()) ? best : (best < 0 || w.length > words[best].length ? i : best)), -1);
  const base = style.size * scale;
  const elegant = line % 3 === 2;
  const big = (i: number) => words.length <= 2 || i === key;
  return (
    <span className="flex flex-col items-center leading-[1.05]">
      {[words.slice(0, key > 0 ? key : 1), words.slice(key > 0 ? key : 1)].filter((g) => g.length).map((g, gi) => (
        <span key={gi}>
          {g.map((w) => {
            const i = words.indexOf(w);
            const isKey = big(i) && i === key && words.length > 2;
            return (
              <span key={i} className="mx-[0.12em] inline-block" style={{
                fontFamily: isKey && elegant ? "'Playfair Display'" : FONT_FAMILY[style.font],
                fontStyle: isKey && elegant ? "italic" : "normal", fontWeight: isKey && elegant ? 700 : undefined,
                fontSize: big(i) ? base * 1.95 : base * 0.72, color: isKey ? style.highlight_color : style.text_color,
                textTransform: isKey && elegant ? "lowercase" : "uppercase", textShadow: "0 3px 6px rgba(0,0,0,.55)",
                opacity: i <= k ? 1 : 0, animation: i === k ? "flow-in 160ms ease-out" : undefined,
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
