"use client";

import { useEffect, useState } from "react";

import { Button, Card, ErrorText } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import type { DesktopOffer } from "@/lib/desktop";

type Device = { id: number; name: string; platform: string; created_at: string; last_seen: string };
type Code = { id: number; code: string; note: string; max_devices: number; revoked: boolean; created_at: string; devices: Device[] };

const input = "w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm";
const OS: Record<string, string> = { darwin: "🍎 Mac", win32: "🪟 Windows", linux: "🐧 Linux" };
const day = (d: string) => new Date(d).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" });

/** Panel → Clipeo para PC y Mac: price on the plans page and the activation codes you give buyers. */
export function DesktopAdmin({ isOwner }: { isOwner: boolean }) {
  const [offer, setOffer] = useState<DesktopOffer | null>(null);
  const [codes, setCodes] = useState<Code[]>([]);
  const [note, setNote] = useState("");
  const [fresh, setFresh] = useState<string[]>([]);
  const [copied, setCopied] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const load = () => api<{ offer: DesktopOffer; codes: Code[] }>("/admin/desktop")
    .then((r) => { setOffer(r.offer); setCodes(r.codes); }).catch((e) => setError(errorMessage(e)));
  useEffect(() => { load(); }, []);

  async function run(fn: () => Promise<unknown>) {
    setError("");
    try { await fn(); } catch (e) { setError(errorMessage(e)); }
  }
  const create = () => run(async () => {
    const r = await api<{ codes: Code[] }>("/admin/desktop", { method: "POST", json: { note } });
    setFresh(r.codes.map((c) => c.code));
    setNote("");
    await load();
  });
  const patch = (c: Code, json: Partial<Code>) => run(async () => {
    const r = await api<Code>(`/admin/desktop/${c.id}`, { method: "PATCH", json });
    setCodes(codes.map((x) => (x.id === c.id ? r : x)));
  });
  const removeDevice = (c: Code, d: Device) => {
    if (!confirm(`¿Quitar «${d.name || "esta computadora"}»? Se libera el lugar para otra computadora.`)) return;
    run(async () => { await api(`/admin/desktop/${c.id}/devices/${d.id}`, { method: "DELETE" }); await load(); });
  };
  const saveOffer = () => offer && run(async () => {
    setOffer(await api<DesktopOffer>("/admin/desktop/offer", { method: "PUT", json: offer }));
    setSaved(true);
  });
  async function copy(code: string) {
    try { await navigator.clipboard.writeText(code); setCopied(code); setTimeout(() => setCopied(""), 1500); } catch {}
  }

  if (!offer) return error ? <Card className="mb-6"><ErrorText>{error}</ErrorText></Card> : null;
  return (
    <Card className="mb-6 space-y-5">
      <div>
        <h2 className="text-lg font-semibold">💻 Clipeo para PC y Mac</h2>
        <p className="text-xs text-white/50">
          Cuando alguien te pague, crea un código y envíaselo. Con él activa la app en su computadora; todo se guarda y se
          procesa allí, sin usar tu servidor ni sus minutos.
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="text-xs text-white/60">Precio en Planes
          <input className={input} value={offer.price_label} disabled={!isOwner}
                 onChange={(e) => { setSaved(false); setOffer({ ...offer, price_label: e.target.value }); }} />
        </label>
        <label className="text-xs text-white/60">Computadoras por código
          <input className={input} type="number" min={1} max={20} value={offer.devices} disabled={!isOwner}
                 onChange={(e) => { setSaved(false); setOffer({ ...offer, devices: Math.max(1, Number(e.target.value) || 1) }); }} />
        </label>
        {isOwner && <Button variant="ghost" onClick={saveOffer}>{saved ? "Guardado ✓" : "Guardar"}</Button>}
      </div>

      {isOwner && (
        <div className="space-y-2 rounded-2xl bg-white/5 p-4">
          <p className="text-sm font-semibold">Nuevo código</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input className={input} value={note} maxLength={200} placeholder="Para quién (ej. Ana · WhatsApp 809…)"
                   onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} />
            <Button onClick={create}>🔑 Crear código</Button>
          </div>
          {fresh.map((c) => (
            <button key={c} onClick={() => copy(c)}
                    className="flex w-full items-center justify-between rounded-xl bg-emerald-500/15 px-4 py-3 font-mono text-lg font-bold text-emerald-200">
              {c} <span className="font-sans text-xs font-normal">{copied === c ? "¡Copiado!" : "Copiar"}</span>
            </button>
          ))}
        </div>
      )}
      <ErrorText>{error}</ErrorText>

      {codes.length > 0 && (
        <ul className="divide-y divide-white/5">
          {codes.map((c) => (
            <li key={c.id} className={`space-y-2 py-3 text-sm ${c.revoked ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button onClick={() => copy(c.code)} className="font-mono font-bold" title="Copiar">
                  {c.code} <span className="font-sans text-xs font-normal text-white/40">{copied === c.code ? "¡Copiado!" : "copiar"}</span>
                </button>
                <span className="flex items-center gap-3 text-xs">
                  <span className={c.revoked ? "text-red-300" : c.devices.length ? "text-emerald-300" : "text-white/50"}>
                    {c.revoked ? "Bloqueado" : `${c.devices.length} de ${c.max_devices} computadoras`}
                  </span>
                  {isOwner && (
                    <button onClick={() => {
                      if (c.revoked || confirm("¿Bloquear este código? La app deja de abrir en todas sus computadoras.")) patch(c, { revoked: !c.revoked });
                    }} className={c.revoked ? "text-emerald-300" : "text-red-300"}>
                      {c.revoked ? "Reactivar" : "Bloquear"}
                    </button>
                  )}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-white/50">
                <input className={`${input} max-w-xs py-1 text-xs`} defaultValue={c.note} placeholder="Nota" disabled={!isOwner}
                       onBlur={(e) => e.target.value !== c.note && patch(c, { note: e.target.value })} />
                <label className="flex items-center gap-1">máx.
                  <input className={`${input} w-16 py-1 text-xs`} type="number" min={1} max={20} defaultValue={c.max_devices} disabled={!isOwner}
                         onBlur={(e) => Number(e.target.value) !== c.max_devices && patch(c, { max_devices: Math.max(1, Number(e.target.value) || 1) })} />
                </label>
                <span>creado {day(c.created_at)}</span>
              </div>
              {c.devices.map((d) => (
                <p key={d.id} className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs">
                  <span>{OS[d.platform] ?? "💻"} {d.name || "Computadora"} · activada {day(d.created_at)} · vista {day(d.last_seen)}</span>
                  {isOwner && <button onClick={() => removeDevice(c, d)} className="text-red-300">Quitar</button>}
                </p>
              ))}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
