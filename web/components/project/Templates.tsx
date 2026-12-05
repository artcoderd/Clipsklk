"use client";

import { useEffect, useState } from "react";

import { api, errorMessage, type LibraryItem, type RenderOptions, type Style } from "@/lib/api";
import { SubtitlePreview } from "../SubtitlePreview";
import { frameUrl, itemUrl, SafeImg } from "./BrandKit";

export type MyTemplate = { id: string; name: string; data: Partial<RenderOptions> };

/** One tap sets the subtitle style, frame, music and start sound together. */
export const TEMPLATES: { key: string; name: string; emoji: string; style: string; frame: string | null; music: string | null;
  sound: string | null; bg: string }[] = [
  { key: "flow", name: "Flow", emoji: "🌊", style: "preset:flow", frame: null, music: "reggaeton", sound: "whoosh",
    bg: "linear-gradient(160deg,#134e4a,#111827 65%)" },
  { key: "gamer", name: "Gamer", emoji: "🎮", style: "preset:gamer", frame: "gamer", music: "gaming", sound: "glitch",
    bg: "linear-gradient(160deg,#0e7490,#111827 65%)" },
  { key: "podcast", name: "Podcast", emoji: "🎙️", style: "preset:podcast", frame: "podcast", music: "lofi", sound: "whoosh",
    bg: "linear-gradient(160deg,#4c1d95,#111827 65%)" },
  { key: "noticias", name: "Noticias", emoji: "📰", style: "preset:caja", frame: "noticias", music: "suspenso", sound: "impacto",
    bg: "linear-gradient(160deg,#991b1b,#111827 65%)" },
  { key: "epico", name: "Épico", emoji: "⚡", style: "preset:impacto", frame: "fuego", music: "epico", sound: "boom",
    bg: "linear-gradient(160deg,#9a3412,#111827 65%)" },
  { key: "divertido", name: "Divertido", emoji: "😂", style: "preset:comic", frame: "comic", music: "divertido", sound: "ding",
    bg: "linear-gradient(160deg,#a16207,#111827 65%)" },
  { key: "fiesta", name: "Fiesta", emoji: "🎉", style: "preset:fuego", frame: "glitch", music: "reggaeton", sound: "bocina",
    bg: "linear-gradient(160deg,#7e22ce,#111827 65%)" },
  { key: "motivacion", name: "Motivación", emoji: "🏆", style: "preset:impacto", frame: "dorado", music: "cinematico", sound: "riser",
    bg: "linear-gradient(160deg,#854d0e,#111827 65%)" },
  { key: "romantico", name: "Romántico", emoji: "💖", style: "preset:elegante", frame: "corazones", music: "piano", sound: "notificacion",
    bg: "linear-gradient(160deg,#9d174d,#111827 65%)" },
  { key: "retro", name: "Retro", emoji: "📼", style: "preset:neonflow", frame: "retrotv", music: "synthwave", sound: "scratch",
    bg: "linear-gradient(160deg,#0f766e,#111827 65%)" },
  { key: "hiphop", name: "Hip hop", emoji: "🎤", style: "preset:contorno", frame: "glitch", music: "hiphop", sound: "scratch",
    bg: "linear-gradient(160deg,#334155,#111827 65%)" },
  { key: "historia", name: "Historia", emoji: "📱", style: "preset:clasico", frame: "historia", music: "deephouse", sound: "pop",
    bg: "linear-gradient(160deg,#1e3a8a,#111827 65%)" },
  { key: "emotivo", name: "Emotivo", emoji: "🥹", style: "preset:elegante", frame: "polaroid", music: "piano", sound: "campana",
    bg: "linear-gradient(160deg,#44403c,#111827 65%)" },
  { key: "envivo", name: "En vivo", emoji: "🔴", style: "preset:karaoke", frame: "envivo", music: null, sound: "riser",
    bg: "linear-gradient(160deg,#be123c,#111827 65%)" },
  { key: "simple", name: "Simple", emoji: "✨", style: "preset:clasico", frame: null, music: null, sound: null,
    bg: "linear-gradient(160deg,#3b2a4d,#1b1424 60%)" },
];

export function applyTemplate(r: RenderOptions, key: string): RenderOptions {
  const t = TEMPLATES.find((x) => x.key === key)!;
  return { ...r, style_id: t.style, subtitles: true, frame_id: t.frame ? `builtin:frame/${t.frame}` : null, frame_texts: {}, frame_color: null,
           ...(t.key === "flow" ? { music_duck: "flow" as const, music_volume: 0.4 } : {}),
           music_id: t.music ? `builtin:music/${t.music}` : null, intro_sound_id: t.sound ? `builtin:sound/${t.sound}` : null };
}

export function currentTemplate(r: RenderOptions): string | null {
  return TEMPLATES.find((t) => {
    const a = applyTemplate(r, t.key);
    return a.style_id === r.style_id && a.frame_id === (r.frame_id ?? null) && a.music_id === (r.music_id ?? null)
      && a.intro_sound_id === (r.intro_sound_id ?? null) && !r.frame_color && !Object.keys(r.frame_texts ?? {}).length;
  })?.key ?? null;
}

const KEYS = ["style_id", "frame_id", "frame_texts", "frame_color", "music_id", "intro_sound_id"] as const;
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Clipeo's templates + «Mis plantillas» (saved by the user, with their texts and colours). */
export function TemplatePicker({ value, onChange }: { value: RenderOptions; onChange: (r: RenderOptions) => void }) {
  const cur = currentTemplate(value);
  const [mine, setMine] = useState<MyTemplate[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => { api<MyTemplate[]>("/templates").then(setMine).catch(() => {}); }, []);
  const isMine = (t: MyTemplate) => KEYS.every((k) => same(t.data[k] ?? (k === "frame_texts" ? {} : null), value[k] ?? (k === "frame_texts" ? {} : null)));
  async function save() {
    const name = window.prompt("Nombre de tu plantilla");
    if (!name?.trim()) return;
    setSaving(true);
    setMsg("");
    try {
      const data = Object.fromEntries(KEYS.map((k) => [k, value[k] ?? (k === "frame_texts" ? {} : null)]));
      const t = await api<MyTemplate>("/templates", { method: "POST", json: { name: name.trim().slice(0, 40), data } });
      setMine([t, ...mine]);
      setMsg("Guardada ✓");
    } catch (e) {
      setMsg(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }
  async function remove(t: MyTemplate) {
    if (!window.confirm(`¿Borrar la plantilla «${t.name}»?`)) return;
    await api(`/templates/${t.id}`, { method: "DELETE" }).catch(() => {});
    setMine(mine.filter((x) => x.id !== t.id));
  }
  return (
    <div className="space-y-2">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]" role="radiogroup" aria-label="Plantillas">
        {mine.map((t) => (
          <span key={t.id} className="relative shrink-0">
            <button type="button" role="radio" aria-checked={isMine(t)} onClick={() => onChange({ ...value, frame_texts: {}, frame_color: null, ...t.data } as RenderOptions)}
                    className={`flex min-h-12 items-center gap-2 rounded-2xl px-3 pr-7 text-sm font-semibold transition ${isMine(t) ? "bg-white text-black" : "bg-fuchsia-500/20 text-white hover:bg-fuchsia-500/30"}`}>
              <span className="text-lg">⭐</span><span data-no-translate>{t.name}</span>
            </button>
            <button type="button" onClick={() => remove(t)} aria-label={`Borrar ${t.name}`}
                    className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-black/60 text-[10px] text-white/70 hover:bg-red-500">✕</button>
          </span>
        ))}
        {TEMPLATES.map((t) => (
          <button key={t.key} type="button" role="radio" aria-checked={cur === t.key} onClick={() => onChange(applyTemplate(value, t.key))}
                  className={`flex min-h-12 shrink-0 items-center gap-2 rounded-2xl px-3 text-sm font-semibold transition ${cur === t.key ? "bg-white text-black" : "bg-white/8 text-white/75 hover:bg-white/12"}`}>
            <span className="text-lg">{t.emoji}</span>{t.name}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button type="button" onClick={save} disabled={saving} className="rounded-full bg-white/8 px-3 py-1.5 text-white/75 hover:bg-white/12">
          {saving ? "Guardando…" : "⭐ Guardar como mi plantilla"}
        </button>
        <span className="text-white/45">Cambia textos, colores, música o letra en «Mi marca» y guárdala para siempre.</span>
        {msg && <span className="text-fuchsia-200">{msg}</span>}
      </div>
    </div>
  );
}

/** A phone showing how the clip will look: subtitles, frame and logo. */
export function BrandPreview({ value, styles, frames, logos, music, sounds }: {
  value: RenderOptions; styles: Style[]; frames: LibraryItem[]; logos: LibraryItem[]; music: LibraryItem[]; sounds: LibraryItem[];
}) {
  const style = styles.find((s) => s.id === value.style_id) ?? styles.find((s) => s.id === "preset:clasico");
  const frame = frames.find((f) => f.id === value.frame_id);
  const logo = logos.find((l) => l.id === value.logo_id);
  const song = music.find((m) => m.id === value.music_id);
  const sound = sounds.find((s) => s.id === value.intro_sound_id);
  const bg = TEMPLATES.find((t) => t.key === currentTemplate(value))?.bg;
  return (
    <div className="flex items-center gap-4">
      <div className="relative w-28 shrink-0 sm:w-36">
        {style && value.subtitles ? (
          <SubtitlePreview style={style.config} small background={bg} text="mira lo que acaba de pasar aquí" />
        ) : (
          <div className="aspect-[9/16] w-full rounded-2xl border border-white/10" style={{ background: bg ?? "linear-gradient(160deg,#3b2a4d,#1b1424 60%)" }} />
        )}
        {frame && (
          <SafeImg srcs={[frameUrl(frame, value.frame_texts, value.frame_color, true), itemUrl(frame, true)]} onFail={() => {}}
                   className="pointer-events-none absolute inset-0 h-full w-full rounded-2xl object-cover" />
        )}
        {logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={itemUrl(logo)} alt="" className={`pointer-events-none absolute top-[4%] w-[22%] object-contain ${value.logo_position === "top-left" ? "left-[5%]" : "right-[5%]"}`} />
        )}
      </div>
      <ul className="min-w-0 space-y-1.5 text-xs text-white/65">
        <li><span className="text-white/40">Letra:</span> <b className="text-white" data-no-translate={style && !style.preset ? true : undefined}>{value.subtitles ? style?.name ?? "Clásico" : "Sin subtítulos"}</b></li>
        <li><span className="text-white/40">Marco:</span> <b className="text-white">{frame?.name ?? "Ninguno"}</b></li>
        <li><span className="text-white/40">Música:</span> <b className="text-white">{song?.name ?? "Sin música"}</b></li>
        <li><span className="text-white/40">Sonido al inicio:</span> <b className="text-white">{sound?.name ?? "Ninguno"}</b></li>
        {logo && <li><span className="text-white/40">Logo:</span> <b className="text-white">✓</b></li>}
      </ul>
    </div>
  );
}
