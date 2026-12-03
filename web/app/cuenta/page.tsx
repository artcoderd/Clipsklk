"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Icon3D } from "@/components/brand/Icon3D";
import { Loading, Shell } from "@/components/Shell";
import { Button, Card, ErrorText } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { useMe } from "@/lib/useMe";
import { VoiceKeyCard } from "@/components/VoiceKeyCard";

type KeyInfo = { saved: boolean; hint: string | null; label: string; model: string };
type Prefs = { use_ai: boolean; provider: string | null; rules: string; hashtags: number };
type Order = { id: string; product_name: string; price: string; status: string; note: string; created_at: string };

const WHERE: Record<string, { url: string; host: string; starts: string }> = {
  anthropic: { url: "https://console.anthropic.com/settings/keys", host: "console.anthropic.com", starts: "sk-ant-" },
  openai: { url: "https://platform.openai.com/api-keys", host: "platform.openai.com", starts: "sk-" },
  gemini: { url: "https://aistudio.google.com/apikey", host: "aistudio.google.com", starts: "AIza" },
};
const ORDER_STATUS: Record<string, string> = { pending: "⏳ Pendiente", paid: "💵 Pagado", delivered: "✅ Entregado", canceled: "✖️ Cancelado" };

export default function AccountPage() {
  const { user, loading } = useMe();
  const [keys, setKeys] = useState<Record<string, KeyInfo> | null>(null);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  useEffect(() => {
    if (!user) return;
    api<Record<string, KeyInfo>>("/ai/keys").then(setKeys).catch(() => {});
    api<Prefs>("/ai/prefs").then(setPrefs).catch(() => {});
    api<Order[]>("/site/store/orders").then(setOrders).catch(() => {});
  }, [user]);
  if (loading || !user) return <Loading />;

  async function save(p: string) {
    setError("");
    try {
      setKeys(await api<Record<string, KeyInfo>>("/ai/keys", { method: "PUT", json: { provider: p, key: draft[p] } }));
      setDraft({ ...draft, [p]: "" });
      setMsg({ ...msg, [p]: "Guardada ✓" });
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  async function test(p: string) {
    setMsg({ ...msg, [p]: "Probando…" });
    try {
      const r = await api<{ ok: boolean; error: string | null }>(`/ai/keys/${p}/test`, { method: "POST" });
      setMsg({ ...msg, [p]: r.ok ? "✅ Funciona" : r.error === "ai_key_rejected" ? "❌ La clave no es válida"
        : r.error === "ai_key_no_credit" ? "⚠️ Sin saldo o límite alcanzado" : "⚠️ No pudimos comprobarla ahora" });
    } catch (e) {
      setMsg({ ...msg, [p]: errorMessage(e) });
    }
  }
  async function remove(p: string) {
    if (!window.confirm("¿Quitar esta clave?")) return;
    setKeys(await api<Record<string, KeyInfo>>(`/ai/keys/${p}`, { method: "DELETE" }));
    setMsg({ ...msg, [p]: "" });
  }
  async function savePrefs(patch: Partial<Prefs>) {
    if (!prefs) return;
    const next = { ...prefs, ...patch };
    setPrefs(next);
    await api("/ai/prefs", { method: "PUT", json: next }).catch((e) => setError(errorMessage(e)));
  }
  const anyKey = keys && Object.values(keys).some((k) => k.saved);

  return (
    <Shell user={user}>
      <h1 className="mb-1 text-2xl font-black">Mi cuenta</h1>
      <p className="mb-6 text-sm text-white/60" data-no-translate>{user.email}</p>

      <Card className="mb-6 space-y-4">
        <div className="flex items-start gap-3">
          <Icon3D kind="magic" size={44} />
          <div>
            <h2 className="text-lg font-bold">🤖 Mi IA</h2>
            <p className="text-sm text-white/60">
              Conecta tu propia cuenta de IA (Claude, OpenAI o Gemini). Con ella, Clipeo elige mejor los momentos, escribe
              los títulos y el editor automático entiende de qué trata tu video. Usa tu clave y tu saldo: nadie más la ve.
            </p>
          </div>
        </div>
        {keys && Object.entries(keys).map(([p, k]) => (
          <div key={p} className="space-y-2 rounded-2xl bg-black/25 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold" data-no-translate>{k.label}</p>
              {k.saved ? <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs text-emerald-200">{`Conectada · ${k.hint}`}</span>
                : <span className="text-xs text-white/40">Sin conectar</span>}
            </div>
            <div className="flex gap-2">
              <input className="input-glass !min-h-10 !py-2 text-sm" type="password" autoComplete="off" spellCheck={false}
                     placeholder={k.saved ? "Pegar otra clave para cambiarla" : `Pega tu clave (empieza por ${WHERE[p].starts})`}
                     value={draft[p] ?? ""} onChange={(e) => setDraft({ ...draft, [p]: e.target.value })} />
              <Button className="!min-h-10 shrink-0 text-sm" disabled={!draft[p]?.trim()} onClick={() => save(p)}>Guardar</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <a href={WHERE[p].url} target="_blank" rel="noopener noreferrer" className="text-fuchsia-200 underline">
                {`Conseguir mi clave en ${WHERE[p].host} ↗`}
              </a>
              {k.saved && <button type="button" onClick={() => test(p)} className="text-white/70 underline">Probar</button>}
              {k.saved && <button type="button" onClick={() => remove(p)} className="text-red-300 underline">Quitar</button>}
              {msg[p] && <span>{msg[p]}</span>}
            </div>
          </div>
        ))}
        {prefs && (
          <div className="space-y-3 rounded-2xl bg-black/20 p-3">
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>Usar mi IA en mis proyectos<span className="block text-xs text-white/50">si no, Clipeo elige los momentos sin IA</span></span>
              <input type="checkbox" checked={prefs.use_ai} disabled={!anyKey} onChange={(e) => savePrefs({ use_ai: e.target.checked })}
                     className="h-6 w-6 accent-fuchsia-500" />
            </label>
            {keys && Object.values(keys).filter((k) => k.saved).length > 1 && (
              <label className="block text-sm">
                Usar primero
                <select className="input-glass mt-1 !min-h-10 !py-2 text-sm" value={prefs.provider ?? ""} onChange={(e) => savePrefs({ provider: e.target.value })}>
                  {Object.entries(keys).filter(([, k]) => k.saved).map(([p, k]) => <option key={p} value={p} className="bg-neutral-900">{k.label}</option>)}
                </select>
              </label>
            )}
            <label className="block text-sm">
              Mis reglas para la IA <span className="text-xs text-white/45">(opcional)</span>
              <textarea className="input-glass mt-1 min-h-20 text-sm" maxLength={2000} placeholder="Ej.: prefiero momentos de humor; títulos en tono positivo"
                        defaultValue={prefs.rules} onBlur={(e) => e.target.value !== prefs.rules && savePrefs({ rules: e.target.value })} />
            </label>
          </div>
        )}
        <p className="text-xs text-white/40">
          {user.local ? "Tu clave se guarda cifrada en esta computadora y solo se usa para tus videos." : "Tu clave se guarda cifrada en el servidor y solo se usa para tus propios videos."} Puedes quitarla cuando quieras.
          Cada proveedor te cobra según su uso (normalmente unos céntimos por video).
        </p>
        <ErrorText>{error}</ErrorText>
      </Card>

      {user.local && <VoiceKeyCard />}

      <Card className={`mb-6 space-y-3 ${user.local ? "hidden" : ""}`}>
        <h2 className="text-lg font-bold">🛍️ Mis pedidos</h2>
        {orders.length === 0 ? (
          <p className="text-sm text-white/55">Todavía no hiciste pedidos. <Link href="/tienda" className="underline">Ver la tienda</Link></p>
        ) : (
          <ul className="divide-y divide-white/5">
            {orders.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span><b data-no-translate>{o.product_name}</b> <span className="text-white/45">{new Date(o.created_at).toLocaleDateString()}</span></span>
                <span className="rounded-full bg-white/8 px-3 py-1 text-xs">{ORDER_STATUS[o.status] ?? o.status}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </Shell>
  );
}
