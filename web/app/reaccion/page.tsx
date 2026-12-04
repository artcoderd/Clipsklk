"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { Icon3D } from "@/components/brand/Icon3D";
import { Shell } from "@/components/Shell";
import { api, fmtTime } from "@/lib/api";
import { desktopBridge } from "@/lib/desktop";
import {
  DEFAULTS, drawReaction, FORMATS, LAYOUTS, recorderMime,
  type Corner, type FormatId, type LayoutId, type ReactionOptions,
} from "@/lib/reaction";
import { useMe } from "@/lib/useMe";

type ClipBrief = { id: string; job_id: string; project: string; title: string; duration: number; version: number; created_at: string };
type Phase = "idle" | "countdown" | "recording" | "review" | "saving";
type Tab = "clip" | "formato" | "diseno" | "camara" | "audio" | "texto" | "marco";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "clip", label: "Clip", icon: "🎬" },
  { id: "formato", label: "Formato", icon: "▭" },
  { id: "diseno", label: "Diseño", icon: "▦" },
  { id: "camara", label: "Cámara", icon: "📷" },
  { id: "audio", label: "Audio", icon: "🎙️" },
  { id: "texto", label: "Texto", icon: "Aa" },
  { id: "marco", label: "Marco", icon: "▢" },
];
const STORE = "clipeo.reaction.v1";

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${on ? "bg-white text-black" : "border border-white/12 bg-white/5 text-white/70 hover:bg-white/10"}`}>
      {children}
    </button>
  );
}

function Slider({ label, value, min, max, step, onChange, show }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; show?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex justify-between text-sm text-white/70"><span>{label}</span><span className="text-white/45">{show ?? value}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))}
             className="w-full accent-fuchsia-400" />
    </label>
  );
}

export default function ReactionPage() {
  const { user } = useMe();
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(Boolean(desktopBridge())), []);

  if (!user) return null;
  if (!user.local && !inApp) {
    return (
      <Shell user={user}>
        <div className="glass mx-auto max-w-xl rounded-3xl p-8 text-center">
          <div className="mb-4 flex justify-center"><Icon3D kind="camera" size={72} /></div>
          <h1 className="mb-2 text-2xl font-black">Reacción está en Clipeo para PC y Mac</h1>
          <p className="mb-6 text-white/60">Enciende tu cámara y graba tu reacción a tus clips, con tu cara y el clip en el mismo video, listo para TikTok, Reels y Shorts.</p>
          <Link href="/descargar" className="rounded-full bg-white px-6 py-3 font-bold text-black">💻 Descargar la app</Link>
        </div>
      </Shell>
    );
  }
  return <Shell user={user} wide><Studio /></Shell>;
}

function Studio() {
  const bridge = desktopBridge();
  const [opts, setOpts] = useState<ReactionOptions>(DEFAULTS);
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const set = useCallback(<K extends keyof ReactionOptions>(k: K, v: ReactionOptions[K]) => setOpts((o) => ({ ...o, [k]: v })), []);
  useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem(STORE) || "null"); if (saved) setOpts({ ...DEFAULTS, ...saved }); } catch { /* first time */ }
  }, []);
  useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify(opts)); } catch { /* private mode */ } }, [opts]);

  const [tab, setTab] = useState<Tab>("clip");
  const [clips, setClips] = useState<ClipBrief[] | null>(null);
  const [source, setSource] = useState<{ url: string; name: string } | null>(null);
  const [cams, setCams] = useState<MediaDeviceInfo[]>([]);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [camId, setCamId] = useState("");
  const [micId, setMicId] = useState("");
  const [camOn, setCamOn] = useState(false);
  const [camError, setCamError] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [count, setCount] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<{ url: string; blob: Blob } | null>(null);
  const [saved, setSaved] = useState<{ file: string; converted: boolean } | null>(null);
  const [msg, setMsg] = useState("");
  const [safe, setSafe] = useState(false);
  const [stopAtEnd, setStopAtEnd] = useState(true);
  const [micLevel, setMicLevel] = useState(0);

  const canvas = useRef<HTMLCanvasElement | null>(null);
  const clipEl = useRef<HTMLVideoElement | null>(null);
  const camEl = useRef<HTMLVideoElement | null>(null);
  const camStream = useRef<MediaStream | null>(null);
  const micStream = useRef<MediaStream | null>(null);
  const audio = useRef<{ ctx: AudioContext; dest: MediaStreamAudioDestinationNode; clipGain: GainNode; micGain: GainNode;
    mic?: MediaStreamAudioSourceNode; meter: AnalyserNode } | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    api<ClipBrief[]>("/clips").then(setClips).catch(() => setClips([]));
  }, []);

  // ---- drawing: always running, so the preview is live
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const c = canvas.current;
      const ctx = c?.getContext("2d");
      if (c && ctx) {
        const f = FORMATS[optsRef.current.format];
        if (c.width !== f.w || c.height !== f.h) { c.width = f.w; c.height = f.h; }
        const cv = clipEl.current, cm = camEl.current;
        drawReaction(ctx, optsRef.current, cv && cv.readyState >= 2 ? cv : null, cm && cm.readyState >= 2 && camStream.current ? cm : null);
      }
      if (audio.current) {
        const a = new Uint8Array(audio.current.meter.fftSize);
        audio.current.meter.getByteTimeDomainData(a);
        let peak = 0;
        for (const v of a) peak = Math.max(peak, Math.abs(v - 128));
        setMicLevel((l) => (Math.abs(l - peak / 128) > 0.03 ? peak / 128 : l));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ---- audio: the clip (heard and recorded) + the microphone (recorded only)
  const ensureAudio = useCallback(() => {
    if (audio.current || !clipEl.current) return audio.current;
    const ctx = new AudioContext();
    const dest = ctx.createMediaStreamDestination();
    const clipGain = ctx.createGain(), micGain = ctx.createGain(), meter = ctx.createAnalyser();
    meter.fftSize = 512;
    ctx.createMediaElementSource(clipEl.current).connect(clipGain);
    clipGain.connect(dest);
    clipGain.connect(ctx.destination);
    micGain.connect(dest);
    micGain.connect(meter);
    audio.current = { ctx, dest, clipGain, micGain, meter };
    return audio.current;
  }, []);
  useEffect(() => {
    if (!audio.current) return;
    audio.current.clipGain.gain.value = opts.clipVolume;
    audio.current.micGain.gain.value = opts.micVolume;
  }, [opts.clipVolume, opts.micVolume, camOn]);

  const stopCamera = useCallback(() => {
    camStream.current?.getTracks().forEach((t) => t.stop());
    micStream.current?.getTracks().forEach((t) => t.stop());
    camStream.current = micStream.current = null;
    if (audio.current?.mic) { audio.current.mic.disconnect(); audio.current.mic = undefined; }
    setCamOn(false);
  }, []);

  const startCamera = useCallback(async (cam = camId, mic = micId) => {
    setCamError("");
    try {
      camStream.current?.getTracks().forEach((t) => t.stop());
      micStream.current?.getTracks().forEach((t) => t.stop());
      const video = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: cam ? { exact: cam } : undefined, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
      });
      const voice = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: mic ? { exact: mic } : undefined, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      }).catch(() => null);
      camStream.current = video;
      micStream.current = voice;
      if (camEl.current) { camEl.current.srcObject = video; camEl.current.play().catch(() => {}); }
      const a = ensureAudio();
      if (a && voice) {
        a.mic?.disconnect();
        a.mic = a.ctx.createMediaStreamSource(voice);
        a.mic.connect(a.micGain);
        a.ctx.resume().catch(() => {});
      }
      const devices = await navigator.mediaDevices.enumerateDevices();
      setCams(devices.filter((d) => d.kind === "videoinput"));
      setMics(devices.filter((d) => d.kind === "audioinput"));
      setCamId(video.getVideoTracks()[0]?.getSettings().deviceId || cam);
      if (voice) setMicId(voice.getAudioTracks()[0]?.getSettings().deviceId || mic);
      setCamOn(true);
      if (!voice) setCamError("No pudimos usar el micrófono: la reacción se grabará sin tu voz.");
    } catch (e) {
      const name = (e as DOMException)?.name;
      setCamError(name === "NotAllowedError"
        ? "Clipeo no tiene permiso para la cámara. En Mac: Ajustes del Sistema → Privacidad → Cámara y Micrófono → activa Clipeo. En Windows: Configuración → Privacidad → Cámara."
        : name === "NotFoundError" ? "No encontramos ninguna cámara conectada." : "No se pudo encender la cámara. Ciérrala en otros programas (Zoom, Teams…) e inténtalo de nuevo.");
      setCamOn(false);
    }
  }, [camId, micId, ensureAudio]);
  useEffect(() => stopCamera, [stopCamera]);

  // ---- the clip
  function pickClip(c: ClipBrief) {
    setSource({ url: `/api/clips/${c.id}/video?v=${c.version}`, name: c.title || c.project });
    setResult(null);
    setSaved(null);
  }
  function pickFile(f: File | undefined) {
    if (!f) return;
    if (source?.url.startsWith("blob:")) URL.revokeObjectURL(source.url);
    setSource({ url: URL.createObjectURL(f), name: f.name.replace(/\.[^.]+$/, "") });
    setResult(null);
    setSaved(null);
  }

  // ---- recording
  const finish = useCallback(() => {
    const r = recorder.current;
    if (r && r.state !== "inactive") r.stop();
    clipEl.current?.pause();
  }, []);

  async function record() {
    const c = canvas.current, v = clipEl.current;
    if (!c || !v || !source) return setMsg("Primero elige un clip.");
    const mime = recorderMime();
    if (!mime) return setMsg("Esta versión no puede grabar video. Actualiza Clipeo.");
    setMsg("");
    setSaved(null);
    if (result) { URL.revokeObjectURL(result.url); setResult(null); }
    const a = ensureAudio();
    await a?.ctx.resume();
    v.pause();
    v.currentTime = 0;
    setPhase("countdown");
    for (let n = 3; n > 0; n--) {
      setCount(n);
      await new Promise((r) => setTimeout(r, 1000));
    }
    const stream = new MediaStream([...c.captureStream(30).getVideoTracks(), ...(a ? a.dest.stream.getAudioTracks() : [])]);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: mime.split(";")[0] });
      setResult({ url: URL.createObjectURL(blob), blob });
      setPhase("review");
    };
    recorder.current = rec;
    rec.start(1000);
    setElapsed(0);
    setPhase("recording");
    await v.play().catch(() => {});
  }

  useEffect(() => {
    if (phase !== "recording") return;
    const v = clipEl.current;
    const t0 = performance.now();
    const timer = setInterval(() => setElapsed((performance.now() - t0) / 1000), 250);
    const onEnd = () => { if (stopAtEnd) setTimeout(finish, 600); };
    v?.addEventListener("ended", onEnd);
    return () => { clearInterval(timer); v?.removeEventListener("ended", onEnd); };
  }, [phase, stopAtEnd, finish]);

  async function save() {
    if (!result) return;
    if (!bridge) {
      const a = document.createElement("a");
      a.href = result.url;
      a.download = `reaccion-${source?.name || "clipeo"}.${result.blob.type.includes("mp4") ? "mp4" : "webm"}`;
      a.click();
      return;
    }
    setPhase("saving");
    try {
      const r = await bridge.saveReaction(`Reacción ${source?.name || ""}`, await result.blob.arrayBuffer());
      setSaved(r);
    } catch {
      setMsg("No se pudo guardar. Revisa que haya espacio en el disco.");
    } finally {
      setPhase("review");
    }
  }

  const f = FORMATS[opts.format];
  const busy = phase === "countdown" || phase === "recording" || phase === "saving";
  const split = opts.layout === "cam-top" || opts.layout === "clip-top";

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Icon3D kind="camera" size={56} />
          <div>
            <h1 className="text-3xl font-black">Reacción</h1>
            <p className="text-white/60">Enciende tu cámara, elige un clip y graba tu reacción. Todo se queda en tu computadora.</p>
          </div>
        </div>
        <button onClick={() => setSafe((s) => !s)} className={`rounded-full px-4 py-2 text-sm font-semibold ${safe ? "bg-white text-black" : "bg-white/8 text-white/80 hover:bg-white/12"}`}>
          Zona segura
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[84px_minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* tab rail */}
        <nav className="glass flex gap-1 overflow-x-auto rounded-3xl p-2 lg:flex-col" aria-label="Ajustes de la reacción">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id ? "true" : undefined}
                    className={`flex min-w-[68px] flex-col items-center gap-1 rounded-2xl px-2 py-3 text-xs transition ${tab === t.id ? "bg-white/12 font-bold text-amber-300" : "text-white/60 hover:bg-white/6"}`}>
              <span className="text-lg leading-none">{t.icon}</span>{t.label}
            </button>
          ))}
        </nav>

        {/* settings */}
        <section className="glass min-h-[420px] rounded-3xl p-5">
          {tab === "clip" && (
            <div>
              <h2 className="mb-1 text-xl font-bold">Elige el clip</h2>
              <p className="mb-4 text-sm text-white/55">Uno de tus clips de Clipeo o cualquier video de tu computadora.</p>
              <label className="mb-4 flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-white/20 bg-white/4 px-4 py-4 font-semibold hover:bg-white/8">
                📂 Importar video de mi computadora
                <input type="file" accept="video/*" className="hidden" onChange={(e) => pickFile(e.target.files?.[0])} />
              </label>
              {clips === null ? <p className="text-sm text-white/50">Cargando tus clips…</p> : clips.length === 0 ? (
                <p className="text-sm text-white/50">Todavía no tienes clips. Crea algunos en <Link href="/" className="text-amber-300 underline">Proyectos</Link> o importa un video.</p>
              ) : (
                <div className="grid max-h-[460px] grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                  {clips.map((c) => {
                    const on = source?.url.includes(c.id);
                    return (
                      <button key={c.id} onClick={() => pickClip(c)}
                              className={`overflow-hidden rounded-2xl border text-left transition ${on ? "border-amber-300 ring-2 ring-amber-300/40" : "border-white/10 hover:border-white/25"}`}>
                        <div className="relative aspect-[9/12] bg-black">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/api/clips/${c.id}/thumbnail?v=${c.version}`} alt="" className="h-full w-full object-cover" loading="lazy"
                               onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = "hidden"; }} />
                          <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/70 px-1.5 py-0.5 font-mono text-[11px]">{fmtTime(c.duration)}</span>
                        </div>
                        <div className="p-2">
                          <p className="truncate text-sm font-semibold">{c.title}</p>
                          <p className="truncate text-xs text-white/45">{c.project}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === "formato" && (
            <div>
              <h2 className="mb-1 text-xl font-bold">Formato</h2>
              <p className="mb-4 text-sm text-white/55">Elige dónde lo vas a publicar. El diseño se adapta a esa forma, sin deformar nada.</p>
              <div className="grid grid-cols-2 gap-3">
                {(Object.keys(FORMATS) as FormatId[]).map((id) => {
                  const fm = FORMATS[id];
                  const r = fm.w / fm.h;
                  return (
                    <button key={id} onClick={() => set("format", id)}
                            className={`rounded-2xl border p-4 text-center transition ${opts.format === id ? "border-amber-300 bg-white/6" : "border-white/10 hover:bg-white/5"}`}>
                      <div className="mx-auto mb-3 flex h-24 items-center justify-center">
                        <div className="overflow-hidden rounded-lg" style={{ height: r < 1 ? 96 : 96 / r, width: r < 1 ? 96 * r : 96 }}>
                          <div className="h-[42%] bg-amber-700/80" /><div className="h-[58%] bg-sky-700/70" />
                        </div>
                      </div>
                      <p className="font-bold">{fm.name}</p>
                      <p className="text-xs text-white/55">{fm.sub}</p>
                      <p className="text-xs text-white/40">{fm.use}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "diseno" && (
            <div className="space-y-5">
              <div>
                <h2 className="mb-1 text-xl font-bold">Diseño</h2>
                <p className="mb-4 text-sm text-white/55">Cómo se ven tu cámara y el clip juntos.</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {LAYOUTS.map((l) => (
                    <button key={l.id} onClick={() => set("layout", l.id as LayoutId)}
                            className={`rounded-2xl border p-3 text-left transition ${opts.layout === l.id ? "border-amber-300 bg-white/6" : "border-white/10 hover:bg-white/5"}`}>
                      <p className="font-bold">{l.name}</p>
                      <p className="text-xs text-white/50">{l.sub}</p>
                    </button>
                  ))}
                </div>
              </div>
              {split ? (
                <Slider label="Tamaño de tu cámara" value={opts.split} min={0.25} max={0.6} step={0.01} onChange={(v) => set("split", v)}
                        show={`${Math.round(opts.split * 100)} %`} />
              ) : (
                <>
                  <Slider label="Tamaño de la ventanita" value={opts.size} min={0.18} max={0.5} step={0.01} onChange={(v) => set("size", v)}
                          show={`${Math.round(opts.size * 100)} %`} />
                  <div>
                    <p className="mb-2 text-sm text-white/70">Esquina</p>
                    <div className="flex flex-wrap gap-2">
                      {([["tl", "↖ Arriba izq."], ["tr", "↗ Arriba der."], ["bl", "↙ Abajo izq."], ["br", "↘ Abajo der."]] as [Corner, string][]).map(([c, l]) => (
                        <Chip key={c} on={opts.corner === c} onClick={() => set("corner", c)}>{l}</Chip>
                      ))}
                    </div>
                  </div>
                </>
              )}
              <div>
                <p className="mb-2 text-sm text-white/70">El clip</p>
                <div className="flex flex-wrap gap-2">
                  <Chip on={opts.clipFit === "cover"} onClick={() => set("clipFit", "cover")}>Llenar el espacio</Chip>
                  <Chip on={opts.clipFit === "contain"} onClick={() => set("clipFit", "contain")}>Verlo completo</Chip>
                </div>
              </div>
              <div>
                <p className="mb-2 text-sm text-white/70">Fondo</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Chip on={opts.background === "blur"} onClick={() => set("background", "blur")}>Clip desenfocado</Chip>
                  <Chip on={opts.background === "color"} onClick={() => set("background", "color")}>Color</Chip>
                  {opts.background === "color" && (
                    <input type="color" value={opts.bgColor} onChange={(e) => set("bgColor", e.target.value)} className="h-9 w-12 rounded-lg bg-transparent" aria-label="Color de fondo" />
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === "camara" && (
            <div className="space-y-5">
              <div>
                <h2 className="mb-1 text-xl font-bold">Tu cámara</h2>
                <p className="mb-4 text-sm text-white/55">La imagen de tu cámara no sale de tu computadora.</p>
                {camOn ? (
                  <button onClick={stopCamera} className="rounded-full bg-white/10 px-5 py-2.5 text-sm font-bold hover:bg-white/15">Apagar la cámara</button>
                ) : (
                  <button onClick={() => startCamera()} className="rounded-full bg-gradient-to-r from-fuchsia-500 to-orange-500 px-6 py-3 font-bold">📷 Encender mi cámara</button>
                )}
                {camError && <p className="mt-3 rounded-2xl bg-red-500/15 p-3 text-sm text-red-200">{camError}</p>}
              </div>
              {cams.length > 0 && (
                <label className="block text-sm">
                  <span className="mb-1 block text-white/70">Cámara</span>
                  <select value={camId} onChange={(e) => { setCamId(e.target.value); startCamera(e.target.value, micId); }}
                          className="input-glass w-full rounded-xl px-3 py-2">
                    {cams.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Cámara ${i + 1}`}</option>)}
                  </select>
                </label>
              )}
              <label className="flex items-center gap-3 text-sm">
                <input type="checkbox" checked={opts.mirror} onChange={(e) => set("mirror", e.target.checked)} className="h-5 w-5 accent-amber-300" />
                Efecto espejo (como te ves en el espejo)
              </label>
              <Slider label="Acercar" value={opts.camZoom} min={1} max={2} step={0.05} onChange={(v) => set("camZoom", v)} show={`${opts.camZoom.toFixed(2)}×`} />
            </div>
          )}

          {tab === "audio" && (
            <div className="space-y-5">
              <h2 className="text-xl font-bold">Audio</h2>
              {mics.length > 0 ? (
                <label className="block text-sm">
                  <span className="mb-1 block text-white/70">Micrófono</span>
                  <select value={micId} onChange={(e) => { setMicId(e.target.value); startCamera(camId, e.target.value); }}
                          className="input-glass w-full rounded-xl px-3 py-2">
                    {mics.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || `Micrófono ${i + 1}`}</option>)}
                  </select>
                </label>
              ) : <p className="text-sm text-white/55">Enciende la cámara en «Cámara» para elegir el micrófono.</p>}
              <div>
                <p className="mb-1 text-sm text-white/70">Tu voz</p>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-[width]" style={{ width: `${Math.min(100, micLevel * 160)}%` }} />
                </div>
              </div>
              <Slider label="Volumen de tu voz" value={opts.micVolume} min={0} max={2} step={0.05} onChange={(v) => set("micVolume", v)} show={`${Math.round(opts.micVolume * 100)} %`} />
              <Slider label="Volumen del clip" value={opts.clipVolume} min={0} max={1.5} step={0.05} onChange={(v) => set("clipVolume", v)} show={`${Math.round(opts.clipVolume * 100)} %`} />
              <p className="rounded-2xl bg-white/5 p-3 text-sm text-white/60">🎧 Usa audífonos: así el sonido del clip no entra por tu micrófono y tu voz se oye limpia.</p>
            </div>
          )}

          {tab === "texto" && (
            <div className="space-y-5">
              <h2 className="text-xl font-bold">Texto</h2>
              <label className="block text-sm">
                <span className="mb-1 block text-white/70">Título (opcional)</span>
                <textarea value={opts.text} onChange={(e) => set("text", e.target.value.slice(0, 120))} rows={2}
                          placeholder="Ej.: NO PUEDE SER 😱" className="input-glass w-full rounded-xl px-3 py-2" />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <Chip on={opts.textPos === "top"} onClick={() => set("textPos", "top")}>Arriba</Chip>
                <Chip on={opts.textPos === "bottom"} onClick={() => set("textPos", "bottom")}>Abajo</Chip>
                <input type="color" value={opts.textColor} onChange={(e) => set("textColor", e.target.value)} className="h-9 w-12 rounded-lg bg-transparent" aria-label="Color del texto" />
              </div>
              <Slider label="Tamaño" value={opts.textSize} min={40} max={120} step={2} onChange={(v) => set("textSize", v)} />
            </div>
          )}

          {tab === "marco" && (
            <div className="space-y-5">
              <h2 className="text-xl font-bold">Marco</h2>
              <Slider label="Separación" value={opts.padding} min={0} max={60} step={2} onChange={(v) => set("padding", v)} show={`${opts.padding} px`} />
              <Slider label="Esquinas redondeadas" value={opts.radius} min={0} max={60} step={2} onChange={(v) => set("radius", v)} show={`${opts.radius} px`} />
              <Slider label="Borde de la ventanita" value={opts.border} min={0} max={16} step={1} onChange={(v) => set("border", v)} show={`${opts.border} px`} />
              <div className="flex items-center gap-3 text-sm">
                <span className="text-white/70">Color del borde</span>
                <input type="color" value={opts.borderColor} onChange={(e) => set("borderColor", e.target.value)} className="h-9 w-12 rounded-lg bg-transparent" aria-label="Color del borde" />
              </div>
              <button onClick={() => setOpts(DEFAULTS)} className="rounded-full bg-white/8 px-4 py-2 text-sm text-white/70 hover:bg-white/12">Volver al diseño inicial</button>
            </div>
          )}
        </section>

        {/* preview + record */}
        <section className="glass flex flex-col items-center gap-4 rounded-3xl p-5">
          <div className="relative w-full" style={{ maxWidth: f.w > f.h ? "100%" : `${Math.round(560 * f.w / f.h)}px` }}>
            <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-black" style={{ aspectRatio: `${f.w} / ${f.h}` }}>
              {phase === "review" || phase === "saving" ? (
                result && <video src={result.url} controls playsInline className="absolute inset-0 h-full w-full" />
              ) : (
                <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
              )}
              {safe && opts.format === "vertical" && phase !== "review" && (
                <div className="pointer-events-none absolute inset-0">
                  <div className="absolute inset-x-0 top-0 h-[9%] bg-red-500/25" />
                  <div className="absolute inset-x-0 bottom-0 h-[20%] bg-red-500/25" />
                  <div className="absolute bottom-[20%] right-0 top-[9%] w-[14%] bg-red-500/25" />
                  <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 text-[10px]">Lo rojo lo tapa la app al publicar</span>
                </div>
              )}
              {phase === "countdown" && (
                <div className="absolute inset-0 grid place-items-center bg-black/40">
                  <span key={count} className="text-[120px] font-black drop-shadow-[0_8px_30px_rgba(0,0,0,.8)]" style={{ animation: "pop .9s ease-out" }}>{count}</span>
                </div>
              )}
              {phase === "recording" && (
                <span className="absolute left-3 top-3 flex items-center gap-2 rounded-md bg-red-600 px-2 py-0.5 text-xs font-black tracking-wider">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-white" />GRABANDO {fmtTime(elapsed)}
                </span>
              )}
            </div>
          </div>
          {/* hidden sources */}
          <video ref={clipEl} src={source?.url} playsInline preload="auto" className="pointer-events-none absolute left-0 top-0 h-px w-px opacity-0"
                 onLoadedData={(e) => { if (phase === "idle") e.currentTarget.currentTime = Math.min(0.5, e.currentTarget.duration / 3); }} />
          <video ref={camEl} muted playsInline className="pointer-events-none absolute left-0 top-0 h-px w-px opacity-0" />

          <p className="text-center text-sm text-white/55">
            {source ? <>Clip: <b className="text-white/80">{source.name}</b></> : "Elige un clip en «Clip»."} · {camOn ? "📷 cámara encendida" : <button onClick={() => startCamera()} className="text-amber-300 underline">encender la cámara</button>}
          </p>

          {phase === "review" || phase === "saving" ? (
            <div className="flex w-full flex-col items-center gap-3">
              {saved ? (
                <div className="w-full rounded-2xl bg-emerald-500/15 p-4 text-center text-sm">
                  <p className="font-bold text-emerald-200">✓ Guardada en Videos › Clipeo › Reacciones</p>
                  <p className="text-white/60">{saved.file.split(/[\\/]/).pop()}</p>
                  <button onClick={() => bridge?.showFile(saved.file)} className="mt-2 rounded-full bg-white px-4 py-2 text-sm font-bold text-black">Mostrar en la carpeta</button>
                </div>
              ) : (
                <button onClick={save} disabled={phase === "saving"}
                        className="w-full rounded-full bg-gradient-to-r from-fuchsia-500 to-orange-500 py-3.5 text-lg font-bold disabled:opacity-60">
                  {phase === "saving" ? "Guardando como MP4…" : bridge ? "💾 Guardar en mi computadora" : "⬇ Descargar"}
                </button>
              )}
              <button onClick={() => { setPhase("idle"); setSaved(null); }} className="rounded-full bg-white/8 px-5 py-2.5 text-sm font-semibold hover:bg-white/12">
                🔁 Grabar otra vez
              </button>
            </div>
          ) : phase === "recording" ? (
            <button onClick={finish} className="w-full rounded-full bg-white py-3.5 text-lg font-bold text-black">⏹ Terminar</button>
          ) : (
            <button onClick={record} disabled={busy || !source}
                    className="w-full rounded-full bg-gradient-to-r from-rose-500 to-orange-500 py-3.5 text-lg font-bold shadow-[0_10px_40px_rgba(244,63,94,.35)] disabled:opacity-50">
              🔴 {busy ? "Prepárate…" : "Grabar mi reacción"}
            </button>
          )}
          {phase === "idle" && (
            <label className="flex items-center gap-2 text-sm text-white/60">
              <input type="checkbox" checked={stopAtEnd} onChange={(e) => setStopAtEnd(e.target.checked)} className="h-4 w-4 accent-amber-300" />
              Terminar sola cuando acabe el clip
            </label>
          )}
          {msg && <p className="text-sm text-red-300">{msg}</p>}
          {!camOn && phase === "idle" && source && (
            <p className="text-center text-xs text-white/40">Puedes grabar sin cámara, pero lo divertido es que se vea tu cara 😄</p>
          )}
        </section>
      </div>
    </div>
  );
}
