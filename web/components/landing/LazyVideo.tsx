"use client";

import { useEffect, useRef, useState } from "react";

/** A video that downloads nothing until it's on screen. `loop` videos play muted
 *  by themselves; the others show a big play button and play with sound. */
export function LazyVideo({ src, poster, className, loop = false, label }: {
  src: string; poster: string; className?: string; loop?: boolean; label?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    const v = ref.current;
    if (!v || typeof IntersectionObserver === "undefined") { setNear(true); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) setNear(true);
      if (loop && v.src) { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }
    }, { rootMargin: "600px 0px" });
    io.observe(v);
    return () => io.disconnect();
  }, [loop, near]);
  return (
    <div className="relative mx-auto w-full max-w-[300px]">
      <video ref={ref} src={near ? src : undefined} poster={poster} playsInline preload="none" aria-label={label}
             muted={loop} loop={loop} autoPlay={loop && near} controls={!loop && playing}
             onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
             className={`aspect-[9/16] w-full rounded-[2rem] border border-white/10 bg-black object-cover shadow-2xl shadow-fuchsia-500/20 ${className ?? ""}`} />
      {!loop && !playing && (
        <button type="button" onClick={() => { setNear(true); requestAnimationFrame(() => ref.current?.play().catch(() => {})); }}
                aria-label={label ? `Reproducir: ${label}` : "Reproducir"}
                className="absolute inset-0 grid place-items-center rounded-[2rem] bg-black/25 transition hover:bg-black/10">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-white/90 pl-1 text-2xl text-black shadow-xl">▶</span>
        </button>
      )}
    </div>
  );
}
