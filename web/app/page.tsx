"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { Icon3D } from "@/components/brand/Icon3D";
import { JobCard, jobTitle } from "@/components/JobCard";
import { BrandKit } from "@/components/project/BrandKit";
import { StylePicker } from "@/components/project/StylePicker";
import { BrandPreview, TemplatePicker } from "@/components/project/Templates";
import { Welcome } from "@/components/Welcome";
import { looksLive } from "@/lib/detect";
import { RenderOptionsForm } from "@/components/RenderOptionsForm";
import { Loading, Shell } from "@/components/Shell";
import { Button, Card, ErrorText, ProgressBar } from "@/components/ui";
import Link from "next/link";

import { api, DEFAULT_RENDER, errorMessage, fmtTime, FORMAT_LABELS, LAYOUT_LABELS, LIVE_STATUS, PLATFORM_LABELS,
         uploadVideo, type Job, type Live, type RenderOptions } from "@/lib/api";
import { useLibrary } from "@/lib/useLibrary";
import { useLang } from "@/lib/i18n";
import { useMe } from "@/lib/useMe";

const OPTIONS_KEY = "clipeo.render";

function loadOptions(): RenderOptions {
  try {
    const saved = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? "null");
    // Gameplay rectangles belong to one video; don't carry them over.
    if (saved) return { ...DEFAULT_RENDER, ...saved, gameplay: null };
  } catch {}
  return DEFAULT_RENDER;
}

const DURATIONS = [15, 30, 45, 60, 90];

export default function Home() {
  const router = useRouter();
  const { user, loading } = useMe();
  const [liveOverride, setLiveOverride] = useState<boolean | null>(null);   // null = detect from the link
  const [tab, setTab] = useState<"link" | "file">("link");
  const [lives, setLives] = useState<Live[]>([]);
  const [autoClips, setAutoClips] = useState(true);
  const [useChat, setUseChat] = useState(true);
  const [keywords, setKeywords] = useState("");
  const [sensitivity, setSensitivity] = useState<Live["sensitivity"]>("normal");
  const [finalClips, setFinalClips] = useState(5);
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [clipCount, setClipCount] = useState(5);
  const [clipDuration, setClipDuration] = useState(45);
  const [busy, setBusy] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const [render, setRender] = useState<RenderOptions>(DEFAULT_RENDER);
  const [showOptions, setShowOptions] = useState(false);
  const library = useLibrary(!!user, true);
  const [deleteDays, setDeleteDays] = useState(0);
  useEffect(() => {
    api<{ auto_delete_days?: number }>("/site/info").then((s) => setDeleteDays(s.auto_delete_days ?? 0)).catch(() => {});
  }, []);
  const [filter, setFilter] = useState<"all" | "live" | "video">("all");
  const [query, setQuery] = useState("");
  const [showStyles, setShowStyles] = useState(false);
  const [showBrand, setShowBrand] = useState(false);
  const { t } = useLang();
  const [listError, setListError] = useState("");

  useEffect(() => setRender(loadOptions()), []);
  function changeRender(r: RenderOptions) {
    setRender(r);
    try {
      localStorage.setItem(OPTIONS_KEY, JSON.stringify(r));
    } catch {}
  }

  const loadJobs = useCallback(() => {
    api<Job[]>("/jobs").then(setJobs).catch(() => {});
    api<Live[]>("/lives").then(setLives).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) return;
    loadJobs();
    const t = setInterval(loadJobs, 5000);
    return () => clearInterval(t);
  }, [user, loadJobs]);

  async function pasteFromClipboard() {
    try {
      setUrl((await navigator.clipboard.readText()).trim());
    } catch {}
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    // Drop library items that no longer exist (deleted on another device).
    const r = {
      ...render,
      music_id: library.music.some((m) => m.id === render.music_id) ? render.music_id : null,
      logo_id: library.logos.some((l) => l.id === render.logo_id) ? render.logo_id : null,
      frame_id: library.frames.some((l) => l.id === render.frame_id) ? render.frame_id : null,
      intro_sound_id: library.sounds.some((l) => l.id === render.intro_sound_id) ? render.intro_sound_id : null,
      style_id: library.styles.some((s) => s.id === render.style_id) ? render.style_id : DEFAULT_RENDER.style_id,
    };
    const aiOpts = { use_ai: false, rules: "" };
    const opts = { clip_count: clipCount, clip_duration: clipDuration, render: r, ai: aiOpts };
    try {
      if (mode === "live") {
        const live = await api<Live>("/lives", {
          method: "POST",
          json: { url, auto_clips: autoClips, use_chat: useChat,
                  keywords: keywords.split(",").map((k) => k.trim()).filter(Boolean), sensitivity, clip_duration: clipDuration, final_clips: finalClips, render: r,
                  ai: aiOpts, ai_review: false },
        });
        router.push(`/live/${live.id}`);
        return;
      }
      let job: Job;
      if (tab === "link") {
        job = await api<Job>("/jobs", { method: "POST", json: { url, ...opts } });
      } else {
        if (!file) throw new Error("no file");
        setUploadPct(0);
        job = await uploadVideo(file, opts, setUploadPct);
      }
      router.push(`/jobs/${job.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
      setUploadPct(null);
    }
  }

  async function removeProject(path: string) {
    if (!window.confirm(t("¿Eliminar este proyecto con todos sus clips? Se libera el espacio y no se puede deshacer."))) return;
    setListError("");
    try {
      await api(path, { method: "DELETE" });
      loadJobs();
    } catch (e) {
      setListError(errorMessage(e));
    }
  }

  if (loading || !user) return <Loading />;

  const detectedLive = looksLive(url);
  const mode: "video" | "live" = tab === "file" ? "video" : (liveOverride ?? detectedLive) ? "live" : "video";
  const style = library.styles.find((x) => x.id === render.style_id);
  const brandCount = [render.logo_id, render.frame_id, render.music_id, render.intro_sound_id].filter(Boolean).length;
  const liveJobIds = new Set(lives.map((l) => l.job_id));
  const q = query.trim().toLowerCase();
  const shownLives = filter === "video" ? [] : lives.filter((l) => !q || l.url.toLowerCase().includes(q));
  const shownJobs = filter === "live" ? [] : jobs.filter((j) => !liveJobIds.has(j.id) && (!q || jobTitle(j).toLowerCase().includes(q)));

  return (
    <Shell user={user} wide>
      <Welcome />
      <section className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <AnimatedTitle />
          <p className="mt-1 text-white/60">Pega un link y Clipeo encuentra los mejores momentos.</p>
          <Link href="/auto" className="mt-3 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-500/25 to-pink-500/25 px-4 py-2 text-sm font-semibold text-white/90 ring-1 ring-white/10 hover:ring-fuchsia-400/60">
            🪄 ¿Ya tienes tus clips? Prueba el Editor automático →
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card className="h-fit">
          <h2 className="mb-4 flex items-center gap-3 text-xl font-bold">
            <Icon3D kind={mode === "live" ? "live" : "video"} size={38} />
            {mode === "live" ? "Clips de un live" : "Crear clips"}
          </h2>

          <form onSubmit={submit} className="space-y-4">
            <div>
              <p className="mb-2 flex flex-wrap items-center gap-x-2 text-sm font-semibold">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-pink-500 to-orange-400 text-xs">1</span>
                {tab === "link" ? "Pega el link" : "Tu archivo"}
                <span className="w-full pl-8 text-xs font-normal text-white/40">
                  {tab === "link" ? "video o directo de YouTube, Twitch, Kick, TikTok, Facebook" : "video de tu teléfono o computadora"}
                </span>
              </p>
              {tab === "link" ? (
                <>
                  <div className="flex gap-2">
                    <input className="input-glass" type="url" inputMode="url" required
                           placeholder="https://… (video o canal en vivo)"
                           value={url} onChange={(e) => { setUrl(e.target.value); setLiveOverride(null); }} />
                    <Button type="button" variant="ghost" onClick={() => { pasteFromClipboard(); setLiveOverride(null); }} className="shrink-0 px-4">Pegar</Button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    {url.trim() && (
                      <>
                        <span className={`rounded-full px-3 py-1.5 font-semibold ${mode === "live" ? "bg-red-500/20 text-red-200" : "bg-sky-500/15 text-sky-200"}`}>
                          {mode === "live" ? "🔴 Es un directo: lo grabamos en vivo" : "🎬 Video grabado"}
                        </span>
                        <button type="button" onClick={() => setLiveOverride(mode !== "live")} className="rounded-full px-2 py-1.5 text-white/50 underline hover:text-white">
                          {mode === "live" ? "No, es un video" : "Es un directo"}
                        </button>
                      </>
                    )}
                    <button type="button" onClick={() => setTab("file")} className="ml-auto rounded-full bg-white/8 px-3 py-1.5 text-white/70 hover:bg-white/12">⬆ Subir archivo</button>
                  </div>
                </>
              ) : (
                <button type="button" onClick={() => fileInput.current?.click()}
                        className="flex min-h-32 w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-white/15 bg-black/20 p-4 text-center text-white/60 transition hover:border-fuchsia-400/60">
                  <span className="text-3xl">⬆</span>
                  <span className="mt-2 text-sm">{file ? file.name : "Toca para elegir un video de tu teléfono o computadora"}</span>
                  {file && <span className="text-xs text-white/40">{(file.size / 1024 / 1024).toFixed(1)} MB</span>}
                  <input ref={fileInput} type="file" accept="video/*,audio/*" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                </button>
              )}
              {tab === "file" && (
                <button type="button" onClick={() => { setTab("link"); setFile(null); }} className="mt-2 text-xs text-white/50 underline hover:text-white">
                  ← Mejor pego un link
                </button>
              )}
            </div>

            <div>
              <p className="mb-2 flex flex-wrap items-center gap-x-2 text-sm font-semibold">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-gradient-to-br from-pink-500 to-orange-400 text-xs">2</span>
                Elige una plantilla <span className="w-full pl-8 text-xs font-normal text-white/40">letra, marco, música y sonido de una vez</span>
              </p>
              <TemplatePicker value={render} onChange={changeRender} />
              <div className="mt-3 rounded-2xl bg-black/20 p-3">
                <BrandPreview value={render} styles={library.styles} frames={library.frames} logos={library.logos}
                              music={library.music} sounds={library.sounds} />
              </div>
            </div>

            <Section open={showOptions} onToggle={() => setShowOptions((v) => !v)} icon="⚙︎" title="Personalizar"
                     summary={`${mode === "live" ? "" : `${clipCount} clips · `}${clipDuration} s · ${FORMAT_LABELS[render.format].split(" ")[0]} · ${LAYOUT_LABELS[render.layout]}`}>
              {mode === "live" && (
              <div className="mb-5 space-y-4 rounded-2xl bg-black/20 p-4">
                <label className="block text-sm">
                  🔑 Palabras clave <span className="text-xs text-white/50">(separadas por comas)</span>
                  <input className="input-glass mt-1 !min-h-10 !py-2 text-sm" placeholder="gol, increíble, qué locura"
                         value={keywords} onChange={(e) => setKeywords(e.target.value)} />
                  <span className="mt-1 block text-xs text-white/45">Cuando alguien las dice (o el chat las repite) sale un clip solo.</span>
                </label>
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>Usar el chat<span className="block text-xs text-white/50">lee el chat de Twitch, Kick o YouTube para encontrar momentos</span></span>
                  <input type="checkbox" checked={useChat} onChange={(e) => setUseChat(e.target.checked)} className="h-6 w-6 accent-fuchsia-500" />
                </label>
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>Clips automáticos<span className="block text-xs text-white/50">cuando hay risas, gritos, peleas o el chat explota</span></span>
                  <input type="checkbox" checked={autoClips} onChange={(e) => setAutoClips(e.target.checked)} className="h-6 w-6 accent-fuchsia-500" />
                </label>
                {autoClips && (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-white/60">Sensibilidad</span>
                    {([["low", "Baja"], ["normal", "Normal"], ["high", "Alta"]] as const).map(([v, l]) => (
                      <button type="button" key={v} onClick={() => setSensitivity(v)} aria-pressed={sensitivity === v}
                              className={`min-h-9 rounded-xl px-3 ${sensitivity === v ? "accent-gradient" : "bg-white/8 text-white/60"}`}>{l}</button>
                    ))}
                  </div>
                )}
                <label className="block text-sm text-white/70">
                  <span className="flex justify-between">Al terminar, los mejores clips de todo el directo <b className="text-white">{finalClips}</b></span>
                  <input type="range" min={0} max={15} value={finalClips} onChange={(e) => setFinalClips(Number(e.target.value))} className="mt-2 w-full accent-fuchsia-500" />
                </label>
              </div>
            )}

              <div className="grid gap-5 sm:grid-cols-2">
                {mode !== "live" && (
                  <label className="block">
                    <span className="flex justify-between text-sm text-white/70">Cuántos clips <b className="text-white">{clipCount}</b></span>
                    <input type="range" min={1} max={30} value={clipCount} onChange={(e) => setClipCount(Number(e.target.value))} className="mt-3 w-full accent-fuchsia-500" />
                  </label>
                )}
                <div>
                  <span className="text-sm text-white/70">Duración de cada clip</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {DURATIONS.map((d) => (
                      <button type="button" key={d} onClick={() => setClipDuration(d)}
                              className={`min-h-10 rounded-xl px-3 text-sm transition ${clipDuration === d ? "accent-gradient text-white" : "bg-white/8 text-white/70"}`}>{d}s</button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-5">
                <RenderOptionsForm value={render} onChange={changeRender} styles={library.styles} logos={library.logos} music={library.music} compact />
              </div>
            </Section>

            {render.subtitles && (
              <Section open={showStyles} onToggle={() => setShowStyles((v) => !v)} icon="Aa" title="Estilo de subtítulos"
                       summary={style ? style.name : "Clásico"}>
                <StylePicker styles={library.styles} value={render.style_id} onChange={(id) => changeRender({ ...render, style_id: id })} />
              </Section>
            )}

            <Section open={showBrand} onToggle={() => setShowBrand((v) => !v)} icon="★" title="Mi marca en este proyecto"
                     summary={brandCount ? `${brandCount} elegido${brandCount === 1 ? "" : "s"}` : "Logo, marco, música y efectos"}>
              <BrandKit value={render} onChange={changeRender} lib={library} />
            </Section>

            {uploadPct !== null && (
              <div className="space-y-1">
                <ProgressBar value={uploadPct} />
                <p className="text-xs text-white/50">Subiendo… {uploadPct}%</p>
              </div>
            )}
            <ErrorText>{error}</ErrorText>
            <Button type="submit" disabled={busy || (mode === "video" && tab === "file" && !file)}
                    className={`w-full text-lg ${mode === "live" ? "!bg-none !bg-gradient-to-r from-rose-500 to-orange-400" : ""}`}>
              {busy ? "Enviando…" : mode === "live" ? "🔴 Empezar a grabar" : "Crear clips ✨"}
            </Button>
            {mode === "live" && <p className="text-center text-xs text-white/40">La conexión tarda de 10 a 20 segundos. Puedes empezar antes de que arranque el directo: esperamos.</p>}
          </form>
        </Card>

        <Card className="h-fit">
          <h2 className="mb-4 flex items-center gap-3 text-xl font-bold">
            <Icon3D kind="projects" size={38} /> Mis proyectos <span className="text-base font-normal text-white/40">({lives.length + jobs.filter((j) => !liveJobIds.has(j.id)).length})</span>
          </h2>
          <div className="mb-4 flex flex-wrap gap-2">
            {([["all", "Todos"], ["live", "🔴 Lives"], ["video", "🎬 Videos"]] as const).map(([v, l]) => (
              <button key={v} onClick={() => setFilter(v)} aria-pressed={filter === v}
                      className={`min-h-10 rounded-full px-4 text-sm transition ${filter === v ? "bg-white font-semibold text-black" : "border border-white/10 text-white/70 hover:bg-white/8"}`}>{l}</button>
            ))}
            <input className="input-glass !min-h-10 !w-auto flex-1 !py-2 !text-sm" placeholder="Buscar…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          {deleteDays > 0 && (
            <p className="mb-3 rounded-xl bg-amber-400/10 p-3 text-xs text-amber-100">
              🗑️ Los proyectos terminados se borran solos {deleteDays === 1 ? "al día siguiente" : `a los ${deleteDays} días`} para ahorrar espacio. Descarga o publica tus clips antes.
            </p>
          )}
          {listError && <p className="mb-3 rounded-xl bg-red-500/10 p-3 text-sm text-red-200">{listError}</p>}
          {shownLives.length === 0 && shownJobs.length === 0 ? (
            <p className="py-6 text-center text-sm text-white/50">
              {q ? "No hay proyectos con ese nombre." : "Todavía no hay proyectos: pega un link y toca «Crear clips»."}
            </p>
          ) : (
            <div className="space-y-3">
              {shownLives.map((l) => (
                <div key={l.id} className="flex items-stretch gap-2">
                <Link href={`/live/${l.id}`} className="glass flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-4 hover:bg-white/10">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${l.status === "recording" ? "animate-pulse bg-red-500" : ["waiting", "reconnecting", "starting"].includes(l.status) ? "bg-amber-400" : "bg-white/30"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm" data-no-translate>{l.url}</span>
                    <span className="text-xs text-white/50">
                      {l.platform ? PLATFORM_LABELS[l.platform] ?? l.platform : ""} · {LIVE_STATUS[l.status]} · {fmtTime(l.recorded_seconds)}
                    </span>
                  </span>
                </Link>
                <TrashButton label={l.url} onClick={() => removeProject(`/lives/${l.id}`)} />
                </div>
              ))}
              {shownJobs.map((j) => (
                <div key={j.id} className="flex items-stretch gap-2">
                  <div className="min-w-0 flex-1"><JobCard job={j} /></div>
                  <TrashButton label={jobTitle(j)} onClick={() => removeProject(`/jobs/${j.id}`)} />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </Shell>
  );
}

const TITLE: Record<"es" | "en", string[]> = {
  es: ["¿Dime", "Qué", "Clipeo", "Hoy?"],
  en: ["What's", "Today's", "Clipeo?"],
};

/** The greeting: words jump in one by one and «Clipeo» keeps a moving shine. */
function AnimatedTitle() {
  const { lang } = useLang();
  const words = TITLE[lang];
  return (
    <h1 key={lang} className="text-3xl font-black leading-tight sm:text-4xl" data-no-translate aria-label={words.join(" ")}>
      {words.map((w, i) => (
        <span key={i} className="title-word mr-[0.25em] inline-block" style={{ animationDelay: `${i * 0.09}s` }}>
          {w.startsWith("Clipeo") ? <span className="title-shine">{w}</span> : w}
        </span>
      ))}
    </h1>
  );
}

function TrashButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={`Eliminar proyecto ${label}`} title="Eliminar proyecto"
            className="group grid w-12 shrink-0 place-items-center rounded-2xl border border-white/10 bg-white/5 transition hover:border-red-400/50 hover:bg-red-500/15">
      <Icon3D kind="trash" size={26} />
    </button>
  );
}

function Section({ open, onToggle, icon, title, summary, children }: {
  open: boolean; onToggle: () => void; icon: string; title: string; summary: string; children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/20">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-sm">
        <span className="w-5 text-center text-white/70">{icon}</span>
        <span className="min-w-0 flex-1">
          <b>{title}</b>
          <span className="block truncate text-xs text-white/50">{summary}</span>
        </span>
        <span className={`transition ${open ? "rotate-180" : ""}`}>⌄</span>
      </button>
      {open && <div className="border-t border-white/10 p-4">{children}</div>}
    </div>
  );
}
