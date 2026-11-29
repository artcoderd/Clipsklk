"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { fmtTime, REASON_LABELS, type Clip } from "@/lib/api";

const COLORS: Record<string, string> = {
  risas: "#facc15", gritos: "#f87171", volumen: "#fb923c", "emoción": "#f97316", chat: "#22d3ee",
  "clip ahora": "#f472b6", "conversación": "#a78bfa", IA: "#c084fc",
};
const colorOf = (c: Clip) => COLORS[c.reasons?.[0] ?? ""] ?? "#e879f9";

type HlsLike = { destroy: () => void; liveSyncPosition?: number | null };

/** The stream playing in the page (what Clipeo is recording, with the chance to
 * go back), and a timeline where every clip appears in the moment it came from. */
export function LivePlayer({ liveId, active, recorded, clips, onSelect }: {
  liveId: string; active: boolean; recorded: number; clips: Clip[]; onSelect: (id: string) => void;
}) {
  const video = useRef<HTMLVideoElement | null>(null);
  const hls = useRef<HlsLike | null>(null);
  const [state, setState] = useState<"loading" | "playing" | "waiting" | "none">("loading");
  const [now, setNow] = useState(0);
  const [atLive, setAtLive] = useState(true);
  const [muted, setMuted] = useState(true);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [hover, setHover] = useState<Clip | null>(null);

  /** Where "now" is in the recording: the end of what can be played. */
  const recordedRef = useRef(recorded);
  recordedRef.current = recorded;
  const liveEnd = (v: HTMLVideoElement) => {
    if (v.seekable.length && v.seekable.end(v.seekable.length - 1) > 0) return v.seekable.end(v.seekable.length - 1);
    const sync = hls.current?.liveSyncPosition;
    if (sync != null) return sync + 6;
    // Native HLS in some browsers doesn't say where "live" is: use the recorded length
    // (the player's time is the recording's time), minus the segment still being written.
    return Math.max(0, recordedRef.current - 10);
  };

  // Attach the source: HLS while recording, the full recording afterwards.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;

    async function attach() {
      if (cancelled || !v) return;
      if (!active) {
        const ok = await fetch(`/api/lives/${liveId}/recording`, { headers: { Range: "bytes=0-0" } }).then((r) => r.ok).catch(() => false);
        if (cancelled) return;
        if (ok) {
          v.src = `/api/lives/${liveId}/recording`;
          setState("playing");
        } else {
          // Not kept: maybe the segments are still there (just ended).
          const pl = await fetch(`/api/lives/${liveId}/stream.m3u8`).then((r) => r.ok).catch(() => false);
          if (!pl) return setState("none");
          await playHls();
        }
        return;
      }
      const ready = await fetch(`/api/lives/${liveId}/stream.m3u8`).then((r) => r.ok).catch(() => false);
      if (cancelled) return;
      if (!ready) {
        setState("waiting");
        retry = setTimeout(attach, 4000);
        return;
      }
      await playHls();
    }

    async function playHls() {
      if (!v) return;
      const url = `/api/lives/${liveId}/stream.m3u8`;
      // hls.js wherever it works (it lets you go back in a live); Safari/iPhone use
      // their own HLS player, which also does.
      const { default: Hls } = await import("hls.js");
      if (cancelled) return;
      if (Hls.isSupported()) {
        const h = new Hls({ liveSyncDurationCount: 2, maxBufferLength: 30 });
        h.loadSource(url);
        h.attachMedia(v);
        hls.current = h as unknown as HlsLike;
      } else if (v.canPlayType("application/vnd.apple.mpegurl")) {
        v.src = url;
      } else {
        return setState("none");
      }
      if (active) {
        // Start at the live edge (the playlist keeps the whole recording for going back).
        let tries = 0;
        const jump = () => {
          if (cancelled || !v) return;
          const end = liveEnd(v);
          if (end > 12 && v.readyState >= 1) {
            if (v.currentTime < end - 15) v.currentTime = end - 6;
          } else if (tries++ < 40) setTimeout(jump, 500);
        };
        setTimeout(jump, 300);
      }
      setState("playing");
      v.play().catch(() => {});
    }

    attach();
    return () => {
      cancelled = true;
      if (retry) clearTimeout(retry);
      hls.current?.destroy();
      hls.current = null;
    };
  }, [liveId, active]);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const tick = () => {
      setNow(v.currentTime);
      setAtLive(!active || liveEnd(v) - v.currentTime < 25);
    };
    v.addEventListener("timeupdate", tick);
    return () => v.removeEventListener("timeupdate", tick);
  }, [active]);

  // New clips pop on the timeline.
  useEffect(() => {
    const t = setTimeout(() => setSeen(new Set(clips.map((c) => c.id))), 1600);
    return () => clearTimeout(t);
  }, [clips]);

  const total = Math.max(recorded, video.current && Number.isFinite(video.current.duration) ? video.current.duration : 0, 1);
  const seek = useCallback((t: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = Math.max(0, t);
    v.play().catch(() => {});
  }, []);
  const goLive = () => {
    const v = video.current;
    if (!v) return;
    seek(liveEnd(v) - 6);
  };
  const onBar = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    seek(((e.clientX - r.left) / r.width) * total);
  };

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-black" style={{ aspectRatio: "16 / 9" }}>
        <video ref={video} playsInline muted={muted} autoPlay controls={false} className="absolute inset-0 h-full w-full object-contain" />
        {state !== "playing" && (
          <div className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-white/60">
            {state === "waiting" ? (
              <span className="flex items-center gap-2"><span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />Esperando los primeros segundos del directo…</span>
            ) : state === "none" ? "La grabación del directo ya no está disponible." : "Cargando el directo…"}
          </div>
        )}
        {state === "playing" && (
          <>
            <div className="absolute left-3 top-3 flex items-center gap-2">
              {active && atLive ? (
                <span className="rounded-md bg-red-600 px-2 py-0.5 text-xs font-black tracking-wider" style={{ animation: "live-pulse 1.6s infinite" }}>● EN VIVO</span>
              ) : active ? (
                <button onClick={goLive} className="rounded-md bg-black/70 px-2 py-0.5 text-xs font-bold hover:bg-red-600">▶▶ Ir al directo</button>
              ) : (
                <span className="rounded-md bg-black/70 px-2 py-0.5 text-xs font-bold">Grabación</span>
              )}
              <span className="rounded-md bg-black/60 px-2 py-0.5 font-mono text-xs">{fmtTime(now)}</span>
            </div>
            <div className="absolute bottom-3 right-3 flex gap-2">
              <button onClick={() => { const v = video.current; if (v) { if (v.paused) v.play(); else v.pause(); } }}
                      className="rounded-full bg-black/60 px-3 py-1.5 text-xs font-bold hover:bg-black/80" aria-label="Reproducir o pausar">⏯</button>
              <button onClick={() => setMuted((m) => !m)} className="rounded-full bg-black/60 px-3 py-1.5 text-xs font-bold hover:bg-black/80">
                {muted ? "🔇 Activar sonido" : "🔊 Silenciar"}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Timeline: the whole recording, with each clip where it happened */}
      <div className="rounded-2xl border border-white/10 bg-black/30 p-3">
        <div className="mb-2 flex items-center justify-between text-xs text-white/50">
          <span>Línea de tiempo</span>
          <span>{`${clips.length} clip${clips.length === 1 ? "" : "s"} · ${fmtTime(total)}`}</span>
        </div>
        <div className="relative h-14 cursor-pointer select-none" onClick={onBar} role="slider" aria-label="Línea de tiempo del directo"
             aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(now)}>
          <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-white/10" />
          <div className="absolute left-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-gradient-to-r from-fuchsia-600/70 to-orange-400/70"
               style={{ width: `${Math.min(100, (recorded / total) * 100)}%` }} />
          {clips.map((c) => {
            const a = (c.offset ?? 0) + c.start, b = (c.offset ?? 0) + c.end;
            const fresh = !seen.has(c.id);
            const making = c.version === 0;
            return (
              <button key={c.id} type="button"
                      onClick={(e) => { e.stopPropagation(); seek(a); onSelect(c.id); }}
                      onMouseEnter={() => setHover(c)} onMouseLeave={() => setHover(null)}
                      aria-label={`Clip ${c.index}`}
                      className={`absolute top-1/2 h-7 -translate-y-1/2 rounded-md border-2 shadow-lg transition hover:h-9 ${making ? "animate-pulse border-dashed border-white/80 opacity-70" : "border-black/40"}`}
                      style={{ left: `${(a / total) * 100}%`, width: `max(8px, ${((b - a) / total) * 100}%)`, background: colorOf(c),
                               animation: fresh ? "sub-bounce .6s ease-out 2" : undefined }} />
            );
          })}
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_white]"
               style={{ left: `${Math.min(100, (now / total) * 100)}%` }} />
          {hover && (
            <div className="pointer-events-none absolute -top-8 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-black/90 px-2 py-1 text-xs"
                 style={{ left: `${(((hover.offset ?? 0) + hover.start) / total) * 100}%` }}>
              #{hover.index} · {REASON_LABELS[hover.reasons?.[0] ?? ""] ?? "Clip"} · {fmtTime((hover.offset ?? 0) + hover.start)}
              {hover.version === 0 && " · creando…"}
            </div>
          )}
        </div>
        <div className="mt-1 flex justify-between font-mono text-[10px] text-white/40">
          <span>0:00</span><span>{fmtTime(total / 2)}</span><span>{fmtTime(total)}</span>
        </div>
      </div>
    </div>
  );
}
