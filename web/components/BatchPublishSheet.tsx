"use client";

import Link from "next/link";
import { useState } from "react";

import { api, errorMessage, PLATFORM_ICON, PLATFORM_NAMES, type Publication, type SocialAccount, type SocialStatus } from "@/lib/api";
import { Button, ErrorText } from "./ui";

const RHYTHMS: [number, string][] = [[24, "Uno al día"], [12, "Dos al día"], [8, "Tres al día"], [6, "Cada 6 horas"], [4, "Cada 4 horas"], [48, "Cada 2 días"]];

function localInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function tomorrowAt(h: number) {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(h, 0, 0, 0);
  return d;
}

/** Several clips scheduled one after another on the chosen accounts. */
export function BatchPublishSheet({ clipIds, accounts, status, onClose, onDone }: {
  clipIds: string[]; accounts: SocialAccount[]; status: SocialStatus | null; onClose: () => void; onDone: (p: Publication[]) => void;
}) {
  const usable = accounts.filter((a) => a.status === "ok");
  const [picked, setPicked] = useState<string[]>(usable.map((a) => a.id));
  const [start, setStart] = useState(localInput(tomorrowAt(18)));
  const [every, setEvery] = useState(24);
  const [privacy, setPrivacy] = useState("PUBLIC_TO_EVERYONE");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const needsPrivacy = status?.tiktok_mode === "direct" && usable.some((a) => a.platform === "tiktok" && picked.includes(a.id));
  const first = new Date(start);
  const last = new Date(first.getTime() + every * 3600_000 * (clipIds.length - 1));
  const fmt = (d: Date) => d.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  async function send() {
    setBusy(true);
    setError("");
    try {
      const pubs = await api<Publication[]>("/publications/batch", {
        method: "POST",
        json: { clip_ids: clipIds, account_ids: picked, start_at: first.toISOString(), every_hours: every,
                options: needsPrivacy ? { privacy_level: privacy } : {} },
      });
      onDone(pubs);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Programar clips" onClick={(e) => e.stopPropagation()}
           className="max-h-[90dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-3xl border border-white/10 bg-[#15111c] p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{`📅 Programar ${clipIds.length} clip${clipIds.length === 1 ? "" : "s"}`}</h2>
          <button onClick={onClose} className="rounded-xl px-3 py-1 text-white/60 hover:text-white" aria-label="Cerrar">✕</button>
        </div>
        {usable.length === 0 ? (
          <p className="text-sm text-white/70">
            Todavía no conectaste ninguna red. <Link href="/publicar" className="underline">Conectar redes</Link>
          </p>
        ) : (
          <>
            <div>
              <p className="mb-2 text-sm text-white/70">Publicar en</p>
              <div className="flex flex-wrap gap-2">
                {usable.map((a) => (
                  <button key={a.id} type="button" aria-pressed={picked.includes(a.id)}
                          onClick={() => setPicked(picked.includes(a.id) ? picked.filter((x) => x !== a.id) : [...picked, a.id])}
                          className={`rounded-xl px-3 py-2 text-sm ${picked.includes(a.id) ? "bg-white text-black" : "bg-white/8 text-white/70"}`}>
                    {PLATFORM_ICON[a.platform]} <span data-no-translate>{a.name}</span> <span className="text-xs opacity-60">{PLATFORM_NAMES[a.platform]}</span>
                  </button>
                ))}
              </div>
            </div>
            <label className="block text-sm text-white/70">
              Primer clip
              <input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className="input-glass mt-1" />
            </label>
            <div>
              <p className="mb-2 text-sm text-white/70">Ritmo</p>
              <div className="flex flex-wrap gap-2">
                {RHYTHMS.map(([h, l]) => (
                  <button key={h} type="button" onClick={() => setEvery(h)} aria-pressed={every === h}
                          className={`min-h-10 rounded-xl px-3 text-sm ${every === h ? "accent-gradient" : "bg-white/8 text-white/70"}`}>{l}</button>
                ))}
              </div>
            </div>
            {needsPrivacy && (
              <label className="block text-sm text-white/70">
                ¿Quién puede verlo en TikTok?
                <select value={privacy} onChange={(e) => setPrivacy(e.target.value)} className="input-glass mt-1">
                  <option value="PUBLIC_TO_EVERYONE">Todo el mundo</option>
                  <option value="FOLLOWER_OF_CREATOR">Seguidores</option>
                  <option value="SELF_ONLY">Solo yo</option>
                </select>
              </label>
            )}
            {!isNaN(first.getTime()) && (
              <p className="rounded-xl bg-white/5 p-3 text-sm text-white/75">
                {clipIds.length === 1 ? `Se publica el ${fmt(first)}.` : `Del ${fmt(first)} al ${fmt(last)}.`} Cada clip lleva su texto y sus hashtags.
              </p>
            )}
            <ErrorText>{error}</ErrorText>
            <Button className="w-full" disabled={busy || !picked.length || isNaN(first.getTime())} onClick={send}>
              {busy ? "Programando…" : "Programar"}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
