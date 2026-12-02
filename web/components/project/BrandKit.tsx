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
  return item.id.startsWith("builtin:") ? `/api/library/builtin/${item.id.replace("builtin:", "")}${thumb ? "?thumb=true" : ""}`
    : `/api/library/${item.id}/file`;
}

/** An editable frame drawn with these texts/colour (or the plain picture). */
export function frameUrl(item: LibraryItem, texts?: Record<string, string>, color?: string | null, thumb = true) {
  if (!item.id.startsWith("builtin:") || !(item.fields?.length || item.color)) return itemUrl(item, thumb);
  const q = new URLSearchParams({ texts: JSON.stringify(texts ?? {}), thumb: String(thumb) });
  if (color) q.set("color", color);
  return `/api/library/builtin/frame/${item.id.split("/")[1]}/render?${q}`;
}

export const MOOD_LABELS: Record<string, string> = {
  alegre: "Alegre", divertida: "Divertida", fiesta: "Fiesta", latina: "Latina", urbana: "Urbana", epica: "Épica",
  motivacion: "Motivación", tension: "Tensión", triste: "Triste", romantica: "Romántica", relajada: "Relajada", gamer: "Gamer", retro: "Retro",
};
export const SOUND_GROUPS: Record<string, string> = {
  impacto: "Impactos", transicion: "Transiciones", reaccion: "Reacciones", comico: "Cómicos", ambiente: "Ambiente", interfaz: "Interfaz",
};
const SWATCHES = ["#ef4444", "#f97316", "#facc15", "#22c55e", "#06b6d4", "#2563eb", "#8b5cf6", "#d946ef", "#ec4899", "#ffffff", "#111827"];

/** Texts and colour of an editable frame («ÚLTIMA HORA», your @, the follow button…). */
export function FrameFields({ item, value, onChange }: { item: LibraryItem; value: RenderOptions; onChange: (v: RenderOptions) => void }) {
  if (!item.fields?.length && !item.color) return null;
  const texts = value.frame_texts ?? {};
  const color = value.frame_color ?? item.color ?? null;
  return (
    <div className="space-y-3 rounded-2xl bg-black/25 p-3">
      <p className="text-xs font-semibold text-white/70">{`✏️ Personaliza el marco «${item.name}»`}</p>
      {item.fields?.map((f) => (
        <label key={f.id} className="block text-xs text-white/55">
          {f.label}
          <input className="input-glass mt-1 !min-h-10 !py-2 text-sm" maxLength={f.max} value={texts[f.id] ?? f.default}
                 placeholder={f.default} onChange={(e) => onChange({ ...value, frame_texts: { ...texts, [f.id]: e.target.value } })} />
        </label>
      ))}
      {item.color && (
        <div>
          <p className="mb-1.5 text-xs text-white/55">Color</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {SWATCHES.map((c) => (
              <button key={c} type="button" onClick={() => onChange({ ...value, frame_color: c })} aria-label={c}
                      className={`h-8 w-8 rounded-full border-2 ${color?.toLowerCase() === c ? "border-white" : "border-white/15"}`} style={{ background: c }} />
            ))}
            <input type="color" value={color ?? "#ffffff"} onChange={(e) => onChange({ ...value, frame_color: e.target.value })}
                   className="h-8 w-10 cursor-pointer rounded-lg bg-transparent" aria-label="Otro color" />
          </div>
        </div>
      )}
    </div>
  );
}

/** A picture that never shows the browser's broken-image "?": it tries each
 *  address in turn (the customised frame, then the plain one) and, if none
 *  loads, shows the item's name instead. */
export function SafeImg({ srcs, name, className, onFail }: { srcs: string[]; name?: string; className?: string; onFail?: () => void }) {
  const [i, setI] = useState(0);
  const key = srcs.join("|");
  const [seen, setSeen] = useState(key);
  if (seen !== key) { setSeen(key); setI(0); }
  if (i >= srcs.length) {
    return onFail ? null : (
      <span className="grid h-full w-full place-items-center rounded-lg bg-[linear-gradient(160deg,#3b2a4d,#1b1424)] px-1 text-center text-[10px] leading-tight text-white/70">
        {name || "🖼️"}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={srcs[i]} alt={name ?? ""} loading="lazy" className={className}
         onError={() => { const n = i + 1; setI(n); if (n >= srcs.length) onFail?.(); }} />
  );
}

function Thumb({ item, value }: { item: LibraryItem; value?: RenderOptions }) {
  if (item.kind === "logo" || item.kind === "frame" || item.kind === "image") {
    const mine = item.kind === "frame" && value?.frame_id === item.id;
    const first = item.kind === "frame" ? frameUrl(item, mine ? value?.frame_texts : undefined, mine ? value?.frame_color : undefined) : itemUrl(item, true);
    const plain = itemUrl(item, true);
    return (
      <SafeImg srcs={first === plain ? [first] : [first, plain]} name={item.name}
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
  const items: Record<LibraryKind, LibraryItem[]> = { logo: lib.logos, frame: lib.frames, music: lib.music, sound: lib.sounds, image: [], broll: [] };
  const set = (field: (typeof ROWS)[number]["field"], id: string | null) =>
    onChange({ ...value, [field]: id, ...(field === "frame_id" && id !== value.frame_id ? { frame_texts: {}, frame_color: null } : {}) });
  const [mood, setMood] = useState("");
  const [group, setGroup] = useState("");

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
        const all = items[row.kind];
        const list = row.kind === "music" && mood ? all.filter((i) => !i.builtin || i.moods?.includes(mood))
          : row.kind === "sound" && group ? all.filter((i) => !i.builtin || i.group === group) : all;
        const chips = row.kind === "music" ? MOOD_LABELS : row.kind === "sound" ? SOUND_GROUPS : null;
        const chip = row.kind === "music" ? mood : group;
        const setChip = row.kind === "music" ? setMood : setGroup;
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
            {chips && (
              <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 text-xs [scrollbar-width:none]">
                {[["", "Todas"], ...Object.entries(chips)].map(([k, l]) => (
                  <button key={k} type="button" onClick={() => setChip(k)} aria-pressed={chip === k}
                          className={`shrink-0 rounded-full px-3 py-1.5 ${chip === k ? "bg-white text-black" : "bg-white/8 text-white/65"}`}>{l}</button>
                ))}
              </div>
            )}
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
                    <Thumb item={it} value={value} />
                  </button>
                  <span className="mt-0.5 block w-16 truncate text-center text-[10px] text-white/50" data-no-translate={!it.builtin || undefined}>{it.name}</span>
                  {it.builtin ? (
                    <span className="absolute -right-1 -top-1 rounded-full bg-fuchsia-500 px-1.5 text-[9px] font-bold leading-4 text-white">{it.fields?.length || it.color ? "✏️" : "Clipeo"}</span>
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
            {row.kind === "frame" && selected && (() => {
              const it = all.find((i) => i.id === selected);
              return it ? <FrameFields item={it} value={value} onChange={onChange} /> : null;
            })()}
            {row.kind === "music" && selected && (
              <label className="flex items-center justify-between gap-3 rounded-xl bg-black/20 px-3 py-2 text-xs">
                <span>🌊 La música juega con la voz<span className="block text-white/45">baja cuando hablan y sube en las pausas</span></span>
                <input type="checkbox" checked={value.music_duck === "flow"} className="h-5 w-5 accent-fuchsia-500"
                       onChange={(e) => onChange({ ...value, music_duck: e.target.checked ? "flow" : "normal",
                                                   music_volume: e.target.checked ? Math.max(value.music_volume, 0.35) : Math.min(value.music_volume, 0.2) })} />
              </label>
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
