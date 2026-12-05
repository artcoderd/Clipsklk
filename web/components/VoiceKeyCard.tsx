"use client";

import { useEffect, useState } from "react";

import { Button, Card, ErrorText } from "@/components/ui";
import { api, errorMessage, type VoiceAIStatus } from "@/lib/api";

/** Clipeo para PC y Mac: the customer's own ElevenLabs key for clean voice and narrator. */
export function VoiceKeyCard() {
  const [st, setSt] = useState<VoiceAIStatus | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { api<VoiceAIStatus>("/billing/voice-ai").then(setSt).catch(() => {}); }, []);

  async function run(method: "PUT" | "DELETE") {
    setError("");
    try {
      setSt(await api<VoiceAIStatus>("/billing/voice-ai/key", method === "PUT" ? { method, json: { key: draft.trim() } } : { method }));
      setDraft("");
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Card className="mb-6 space-y-3">
      <div>
        <h2 className="text-lg font-bold">🎙️ Voz IA (ElevenLabs)</h2>
        <p className="text-sm text-white/60">
          Para «voz limpia» y «narrador» del editor automático, conecta tu cuenta de ElevenLabs. Usa tu clave y tu saldo.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-black/25 p-3">
        <p className="font-semibold" data-no-translate>ElevenLabs</p>
        {st?.ready ? <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs text-emerald-200">Conectada</span>
          : <span className="text-xs text-white/40">Sin conectar</span>}
      </div>
      <div className="flex gap-2">
        <input className="input-glass !min-h-10 !py-2 text-sm" type="password" autoComplete="off" spellCheck={false}
               placeholder={st?.ready ? "Pegar otra clave para cambiarla" : "Pega tu clave de ElevenLabs"}
               value={draft} onChange={(e) => setDraft(e.target.value)} />
        <Button className="!min-h-10 shrink-0 text-sm" disabled={!draft.trim()} onClick={() => run("PUT")}>Guardar</Button>
      </div>
      <div className="flex flex-wrap gap-3 text-xs">
        <a href="https://elevenlabs.io/app/settings/api-keys" target="_blank" rel="noopener noreferrer" className="text-fuchsia-200 underline">
          Conseguir mi clave en elevenlabs.io ↗
        </a>
        {st?.ready && <button type="button" onClick={() => run("DELETE")} className="text-red-300 underline">Quitar</button>}
      </div>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
