"use client";

import { useEffect, useRef, useState } from "react";

import { api, errorMessage, type Clip, type Job, type LibraryItem, type RenderOptions } from "@/lib/api";
import { FrameFields } from "./project/BrandKit";
import { TEMPLATES } from "./project/Templates";
import { ErrorText } from "./ui";

const LENGTHS: [number | null, string][] = [[15, "15 s"], [30, "30 s"], [45, "45 s"], [60, "1 min"], [90, "1:30"], [null, "Todo"]];
const PACES: [string, string][] = [["calm", "Tranquilo"], ["normal", "Normal"], ["fast", "Rápido"]];

/** Automatic editor result: change style, music, length, pace or the frame's texts
 * with one tap — only the edit is redone (no new upload). */
export function AutoAdjust({ job, clip, frames, onQueued, onRefresh }: {
  job: Job; clip: Clip | undefined; frames: LibraryItem[]; onQueued: (c: Clip) => void; onRefresh: () => void;
}) {
  const [error, setError] = useState("");
  const [texts, setTexts] = useState<RenderOptions | null>(null);
  const busy = clip?.render_status === "rendering";
  const wasBusy = useRef(busy);
  useEffect(() => {
    if (wasBusy.current && !busy) onRefresh();     // finished: show the new choices
    wasBusy.current = busy;
  }, [busy, onRefresh]);
  if (!job.auto_edit || job.status !== "done" || !clip) return null;
  const ch = job.auto_edit.choices;
  const opts = job.auto_edit.options;
  const render = job.render as RenderOptions;
  const frame = frames.find((f) => f.id === render.frame_id);

  async function redo(body: Record<string, unknown>) {
    setError("");
    try {
      await api(`/jobs/${job.id}/auto/redo`, { method: "POST", json: body });
      onQueued({ ...clip!, render_status: "rendering" });
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <div className="space-y-4 rounded-2xl bg-black/25 p-4">
      <p className="text-sm font-semibold">{busy ? "⏳ Rehaciendo tu video con los cambios…" : "🎛️ ¿No te convence? Cámbialo en un toque"}</p>
      <fieldset disabled={busy} className="space-y-4 disabled:opacity-50">
        <div>
          <p className="mb-1.5 text-xs text-white/55">🎨 Probar otro estilo</p>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
            {TEMPLATES.filter((t) => !["envivo", "simple"].includes(t.key)).map((t) => (
              <button key={t.key} type="button" onClick={() => redo({ template: t.key })} aria-pressed={ch?.template === t.key}
                      className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm ${ch?.template === t.key ? "bg-white font-semibold text-black" : "bg-white/8 text-white/75 hover:bg-white/12"}`}>
                <span>{t.emoji}</span>{t.name}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-xs text-white/55">🎵 Música</p>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => redo({ other_music: true })} className="min-h-10 rounded-xl bg-fuchsia-500/25 px-3 text-sm font-semibold hover:bg-fuchsia-500/35">
              🔀 Otra música
            </button>
            {(ch?.music_options ?? []).slice(0, 5).map((m) => (
              <button key={m.id} type="button" onClick={() => redo({ music_id: m.id })} aria-pressed={render.music_id === m.id}
                      className={`min-h-10 rounded-xl px-3 text-sm ${render.music_id === m.id ? "bg-white font-semibold text-black" : "bg-white/8 text-white/75"}`}>
                {m.name}
              </button>
            ))}
            <button type="button" onClick={() => redo({ music_id: null })} aria-pressed={!render.music_id}
                    className={`min-h-10 rounded-xl px-3 text-sm ${!render.music_id ? "bg-white font-semibold text-black" : "bg-white/8 text-white/75"}`}>Sin música</button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-xs text-white/55">⏱️ Duración</p>
            <div className="flex flex-wrap gap-1.5">
              {LENGTHS.map(([v, l]) => (
                <button key={l} type="button" onClick={() => redo({ target_seconds: v })} aria-pressed={opts.target_seconds === v}
                        className={`min-h-9 rounded-xl px-2.5 text-sm ${opts.target_seconds === v ? "bg-white font-semibold text-black" : "bg-white/8 text-white/75"}`}>{l}</button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs text-white/55">⚡ Ritmo</p>
            <div className="flex flex-wrap gap-1.5">
              {PACES.map(([v, l]) => (
                <button key={v} type="button" onClick={() => redo({ pace: v })} aria-pressed={opts.pace === v}
                        className={`min-h-9 rounded-xl px-2.5 text-sm ${opts.pace === v ? "bg-white font-semibold text-black" : "bg-white/8 text-white/75"}`}>{l}</button>
              ))}
            </div>
          </div>
        </div>
        {frame && (frame.fields?.length || frame.color) ? (
          <div className="space-y-2">
            <FrameFields item={frame} value={texts ?? render} onChange={setTexts} />
            {texts && (
              <button type="button" onClick={() => { redo({ frame_texts: texts.frame_texts ?? {}, frame_color: texts.frame_color ?? null }); setTexts(null); }}
                      className="accent-gradient min-h-10 w-full rounded-xl text-sm font-semibold">Aplicar textos y color</button>
            )}
          </div>
        ) : null}
      </fieldset>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
