"use client";

import { useRef, useState } from "react";

import { api, ApiError, errorMessage, type LibraryItem, type LibraryKind, type RenderOptions } from "@/lib/api";
import { Icon3D, type IconKind } from "../brand/Icon3D";

type Lib = { logos: LibraryItem[]; frames: LibraryItem[]; music: LibraryItem[]; sounds: LibraryItem[]; reload: () => void };

const ROWS: { kind: LibraryKind; field: "logo_id" | "frame_id" | "music_id" | "intro_sound_id"; title: string; hint: string;
  icon: IconKind; accept: string }[] = [
  { kind: "logo", field: "logo_id", title: "Logo / marca de agua", hint: "PNG con fondo transparente", icon: "logo",
    accept: "image/png,image/jpeg,image/webp" },
  { kind: "frame", field: "frame_id", title: "Marco", hint: "Elige uno de Clipeo o sube tu PNG transparente de 1080×1920", icon: "frame",
    accept: "image/png,image/webp" },
  { kind: "music", field: "music_id", title: "Música de fondo", hint: "Canciones de Clipeo sin derechos de autor, o sube la tuya. Baja sola cuando alguien habla", icon: "music",
    accept: "audio/mpeg,audio/mp4,audio/wav,audio/ogg,.mp3,.m4a,.wav,.ogg" },
  { kind: "sound", field: "intro_sound_id", title: "Efecto de sonido al inicio", hint: "Golpes épicos e impactantes para empezar cada clip", icon: "sound",
    accept: "audio/mpeg,audio/mp4,audio/wav,audio/ogg,.mp3,.m4a,.wav,.ogg" },
];

export function itemUrl(item: LibraryItem, thumb = false) {
  return item.builtin ? `/api/library/builtin/${item.id.replace("builtin:", "")}${thumb ? "?thumb=true" : ""}` : `/api/library/${item.id}/file`;
}

function Thumb({ item }: { item: LibraryItem }) {
  if (item.kind === "logo" || item.kind === "frame" || item.kind === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={itemUrl(item, true)} alt="" loading="lazy"
           className={`h-full w-full object-contain ${item.builtin && item.kind === "frame" ? "rounded-lg bg-[linear-gradient(160deg,#3b2a4d,#1b1424)]" : ""}`} />
    );
  }
  return <span className="text-lg">{item.kind === "music" ? "♫" : item.builtin ? "💥" : "🔊"}</span>;
}

/** "Mi marca en este proyecto": pick (or upload right here) the logo, frame,
 * music and start sound. Everything uploaded stays in the user's library. */
export function BrandKit({ value, onChange, lib }: { value: RenderOptions; onChange: (v: RenderOptions) => void; lib: Lib }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const playing = useRef<HTMLAudioElement | null>(null);
  const items: Record<LibraryKind, LibraryItem[]> = { logo: lib.logos, frame: lib.frames, music: lib.music, sound: lib.sounds, image: [] };
  const set = (field: (typeof ROWS)[number]["field"], id: string | null) => onChange({ ...value, [field]: id });

  async function upload(row: (typeof ROWS)[number], file: File) {
    setBusy(row.kind);
    setError("");
    const form = new FormData();
    form.append("kind", row.kind);
    form.append("file", file);
    form.append("name", file.name.replace(/\.[^.]+$/, "").slice(0, 60));
    try {
      const res = await fetch("/api/library", { method: "POST", body: form, credentials: "same-origin" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new ApiError(res.status, body?.detail ?? "upload_failed");
      lib.reload();
      set(row.field, body.id);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }
  async function remove(row: (typeof ROWS)[number], item: LibraryItem) {
    await api(`/library/${item.id}`, { method: "DELETE" }).catch(() => {});
    if (value[row.field] === item.id) set(row.field, null);
    lib.reload();
  }
  function preview(item: LibraryItem) {
    playing.current?.pause();
    const a = new Audio(itemUrl(item));
    a.volume = 0.6;
    playing.current = a;
    a.play().catch(() => {});
    setTimeout(() => a.pause(), 6000);
  }

  return (
    <div className="space-y-4">
      {ROWS.map((row) => {
        const list = items[row.kind];
        const selected = value[row.field] ?? null;
        return (
          <div key={row.kind} className="space-y-2">
            <div className="flex items-center gap-3">
              <Icon3D kind={row.icon} size={34} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{row.title}</p>
                <p className="text-xs text-white/45">{row.hint}</p>
              </div>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
              <button type="button" onClick={() => set(row.field, null)} aria-pressed={!selected}
                      className={`grid h-16 w-16 shrink-0 place-items-center rounded-2xl text-xs transition ${!selected ? "bg-white/15 ring-2 ring-fuchsia-400" : "bg-white/5 text-white/50 hover:bg-white/10"}`}>
                Ninguno
              </button>
              {list.map((it) => (
                <div key={it.id} className="relative shrink-0">
                  <button type="button" onClick={() => { set(row.field, it.id); if (row.kind === "music" || row.kind === "sound") preview(it); }}
                          aria-pressed={selected === it.id} title={it.name}
                          className={`grid ${it.kind === "frame" ? "h-[6.5rem]" : "h-16"} w-16 place-items-center overflow-hidden rounded-2xl bg-[conic-gradient(#2a2a35_25%,#1c1c24_0_50%,#2a2a35_0_75%,#1c1c24_0)] bg-[length:12px_12px] p-1.5 transition ${selected === it.id ? "ring-2 ring-fuchsia-400" : "hover:ring-1 hover:ring-white/30"}`}>
                    <Thumb item={it} />
                  </button>
                  <span className="mt-0.5 block w-16 truncate text-center text-[10px] text-white/50" data-no-translate={!it.builtin || undefined}>{it.name}</span>
                  {it.builtin ? (
                    <span className="absolute -right-1 -top-1 rounded-full bg-fuchsia-500 px-1.5 text-[9px] font-bold leading-4 text-white">Clipeo</span>
                  ) : (
                    <button type="button" onClick={() => remove(row, it)} aria-label={`Borrar ${it.name}`}
                            className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-black/80 text-[10px] text-white/70 hover:bg-red-500">✕</button>
                  )}
                </div>
              ))}
              <button type="button" onClick={() => inputs.current[row.kind]?.click()} disabled={busy === row.kind}
                      className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border-2 border-dashed border-white/15 text-xs text-white/60 hover:border-fuchsia-400/60 hover:text-white">
                {busy === row.kind ? "…" : <span className="text-center leading-tight"><span className="block text-lg">＋</span>Subir</span>}
              </button>
              <input ref={(el) => { inputs.current[row.kind] = el; }} type="file" accept={row.accept} hidden
                     onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(row, f); e.target.value = ""; }} />
            </div>
            {row.kind === "logo" && selected && (
              <div className="flex gap-2 text-xs">
                {([["top-left", "Arriba a la izquierda"], ["top-right", "Arriba a la derecha"]] as const).map(([v, l]) => (
                  <button key={v} type="button" onClick={() => onChange({ ...value, logo_position: v })}
                          className={`rounded-xl px-3 py-1.5 ${value.logo_position === v ? "accent-gradient" : "bg-white/8 text-white/60"}`}>{l}</button>
                ))}
              </div>
            )}
            {row.kind === "music" && selected && (
              <label className="flex items-center gap-3 text-xs text-white/60">
                Volumen
                <input type="range" min={0.05} max={0.6} step={0.05} value={value.music_volume}
                       onChange={(e) => onChange({ ...value, music_volume: Number(e.target.value) })}
                       className="flex-1 accent-fuchsia-500" />
              </label>
            )}
          </div>
        );
      })}
      {error && <p className="text-sm text-red-300">{error}</p>}
    </div>
  );
}
