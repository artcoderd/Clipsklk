"use client";

import type { RenderOptions } from "@/lib/api";

/** Colour filters (same keys as the server's media/grade.py) with a look-alike CSS preview. */
export const FILTERS: [NonNullable<RenderOptions["video_filter"]>, string, string][] = [
  ["none", "Original", "none"],
  ["vivo", "Vivo", "saturate(1.35) contrast(1.08)"],
  ["calido", "Cálido", "sepia(.18) saturate(1.15) brightness(1.03)"],
  ["frio", "Frío", "hue-rotate(-12deg) saturate(1.05) brightness(1.02)"],
  ["bn", "Blanco y negro", "grayscale(1) contrast(1.12)"],
  ["vintage", "Vintage", "sepia(.35) saturate(.8) contrast(.95) brightness(1.04)"],
  ["cine", "Cine", "contrast(1.12) saturate(1.05) hue-rotate(-6deg)"],
  ["dramatico", "Dramático", "contrast(1.3) saturate(.9) brightness(.92)"],
  ["brillante", "Brillante", "brightness(1.12) saturate(1.15)"],
  ["rosa", "Rosado", "sepia(.12) hue-rotate(-18deg) saturate(1.1) brightness(1.04)"],
];

/** Filters + mirror mode, with small previews of a sample picture. */
export function VideoLook({ value, onChange, emojis = false }: { value: RenderOptions; onChange: (v: RenderOptions) => void; emojis?: boolean }) {
  const cur = value.video_filter ?? "none";
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-2 text-sm text-white/70">Filtro</p>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
          {FILTERS.map(([k, label, css]) => (
            <button key={k} type="button" onClick={() => onChange({ ...value, video_filter: k })} aria-pressed={cur === k}
                    className={`shrink-0 rounded-2xl p-1 text-center text-[11px] transition ${cur === k ? "bg-fuchsia-500/25 ring-2 ring-fuchsia-400" : "bg-white/5 hover:bg-white/10"}`}>
              <span className="block h-16 w-12 rounded-xl"
                    style={{ filter: css, background: "linear-gradient(170deg,#f2b8a0 0 22%,#c97b5b 22% 40%,#3b6ea5 40% 70%,#2d5a2a 70%)" }} />
              <span className="mt-1 block w-14 truncate">{label}</span>
            </button>
          ))}
        </div>
      </div>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>🪞 Modo espejo<span className="block text-xs text-white/50">voltea el video de izquierda a derecha (los textos se leen bien)</span></span>
        <input type="checkbox" checked={!!value.mirror} onChange={(e) => onChange({ ...value, mirror: e.target.checked })}
               className="h-6 w-6 shrink-0 accent-fuchsia-500" />
      </label>
      {emojis && (
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>😀 Emojis según lo que se dice<span className="block text-xs text-white/50">aparecen solos cuando dices «dinero», «fuego», «amor», «gané»…</span></span>
          <input type="checkbox" checked={!!value.emojis} onChange={(e) => onChange({ ...value, emojis: e.target.checked })}
                 className="h-6 w-6 shrink-0 accent-fuchsia-500" />
        </label>
      )}
    </div>
  );
}
