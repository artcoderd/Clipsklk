"use client";

import Link from "next/link";

import type { Style } from "@/lib/api";
import { SubtitlePreview } from "../SubtitlePreview";

/** Subtitle styles as live mini previews; tap one to use it in this project. */
export function StylePicker({ styles, value, onChange }: { styles: Style[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {styles.map((s) => (
          <button key={s.id} type="button" onClick={() => onChange(s.id)} aria-pressed={value === s.id}
                  className={`group rounded-2xl p-1 text-left transition ${value === s.id ? "bg-fuchsia-500/25 ring-2 ring-fuchsia-400" : "bg-white/5 hover:bg-white/10"}`}>
            <SubtitlePreview style={s.config} small text="lo que acaba de pasar" />
            <span className="mt-1 block truncate px-1 text-center text-xs" data-no-translate={s.preset ? undefined : true}>
              {s.name}{!s.preset && " ★"}
            </span>
          </button>
        ))}
        <Link href="/estilos" className="grid aspect-[9/16] place-items-center rounded-2xl border-2 border-dashed border-white/15 p-2 text-center text-xs text-white/60 hover:border-fuchsia-400/60 hover:text-white">
          <span><span className="block text-2xl">＋</span>Crear mi estilo</span>
        </Link>
      </div>
    </div>
  );
}
