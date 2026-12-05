"use client";

import { VideoLook } from "@/components/VideoLook";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Icon3D } from "@/components/brand/Icon3D";
import { BrandKit } from "@/components/project/BrandKit";
import { BrandPreview, TemplatePicker, applyTemplate } from "@/components/project/Templates";
import { Loading, Shell } from "@/components/Shell";
import { Button, Card, ErrorText, ProgressBar } from "@/components/ui";
import { DEFAULT_RENDER, api, errorMessage, uploadAutoEdit, type AutoEditOptions, type Format, type RenderOptions, type VoiceAIStatus } from "@/lib/api";
import { useLibrary } from "@/lib/useLibrary";
import { useMe } from "@/lib/useMe";

const MAX = 10;
const LENGTHS: [number | null, string][] = [[15, "15 s"], [30, "30 s"], [60, "1 min"], [90, "1:30"], [null, "Todo"]];
const PACES: [AutoEditOptions["pace"], string, string][] = [
  ["calm", "Tranquilo", "deja respirar las pausas"],
  ["normal", "Normal", "quita los silencios"],
  ["fast", "Rápido", "cortes pegados y zoom, estilo TikTok"],
];

type Item = { file: File; url: string; seconds: number | null };

function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>{label}<span className="block text-xs text-white/50">{hint}</span></span>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="h-6 w-6 shrink-0 accent-fuchsia-500" />
    </label>
  );
}

/** Emojis + «Voz IA» (ElevenLabs): voz limpia y narrador, en Pro e Ilimitado. */
function Extras({ opts, set, voiceAI, admin }: {
  opts: AutoEditOptions; set: (p: Partial<AutoEditOptions>) => void; voiceAI: VoiceAIStatus | "error" | null; admin: boolean;
}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const st = voiceAI && voiceAI !== "error" ? voiceAI : null;
  const included = admin || !!st?.included;      // the owner and admins always have it
  const usable = included && !!st?.ready && (admin || st.left === null || st.left >= 200);
  const voices = st?.voices ?? [];
  const chosen = opts.narrator_voice ?? voices[0]?.id ?? null;
  function preview(id: string, url: string | null) {
    audio.current?.pause();
    if (!url || playing === id) { setPlaying(null); return; }
    const a = new Audio(url);
    audio.current = a;
    a.onended = () => setPlaying(null);
    a.play().then(() => setPlaying(id)).catch(() => setPlaying(null));
  }
  useEffect(() => () => audio.current?.pause(), []);
  return (
    <div className="space-y-3 rounded-2xl bg-black/20 p-4">
      <Toggle on={opts.emojis !== false} onChange={(v) => set({ emojis: v })} label="😀 Emojis según lo que se dice"
              hint="aparecen solos cuando dices «dinero», «fuego», «amor», «gané»…" />
      <div className="border-t border-white/10 pt-3">
        <p className="flex items-center justify-between text-sm font-semibold">
          <span>🎙️ Voz IA</span>
          {st && !admin && st.included && st.ready && st.left !== null && (
            <span className="text-xs font-normal text-white/45">{Math.max(0, Math.floor(st.left / 1000))} usos aprox. este mes</span>
          )}
        </p>
        {voiceAI === null ? (
          <p className="mt-2 text-xs text-white/45">Cargando…</p>
        ) : voiceAI === "error" ? (
          <p className="mt-2 text-xs text-white/45">No pudimos cargar la Voz IA. Recarga la página.</p>
        ) : !included ? (
          <a href="/planes" className="mt-2 block rounded-xl bg-white/6 p-3 text-xs text-white/60">
            🔒 Voz limpia y narrador con IA están en los planes <b className="text-white">Pro</b> e <b className="text-white">Ilimitado</b>. Ver planes →
          </a>
        ) : !st?.ready ? (
          <p className="mt-2 text-xs text-white/45">
            {st?.own_key ? <>Conecta tu clave de ElevenLabs en <Link href="/cuenta" className="underline">Mi cuenta</Link> para usar la Voz IA.</>
              : admin ? "Falta conectar ElevenLabs: pon ELEVENLABS_API_KEY en el archivo .env y reinicia Clipeo." : "La Voz IA no está disponible en este momento."}
          </p>
        ) : !usable ? (
          <p className="mt-2 text-xs text-white/45">Ya usaste la Voz IA de este mes. Vuelve el próximo mes.</p>
        ) : (
          <div className="mt-2 space-y-3">
            <Toggle on={!!opts.clean_voice} onChange={(v) => set({ clean_voice: v })} label="🎧 Voz limpia"
                    hint="quita ruido, eco y viento; tu voz suena de estudio" />
            <Toggle on={!!opts.narrator} onChange={(v) => set({ narrator: v, narrator_voice: v ? chosen : opts.narrator_voice })} label="🗣️ Narrador"
                    hint={opts.hook === "none" ? "lee el título del inicio (activa «Título al inicio»)" : "una voz profesional lee el título del inicio"} />
            {opts.narrator && voices.length > 0 && (
              <div className="grid grid-cols-2 gap-2">
                {voices.map((v) => (
                  <div key={v.id} className={`flex items-center gap-1 rounded-xl p-2 text-left text-xs ${chosen === v.id ? "bg-white text-black" : "bg-white/8 text-white/75"}`}>
                    <button type="button" className="min-w-0 flex-1 text-left" aria-pressed={chosen === v.id} onClick={() => set({ narrator_voice: v.id })}>
                      <b className="block truncate">{v.name}</b><span className="line-clamp-2 opacity-70">{v.description}</span>
                    </button>
                    {v.preview_url && (
                      <button type="button" aria-label={`Escuchar a ${v.name}`} onClick={() => preview(v.id, v.preview_url)}
                              className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-black/15">{playing === v.id ? "⏸" : "▶"}</button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** «Editor automático»: several clips in, one finished video out. */
export default function AutoEditorPage() {
  const router = useRouter();
  const { user, loading } = useMe();
  const library = useLibrary(!!user, true);
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [render, setRender] = useState<RenderOptions>(() => applyTemplate(DEFAULT_RENDER, "epico"));
  const [opts, setOpts] = useState<AutoEditOptions>({ auto: true, pace: "normal", target_seconds: 60, remove_silences: true, hook: "auto",
                                                       hook_text: "", whoosh: true, zoom: true,
                                                       clean_voice: false, narrator: false, narrator_voice: null, emojis: true });
  const [voiceAI, setVoiceAI] = useState<VoiceAIStatus | "error" | null>(null);
  const [brand, setBrand] = useState(false);
  const [pct, setPct] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  useEffect(() => {
    if (!user) return;
    const load = () => api<VoiceAIStatus>("/billing/voice-ai");
    load().then(setVoiceAI).catch(() => setTimeout(() => load().then(setVoiceAI).catch(() => setVoiceAI("error")), 2500));
  }, [user]);
  useEffect(() => () => items.forEach((i) => URL.revokeObjectURL(i.url)), []);   // eslint-disable-line react-hooks/exhaustive-deps

  function add(list: FileList | File[]) {
    setError("");
    const videos = Array.from(list).filter((f) => f.type.startsWith("video/") || /\.(mp4|mov|mkv|webm|m4v|avi)$/i.test(f.name));
    const room = MAX - items.length;
    const next = videos.slice(0, room).map((file) => ({ file, url: URL.createObjectURL(file), seconds: null }));
    if (videos.length > room) setError(`Máximo ${MAX} clips.`);
    setItems((prev) => [...prev, ...next]);
  }
  const move = (i: number, d: number) => setItems((prev) => {
    const out = [...prev];
    const j = i + d;
    if (j < 0 || j >= out.length) return prev;
    [out[i], out[j]] = [out[j], out[i]];
    return out;
  });
  const remove = (i: number) => setItems((prev) => {
    URL.revokeObjectURL(prev[i].url);
    return prev.filter((_, k) => k !== i);
  });
  const set = (p: Partial<AutoEditOptions>) => setOpts((o) => ({ ...o, ...p }));

  async function go() {
    setError("");
    setPct(0);
    try {
      const job = await uploadAutoEdit(items.map((i) => i.file), opts, render, setPct);
      router.push(`/jobs/${job.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setPct(null);
    }
  }

  if (loading || !user) return <Loading />;
  const total = items.reduce((s, i) => s + (i.seconds ?? 0), 0);
  const size = items.reduce((s, i) => s + i.file.size, 0) / 1024 / 1024;

  return (
    <Shell user={user} wide>
      <div className="mb-6 flex items-start gap-4">
        <Icon3D kind="magic" size={60} />
        <div>
          <h1 className="text-3xl font-black">Editor automático</h1>
          <p className="mt-1 max-w-2xl text-white/60">
            Sube tus clips y Clipeo los convierte en un video listo para publicar: sin silencios, con subtítulos animados,
            música, título de gancho, zoom y efectos.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card className="space-y-4">
            <h2 className="flex items-center gap-2 font-bold">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-pink-500 to-orange-400 text-sm">1</span>
              Sube tus clips <span className="text-sm font-normal text-white/40">{`${items.length}/${MAX} · en el orden en que saldrán`}</span>
            </h2>
            <button type="button" onClick={() => input.current?.click()}
                    onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
                    onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
                    className={`flex min-h-28 w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed p-4 text-center transition ${drag ? "border-fuchsia-400 bg-fuchsia-500/10" : "border-white/15 bg-black/20 hover:border-fuchsia-400/60"}`}>
              <span className="text-3xl">🎞️</span>
              <span className="mt-2 text-sm text-white/70">Toca para elegir videos (o arrástralos aquí)</span>
              <span className="text-xs text-white/40">MP4, MOV, WEBM… de tu teléfono o computadora</span>
            </button>
            <input ref={input} type="file" accept="video/*" multiple hidden onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = ""; }} />
            {items.length > 0 && (
              <ul className="space-y-2">
                {items.map((it, i) => (
                  <li key={it.url} className="flex items-center gap-3 rounded-2xl bg-black/25 p-2">
                    <span className="w-5 text-center text-sm font-bold text-fuchsia-300">{i + 1}</span>
                    <video src={it.url} muted playsInline preload="metadata" className="h-14 w-10 shrink-0 rounded-lg bg-black object-cover"
                           onLoadedMetadata={(e) => { const d = e.currentTarget.duration; setItems((prev) => prev.map((x) => x.url === it.url ? { ...x, seconds: d } : x)); }} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm" data-no-translate>{it.file.name}</span>
                      <span className="text-xs text-white/45">{it.seconds ? fmt(it.seconds) : "…"} · {(it.file.size / 1024 / 1024).toFixed(1)} MB</span>
                    </span>
                    <span className="flex shrink-0 gap-1">
                      <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Mover arriba"
                              className="h-9 w-9 rounded-xl bg-white/8 disabled:opacity-30">↑</button>
                      <button type="button" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Mover abajo"
                              className="h-9 w-9 rounded-xl bg-white/8 disabled:opacity-30">↓</button>
                      <button type="button" onClick={() => remove(i)} aria-label="Quitar" className="h-9 w-9 rounded-xl bg-white/8 hover:bg-red-500/30">✕</button>
                    </span>
                  </li>
                ))}
                <li className="px-2 text-xs text-white/45">{`Total: ${fmt(total)} · ${size.toFixed(1)} MB`}</li>
              </ul>
            )}
          </Card>

          <Card className="space-y-3">
            <h2 className="flex items-center gap-2 font-bold">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-pink-500 to-orange-400 text-sm">2</span>
              ¿Quién elige el estilo?
            </h2>
            <div className="grid grid-cols-2 gap-2" role="radiogroup">
              <button type="button" role="radio" aria-checked={opts.auto} onClick={() => set({ auto: true })}
                      className={`rounded-2xl p-3 text-left ${opts.auto ? "bg-gradient-to-br from-violet-500 to-pink-500 text-white shadow-lg shadow-pink-500/20" : "bg-white/8 text-white/75"}`}>
                <b className="block text-base">✨ Automático</b>
                <span className="text-xs opacity-85">Clipeo mira tu video y elige todo</span>
              </button>
              <button type="button" role="radio" aria-checked={!opts.auto} onClick={() => set({ auto: false })}
                      className={`rounded-2xl p-3 text-left ${!opts.auto ? "bg-white text-black" : "bg-white/8 text-white/75"}`}>
                <b className="block text-base">🎛️ Yo elijo</b>
                <span className="text-xs opacity-70">plantilla, música, ritmo y duración</span>
              </button>
            </div>
            {opts.auto && (
              <ul className="space-y-1.5 rounded-2xl bg-black/20 p-4 text-sm text-white/75">
                <li>👂 Escucha si hay conversación, risas, gritos o música</li>
                <li>🧠 Entiende de qué trata (juegos, noticias, humor, amor, fiesta, motivación…)</li>
                <li>🎨 Elige la plantilla: letra, marco, música y sonido de entrada</li>
                <li>✂️ Decide el ritmo y la duración, y quita los silencios</li>
                <li>💥 Pone efectos de sonido en los mejores momentos y un título de gancho</li>
              </ul>
            )}
          </Card>

          {!opts.auto && (
          <Card className="space-y-4">
            <h2 className="flex items-center gap-2 font-bold">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-white/15 text-sm">🎨</span>
              Elige el estilo
            </h2>
            <TemplatePicker value={render} onChange={setRender} />
            <div className="rounded-2xl bg-black/20 p-3">
              <BrandPreview value={render} styles={library.styles} frames={library.frames} logos={library.logos} music={library.music} sounds={library.sounds} />
            </div>
            <button type="button" onClick={() => setBrand((v) => !v)} className="text-sm text-white/60 underline hover:text-white">
              {brand ? "Ocultar" : "Cambiar música, marco, sonido o logo"}
            </button>
            {brand && <BrandKit value={render} onChange={setRender} lib={library} />}
          </Card>
          )}
        </div>

        <Card className="h-fit space-y-5">
          <h2 className="flex items-center gap-2 font-bold">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-pink-500 to-orange-400 text-sm">3</span>
            {opts.auto ? "¡Listo para editar!" : "¿Cómo lo quieres?"}
          </h2>
          <FormatPicker value={render.format} onChange={(format) => setRender({ ...render, format })} />
          {opts.auto ? (
            <>
              <p className="text-sm text-white/65">Sube tus clips y toca el botón. Clipeo hace todo solo y al final te dice qué eligió y por qué. Después puedes retocarlo.</p>
              <VideoLook value={render} onChange={setRender} />
            </>
          ) : (<>
          <div>
            <p className="mb-2 text-sm text-white/70">Duración del video final</p>
            <div className="flex flex-wrap gap-2">
              {LENGTHS.map(([v, l]) => (
                <button key={l} type="button" onClick={() => set({ target_seconds: v })} aria-pressed={opts.target_seconds === v}
                        className={`min-h-10 rounded-xl px-3 text-sm ${opts.target_seconds === v ? "accent-gradient" : "bg-white/8 text-white/70"}`}>{l}</button>
              ))}
            </div>
            <p className="mt-1 text-xs text-white/40">Si tus clips duran más, nos quedamos con los mejores momentos de cada uno.</p>
          </div>
          <div>
            <p className="mb-2 text-sm text-white/70">Ritmo</p>
            <div className="grid grid-cols-3 gap-2">
              {PACES.map(([v, l, h]) => (
                <button key={v} type="button" onClick={() => set({ pace: v })} aria-pressed={opts.pace === v}
                        className={`rounded-2xl p-2 text-left text-sm ${opts.pace === v ? "bg-white text-black" : "bg-white/8 text-white/75"}`}>
                  <b className="block">{l}</b><span className="text-[11px] opacity-70">{h}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-3 rounded-2xl bg-black/20 p-4">
            <Toggle on={opts.remove_silences} onChange={(v) => set({ remove_silences: v })} label="Quitar silencios" hint="corta las pausas y los «eeh»" />
            <Toggle on={render.subtitles} onChange={(v) => setRender({ ...render, subtitles: v })} label="Subtítulos animados" hint="palabra por palabra, con la letra de la plantilla" />
            <Toggle on={opts.zoom} onChange={(v) => set({ zoom: v })} label="Zoom y movimiento de cámara" hint="sigue a quien habla y acerca en los momentos fuertes" />
            <Toggle on={opts.whoosh} onChange={(v) => set({ whoosh: v })} label="Whoosh entre clips" hint="un efecto de sonido en cada cambio de clip" />
            <Toggle on={opts.broll !== false} onChange={(v) => set({ broll: v })} label="Tomas de apoyo" hint="clips de stock cuando se mencionan sus palabras" />
          </div>
          <VideoLook value={render} onChange={setRender} />
          <div>
            <p className="mb-2 text-sm text-white/70">Título al inicio</p>
            <div className="flex flex-wrap gap-2">
              {([["auto", "Automático"], ["custom", "Escribirlo"], ["none", "Sin título"]] as const).map(([v, l]) => (
                <button key={v} type="button" onClick={() => set({ hook: v })} aria-pressed={opts.hook === v}
                        className={`min-h-10 rounded-xl px-3 text-sm ${opts.hook === v ? "accent-gradient" : "bg-white/8 text-white/70"}`}>{l}</button>
              ))}
            </div>
            {opts.hook === "custom" && (
              <input className="input-glass mt-2" maxLength={110} placeholder="Ej.: NO VAS A CREER LO QUE PASÓ"
                     value={opts.hook_text} onChange={(e) => set({ hook_text: e.target.value })} />
            )}
            {opts.hook === "auto" && <p className="mt-1 text-xs text-white/40">Usamos la frase más fuerte de tu video como gancho.</p>}
          </div>

          </>)}
          <Extras opts={opts} set={set} voiceAI={voiceAI} admin={user.role === "owner" || user.role === "admin"} />
          {pct !== null && (
            <div className="space-y-1">
              <ProgressBar value={pct} />
              <p className="text-xs text-white/50">{`Subiendo… ${pct}%`}</p>
            </div>
          )}
          <ErrorText>{error}</ErrorText>
          <Button className="w-full text-lg" disabled={!items.length || pct !== null || (opts.hook === "custom" && !opts.hook_text.trim())} onClick={go}>
            {pct !== null ? "Subiendo…" : "🪄 Editar mi video"}
          </Button>
          <p className="text-center text-xs text-white/40">Tarda unos minutos. Te avisamos cuando esté listo y luego puedes retocarlo en el editor.</p>
        </Card>
      </div>
    </Shell>
  );
}

const FORMAT_CHOICES: [Format, string, string, number, number][] = [
  ["9:16", "Vertical", "TikTok · Reels · Shorts", 9, 16],
  ["4:5", "Feed", "Instagram y Facebook", 4, 5],
  ["1:1", "Cuadrado", "Feed y anuncios", 1, 1],
  ["16:9", "Horizontal", "YouTube", 16, 9],
];

/** The shape of the finished video: the clips are joined and edited in that format. */
function FormatPicker({ value, onChange }: { value: Format; onChange: (f: Format) => void }) {
  return (
    <div>
      <p className="mb-2 text-sm text-white/70">Formato del video</p>
      <div className="grid grid-cols-4 gap-2">
        {FORMAT_CHOICES.map(([f, name, hint, w, h]) => {
          const on = value === f;
          const scale = 34 / Math.max(w, h);
          return (
            <button key={f} type="button" onClick={() => onChange(f)} aria-pressed={on} title={`${f} · ${hint}`}
                    className={`flex flex-col items-center gap-1.5 rounded-2xl p-2 text-center transition ${on ? "bg-white text-black" : "bg-white/8 text-white/75 hover:bg-white/12"}`}>
              <span className="grid h-10 place-items-center">
                <span className={`block rounded-[5px] border-2 ${on ? "border-black/80 bg-gradient-to-br from-fuchsia-500 to-orange-400" : "border-white/50"}`}
                      style={{ width: w * scale, height: h * scale }} />
              </span>
              <b className="text-xs leading-none">{f}</b>
              <span className="text-[10px] leading-tight opacity-70">{name}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-xs text-white/40">{FORMAT_CHOICES.find((c) => c[0] === value)?.[2]}. Si un clip tiene otra forma, Clipeo lo acomoda sin deformarlo.</p>
    </div>
  );
}
