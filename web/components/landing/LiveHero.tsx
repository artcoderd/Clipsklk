"use client";

import { useEffect, useState } from "react";

const CHAT = [
  ["ana_gamer", "JAJAJA no puede ser 😂", "#f472b6"],
  ["el_tito", "CLIP ESO YA", "#38bdf8"],
  ["luzzz", "🔥🔥🔥", "#facc15"],
  ["marcos.tv", "esto va a ser viral", "#4ade80"],
  ["sofi", "repítelo jaja", "#c084fc"],
  ["dani_k", "¿cómo hiciste eso?", "#fb923c"],
  ["pepe99", "LEYENDA", "#f87171"],
  ["valen", "👏👏👏", "#2dd4bf"],
];
const WORDS = ["ESTO", "FUE", "UNA", "LOCURA", "TOTAL"];

/** A streamer live (drawn and animated), the chat reacting, and vertical clips
 * popping out with karaoke subtitles. With `video`, the owner's own clip plays instead. */
export function LiveHero({ video }: { video?: string }) {
  const [viewers, setViewers] = useState(12480);
  const [chat, setChat] = useState(0);
  const [word, setWord] = useState(0);
  useEffect(() => {
    const a = setInterval(() => setViewers((v) => v + Math.round((Math.random() - 0.3) * 40)), 900);
    const b = setInterval(() => setChat((c) => c + 1), 1100);
    const c = setInterval(() => setWord((w) => (w + 1) % WORDS.length), 450);
    return () => { clearInterval(a); clearInterval(b); clearInterval(c); };
  }, []);
  const msgs = Array.from({ length: 5 }, (_, i) => CHAT[(chat + i) % CHAT.length]);

  return (
    <div className="relative mx-auto w-full max-w-[640px] select-none" aria-hidden="true">
      {/* the live stream */}
      <div className="relative overflow-hidden rounded-[1.8rem] border border-white/15 bg-black shadow-[0_30px_80px_-20px_rgba(236,72,153,.45)]"
           style={{ aspectRatio: "16 / 10", animation: "float-y 7s ease-in-out infinite" }}>
        {video ? (
          <video src={video} autoPlay muted loop playsInline className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <Streamer />
        )}
        <div className="absolute left-3 top-3 flex items-center gap-2">
          <span className="rounded-md bg-red-600 px-2 py-0.5 text-xs font-black tracking-wider" style={{ animation: "live-pulse 1.6s infinite" }}>● LIVE</span>
          <span className="rounded-md bg-black/60 px-2 py-0.5 text-xs font-semibold">👁 {viewers.toLocaleString("es")}</span>
        </div>
        {/* chat */}
        <div className="absolute bottom-3 right-3 top-12 hidden w-[38%] flex-col justify-end gap-1.5 overflow-hidden sm:flex" data-no-translate>
          {msgs.map(([u, t, c], i) => (
            <div key={`${chat}-${i}`} className="rounded-lg bg-black/55 px-2 py-1 text-[11px] leading-tight backdrop-blur"
                 style={{ animation: i === msgs.length - 1 ? "chat-up .4s ease-out" : undefined }}>
              <b style={{ color: c }}>{u}</b> {t}
            </div>
          ))}
        </div>
        {/* audio activity */}
        <div className="absolute bottom-3 left-3 flex h-8 items-end gap-[3px]">
          {Array.from({ length: 14 }, (_, i) => (
            <span key={i} className="w-[4px] origin-bottom rounded-full bg-gradient-to-t from-fuchsia-500 to-amber-300"
                  style={{ height: "100%", animation: `eq ${0.5 + (i % 5) * 0.13}s ease-in-out ${i * 0.05}s infinite` }} />
          ))}
        </div>
        {/* the moment being detected */}
        <div className="absolute right-3 top-3 rounded-full sm:left-1/2 sm:right-auto sm:-translate-x-1/2 bg-gradient-to-r from-fuchsia-500 to-orange-400 px-3 py-1 text-[10px] font-bold shadow-lg sm:text-[11px]"
             style={{ animation: "float-y 2.4s ease-in-out infinite" }}>
          ✂ Momento viral detectado
        </div>
      </div>

      {/* clips coming out */}
      {[
        { left: "-8%", top: "48%", rot: "-8deg", delay: "0s", grad: "from-violet-600 to-fuchsia-600" },
        { left: "84%", top: "66%", rot: "7deg", delay: ".25s", grad: "from-orange-500 to-pink-600" },
      ].map((p, i) => (
        <div key={i} className={`absolute hidden w-[24%] overflow-hidden rounded-2xl border-2 border-white/80 bg-gradient-to-b ${p.grad} shadow-2xl sm:block`}
             style={{ left: p.left, top: p.top, aspectRatio: "9 / 16", transform: `rotate(${p.rot})`,
                      animation: `float-y ${5 + i}s ease-in-out ${p.delay} infinite` }}>
          <div className="absolute inset-0 opacity-60"><Streamer mini /></div>
          <div className="absolute inset-x-1 bottom-[22%] text-center text-[13px] font-black leading-tight" data-no-translate
               style={{ fontFamily: "'Montserrat Black'", WebkitTextStroke: "3px #000", paintOrder: "stroke fill" }}>
            {WORDS.slice(Math.floor(word / 2) * 2, Math.floor(word / 2) * 2 + 2).map((w, j) => (
              <span key={j} className="mx-0.5 inline-block" style={{ color: Math.floor(word / 2) * 2 + j === word ? "#FFE600" : "#fff",
                     animation: Math.floor(word / 2) * 2 + j === word ? "pop 170ms ease-out" : undefined }}>{w}</span>
            ))}
          </div>
          <span className="absolute right-1.5 top-1.5 rounded bg-black/60 px-1.5 text-[9px] font-bold">9:16</span>
        </div>
      ))}
    </div>
  );
}

/** Flat illustration of a streamer at their desk: headphones, mic, ring light. */
function Streamer({ mini = false }: { mini?: boolean }) {
  return (
    <svg viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
      <defs>
        <linearGradient id="room" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#2e1065" /><stop offset=".55" stopColor="#4a044e" /><stop offset="1" stopColor="#0c0a1d" />
        </linearGradient>
        <radialGradient id="ring" cx=".5" cy=".5" r=".5">
          <stop offset=".72" stopColor="#fff" stopOpacity="0" /><stop offset=".8" stopColor="#fde68a" stopOpacity=".9" /><stop offset=".9" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="skin" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#f5c7a1" /><stop offset="1" stopColor="#e7a77d" /></linearGradient>
        <linearGradient id="hoodie" x1="0" x2="1"><stop offset="0" stopColor="#ec4899" /><stop offset="1" stopColor="#8b5cf6" /></linearGradient>
      </defs>
      <rect width="640" height="400" fill="url(#room)" />
      {/* neon shelves and lights */}
      <rect x="40" y="70" width="150" height="6" rx="3" fill="#22d3ee" opacity=".8" />
      <rect x="450" y="90" width="150" height="6" rx="3" fill="#f472b6" opacity=".8" />
      <circle cx="80" cy="56" r="10" fill="#fde047" opacity=".9" /><rect x="110" y="44" width="22" height="26" rx="4" fill="#a78bfa" />
      <rect x="490" y="62" width="40" height="28" rx="5" fill="#34d399" opacity=".8" />
      <circle cx="320" cy="170" r="150" fill="url(#ring)" opacity=".55" />
      {/* person (gently moves while talking) */}
      <g style={{ transformOrigin: "320px 330px", animation: "float-y 3s ease-in-out infinite" }}>
        <path d="M190 400c10-80 60-120 130-120s120 40 130 120z" fill="url(#hoodie)" />
        <path d="M290 282h60l-8 28h-44z" fill="#d8946c" />
        <ellipse cx="320" cy="210" rx="62" ry="74" fill="url(#skin)" />
        <path d="M256 196c-4-58 34-86 70-84 44 2 74 30 66 86-10-26-30-42-66-44-34-2-56 14-70 42z" fill="#1f1235" />
        {/* eyes (blink) */}
        <g style={{ transformOrigin: "320px 205px", animation: mini ? undefined : "blink 4s infinite" }}>
          <ellipse cx="297" cy="206" rx="7" ry="8" fill="#1f1235" /><ellipse cx="343" cy="206" rx="7" ry="8" fill="#1f1235" />
          <circle cx="299" cy="203" r="2" fill="#fff" /><circle cx="345" cy="203" r="2" fill="#fff" />
        </g>
        <path d="M286 190q11-7 22 0M332 190q11-7 22 0" stroke="#1f1235" strokeWidth="4" fill="none" strokeLinecap="round" />
        {/* mouth (talking / laughing) */}
        <ellipse cx="320" cy="246" rx="16" ry="10" fill="#7f1d1d" style={{ transformOrigin: "320px 240px", animation: "talk .5s ease-in-out infinite" }} />
        <path d="M306 241h28" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        <circle cx="282" cy="232" r="9" fill="#fb7185" opacity=".35" /><circle cx="358" cy="232" r="9" fill="#fb7185" opacity=".35" />
        {/* headphones */}
        <path d="M250 214c-2-80 140-80 140 0" stroke="#111827" strokeWidth="12" fill="none" strokeLinecap="round" />
        <rect x="238" y="198" width="26" height="46" rx="12" fill="#111827" /><rect x="376" y="198" width="26" height="46" rx="12" fill="#111827" />
        <rect x="242" y="206" width="6" height="30" rx="3" fill="#ec4899" /><rect x="392" y="206" width="6" height="30" rx="3" fill="#ec4899" />
      </g>
      {/* mic on an arm */}
      <path d="M560 400 520 300 420 270" stroke="#27272a" strokeWidth="10" fill="none" strokeLinecap="round" />
      <rect x="388" y="248" width="44" height="64" rx="22" fill="#3f3f46" transform="rotate(-20 410 280)" />
      <rect x="394" y="256" width="32" height="40" rx="16" fill="#52525b" transform="rotate(-20 410 280)" />
      {/* desk */}
      <rect y="372" width="640" height="28" fill="#0f0a1f" />
      <style>{`@keyframes blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}@keyframes talk{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1.15)}}`}</style>
    </svg>
  );
}
