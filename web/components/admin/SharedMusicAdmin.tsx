"use client";

import { useEffect, useRef, useState } from "react";

import { MOOD_LABELS, SOUND_GROUPS } from "@/components/project/BrandKit";
import { Button, Card, ErrorText } from "@/components/ui";
import { api, ApiError, errorMessage, type LibraryItem } from "@/lib/api";

/** Panel → Música de Clipeo: songs and sounds the owner uploads for every user
 * (with their mood, so the automatic editor knows when to use them). */
export function SharedMusicAdmin({ isOwner }: { isOwner: boolean }) {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [kind, setKind] = useState<"music" | "sound" | "broll">("music");
  const [tags, setTags] = useState("");
  const [mood, setMood] = useState("alegre");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const load = () => api<LibraryItem[]>("/library/builtin").then((l) => setItems(l.filter((i) => i.shared))).catch(() => {});
  useEffect(() => { load(); }, []);
  const moods = kind === "music" ? MOOD_LABELS : SOUND_GROUPS;

  async function upload(file: File) {
    setBusy(true);
    setError("");
    const form = new FormData();
    form.append("kind", kind);
    form.append("file", file);
    form.append("name", (name || file.name.replace(/\.[^.]+$/, "")).slice(0, 60));
    form.append("shared", "true");
    if (kind === "broll") form.append("tags", tags);
    else form.append("mood", mood);
    try {
      const res = await fetch("/api/library", { method: "POST", body: form, credentials: "same-origin" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new ApiError(res.status, body?.detail ?? "upload_failed");
      setName("");
      setTags("");
      load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mb-6 space-y-4">
      <div>
        <h2 className="text-lg font-semibold">🎵 Música, sonidos y tomas de apoyo de Clipeo</h2>
        <p className="text-xs text-white/50">
          Lo que subas aquí lo ven todos los usuarios y el editor automático lo elige según el ánimo del video.
          Usa solo canciones que tengas derecho a usar (por ejemplo de bibliotecas libres de derechos).
        </p>
      </div>
      {isOwner && (
        <div className="space-y-3 rounded-2xl bg-black/20 p-3">
          <div className="flex gap-2">
            {(["music", "sound", "broll"] as const).map((k) => (
              <button key={k} type="button" onClick={() => { setKind(k); setMood(k === "music" ? "alegre" : "impacto"); }} aria-pressed={kind === k}
                      className={`rounded-xl px-3 py-2 text-sm ${kind === k ? "bg-white font-semibold text-black" : "bg-white/8 text-white/70"}`}>
                {k === "music" ? "Canción" : k === "sound" ? "Efecto de sonido" : "🎞️ Toma de apoyo"}
              </button>
            ))}
          </div>
          <input className="input-glass !min-h-10 !py-2 text-sm" placeholder="Nombre (opcional)" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
          {kind === "broll" ? (
            <label className="block text-xs text-white/60">
              Palabras que la activan (separadas por comas)
              <input className="input-glass mt-1 !min-h-10 !py-2 text-sm" placeholder="pesa, gimnasio, entrenar" value={tags}
                     onChange={(e) => setTags(e.target.value)} />
              <span className="mt-1 block text-white/40">Cuando en un video se dice una de estas palabras, el editor automático muestra este clip 2 segundos.</span>
            </label>
          ) : (
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(moods).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setMood(k)} aria-pressed={mood === k}
                      className={`rounded-full px-3 py-1.5 text-xs ${mood === k ? "accent-gradient" : "bg-white/8 text-white/65"}`}>{l}</button>
            ))}
          </div>
          )}
          <Button onClick={() => input.current?.click()} disabled={busy || (kind === "broll" && !tags.trim())}>
            {busy ? "Subiendo…" : kind === "broll" ? "⬆ Subir video (MP4, MOV)" : "⬆ Subir archivo (MP3, M4A, WAV)"}
          </Button>
          <input ref={input} type="file" hidden accept={kind === "broll" ? "video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm" : "audio/mpeg,audio/mp4,audio/wav,audio/ogg,.mp3,.m4a,.wav,.ogg"}
                 onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
        </div>
      )}
      {items.length === 0 ? (
        <p className="text-sm text-white/50">Todavía no subiste canciones propias. Mientras, se usan las canciones de Clipeo.</p>
      ) : (
        <ul className="divide-y divide-white/5">
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate" data-no-translate>{i.name}</span>
              <span className="rounded-full bg-white/8 px-2 py-0.5 text-xs" data-no-translate={i.kind === "broll" || undefined}>
                {i.kind === "broll" ? `🎞️ ${(i.tags ?? []).join(", ")}` : (i.kind === "music" ? MOOD_LABELS : SOUND_GROUPS)[i.moods?.[0] ?? ""] ?? "—"}
              </span>
              {i.kind === "broll" ? <video src={`/api/library/${i.id}/file`} muted controls preload="none" className="h-16 rounded-lg" />
                : <audio src={`/api/library/${i.id}/file`} controls preload="none" className="h-9 max-w-[200px]" />}
              {isOwner && (
                <button type="button" onClick={() => api(`/library/${i.id}`, { method: "DELETE" }).then(load).catch(() => {})}
                        className="text-xs text-red-300 hover:text-red-200">Quitar</button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
