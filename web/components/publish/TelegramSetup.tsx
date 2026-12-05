"use client";

import { useEffect, useRef, useState } from "react";

import { Icon3D } from "@/components/brand/Icon3D";
import { Button, ErrorText } from "@/components/ui";
import { api, errorMessage, type SocialAccount } from "@/lib/api";

type Prefs = { auto?: boolean; lives?: boolean; videos?: boolean; delete_after?: boolean; bot?: string };
type TgAccount = SocialAccount & { meta?: Prefs };

const STEPS = [
  "Abre @BotFather en Telegram y pulsa «Iniciar».",
  "Escribe /newbot.",
  "Escribe un nombre para tu bot (el que quieras, por ejemplo «Mis clips»).",
  "Escribe un nombre de usuario que termine en «bot» (por ejemplo misclips_ana_bot).",
  "Copia la clave larga que te da (la línea con «:» en medio) y pégala aquí abajo.",
];
// The phone mockup replays the BotFather conversation, one bubble per step.
const CHAT: [boolean, string][] = [
  [true, "/start"], [false, "I can help you create and manage Telegram bots..."],
  [true, "/newbot"], [false, "Alright, a new bot. How are we going to call it? Please choose a name for your bot."],
  [true, "Mis clips"], [false, "Good. Now let's choose a username for your bot. It must end in `bot`."],
  [true, "misclips_ana_bot"], [false, "Done! Congratulations on your new bot... Use this token to access the HTTP API:"],
];
const STEP_OF_BUBBLE = [0, 0, 1, 1, 2, 2, 3, 4];

function Phone({ shown }: { shown: number }) {
  return (
    <div className="w-full max-w-[300px] rounded-[2.2rem] border-4 border-black bg-[#17212b] p-3 shadow-2xl" data-no-translate>
      <div className="mb-3 flex items-center gap-2 border-b border-white/10 pb-2">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-sky-600 text-sm">🤖</span>
        <span><span className="block text-sm font-bold">BotFather</span><span className="text-xs text-white/40">bot</span></span>
      </div>
      <div className="flex h-[300px] flex-col justify-end gap-2 overflow-hidden text-[13px]">
        {CHAT.slice(0, shown).map(([me, text], i) => (
          <div key={i} className={`max-w-[85%] rounded-2xl px-3 py-2 ${me ? "self-end bg-[#2b5278]" : "self-start bg-[#182533]"}`}
               style={{ animation: "chat-up .35s ease-out" }}>{text}</div>
        ))}
        {shown >= CHAT.length && (
          <div className="self-start rounded-2xl border-2 border-emerald-400 bg-emerald-500/10 px-3 py-2 font-mono text-xs" style={{ animation: "chat-up .35s ease-out" }}>
            7123456789:AAHf3k-Zq9xY…<span className="mt-1 block font-sans text-emerald-300">📋 Copiar</span>
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between rounded-full bg-black/30 px-4 py-2 text-xs text-white/40">Mensaje <span className="text-sky-400">➤</span></div>
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 text-sm">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 accent-amber-400" />
      {label}
    </label>
  );
}

export function TelegramSetup({ onChange }: { onChange?: () => void }) {
  const [accounts, setAccounts] = useState<TgAccount[]>([]);
  const [token, setToken] = useState("");
  const [pending, setPending] = useState<{ username: string; link: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState(1);
  const [draft, setDraft] = useState<Prefs>({ auto: true, lives: true, videos: true, delete_after: false });
  const polling = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = () => api<TgAccount[]>("/social/accounts").then((a) => setAccounts(a.filter((x) => x.platform === "telegram"))).catch(() => {});
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    const t = setInterval(() => setShown((n) => (n > CHAT.length ? 1 : n + 1)), 1400);
    return () => clearInterval(t);
  }, []);
  useEffect(() => () => { if (polling.current) clearInterval(polling.current); }, []);

  async function start() {
    setBusy(true);
    setError("");
    try {
      const p = await api<{ username: string; link: string }>("/social/telegram/bot", { method: "POST", json: { bot_token: token.trim() } });
      setPending(p);
      setToken("");
      if (polling.current) clearInterval(polling.current);
      polling.current = setInterval(check, 3000);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function check() {
    try {
      const r = await api<{ connected: boolean; account?: TgAccount }>("/social/telegram/bot/check", { method: "POST" });
      if (r.connected) {
        // The options chosen before connecting apply to the new bot.
        if (r.account) await api(`/social/accounts/${r.account.id}/telegram`, { method: "PATCH", json: draft }).catch(() => {});
        if (polling.current) clearInterval(polling.current);
        setPending(null);
        load();
        onChange?.();
      }
    } catch (e) {
      if (polling.current) clearInterval(polling.current);
      setError(errorMessage(e));
    }
  }
  /** Options apply to every connected bot (or wait for the first one). */
  async function setOpt(patch: Prefs) {
    setDraft((d) => ({ ...d, ...patch }));
    const ids = accounts.filter((a) => a.meta?.bot).map((a) => a.id);
    setAccounts((list) => list.map((a) => (ids.includes(a.id) ? { ...a, meta: { ...a.meta, ...patch } } : a)));
    for (const id of ids) {
      await api(`/social/accounts/${id}/telegram`, { method: "PATCH", json: patch }).catch((e) => setError(errorMessage(e)));
    }
  }
  async function disconnect(acc: TgAccount) {
    await api(`/social/accounts/${acc.id}`, { method: "DELETE" }).catch(() => {});
    load();
    onChange?.();
  }

  const bots = accounts.filter((a) => a.meta?.bot);
  const opt: Prefs = bots.length ? { auto: true, lives: true, videos: true, delete_after: false, ...bots[0].meta } : draft;
  const step = STEP_OF_BUBBLE[Math.min(shown, CHAT.length) - 1] ?? 4;
  const card = "glass rounded-3xl p-5 sm:p-6";

  return (
    <div className="space-y-4">
      <p className="text-sm text-white/60">Recibe en tu teléfono cada clip que haga Clipeo, con su texto listo para publicar. Ideal si trabajas y no puedes estar frente a la computadora.</p>
      <ErrorText>{error}</ErrorText>

      {bots.map((acc) => (
        <section key={acc.id} className={`${card} mb-4 border-emerald-400/30`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-3 font-bold">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-emerald-500 text-black">✓</span>
              Conectado: <span data-no-translate>{acc.name}</span>
            </p>
            <button onClick={() => disconnect(acc)} className="text-sm text-red-300">Desconectar</button>
          </div>
        </section>
      ))}

      <section className={`${card} mb-4`}>
        <h2 className="mb-1 text-lg font-bold">{bots.length ? "Conectar otro bot" : "1 · Crea tu bot (2 minutos, gratis)"}</h2>
        <p className="mb-5 text-sm text-white/50">Tu bot es solo tuyo: nadie más recibe tus clips. Así se hace en Telegram:</p>
        <div className="grid items-start gap-6 md:grid-cols-[300px_1fr]">
          <div className="flex flex-col items-center gap-4">
            <Phone shown={shown} />
            <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer"
               className="rounded-full bg-white px-5 py-3 text-sm font-bold text-black">Abrir @BotFather en Telegram</a>
          </div>
          <ol className="space-y-2">
            {STEPS.map((s, i) => (
              <li key={i} className={`flex gap-3 rounded-2xl border px-4 py-3 text-sm transition ${i === step ? "border-sky-400/60 bg-sky-500/10 text-white" : "border-transparent text-white/55"}`}>
                <b>{i + 1}.</b> {s}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={`${card} mb-4`}>
        <h2 className="mb-3 text-lg font-bold">2 · Pega la clave de tu bot</h2>
        <form onSubmit={(e) => { e.preventDefault(); start(); }} className="flex flex-col gap-2 sm:flex-row">
          <input className="input-glass font-mono" placeholder="7123456789:AAH…" value={token} autoComplete="off"
                 onChange={(e) => setToken(e.target.value)} />
          <Button type="submit" disabled={busy || token.trim().length < 20} className="shrink-0">{busy ? "Comprobando…" : "Conectar"}</Button>
        </form>
      </section>

      <section className={card}>
        <h2 className="mb-2 text-lg font-bold">3 · Escríbele a tu bot</h2>
        {pending ? (
          <div className="space-y-3">
            <p className="text-sm text-white/70">Abre tu bot y pulsa <b>«Iniciar»</b>. Te avisamos aquí en cuanto lo hagas.</p>
            <a href={pending.link} target="_blank" rel="noopener noreferrer"
               className="inline-flex items-center gap-2 rounded-full bg-sky-500 px-5 py-3 text-sm font-bold text-white">
              <Icon3D kind="telegram" size={24} /> Abrir <span data-no-translate>@{pending.username}</span>
            </a>
            <p className="flex items-center gap-2 text-sm text-white/50"><span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" /> Esperando tu mensaje…</p>
          </div>
        ) : (
          <p className="text-sm text-white/50">Primero pega la clave del paso 2.</p>
        )}
      </section>

      <section className={card}>
        <h2 className="mb-3 text-lg font-bold">⚙︎ Opciones</h2>
        {!bots.length && <p className="mb-3 text-xs text-white/40">Se aplican a tu bot en cuanto lo conectes.</p>}
        <div className="mb-3 flex flex-wrap gap-2">
          {([[true, "Enviar automáticamente"], [false, "Solo cuando yo lo pida"]] as const).map(([v, l]) => (
            <button key={l} type="button" onClick={() => setOpt({ auto: v })} aria-pressed={opt.auto === v}
                    className={`rounded-full px-4 py-2 text-sm ${opt.auto === v ? "bg-white font-bold text-black" : "border border-white/15 text-white/60"}`}>{l}</button>
          ))}
        </div>
        <p className="mb-4 text-sm text-white/50">
          {opt.auto ? "Cada clip nuevo te llega solo en cuanto Clipeo lo termina." : "Envíalo desde el clip con «Publicar» → Telegram."}
        </p>
        {opt.auto && (
          <div className="mb-4 flex flex-wrap gap-6">
            <Toggle on={opt.lives ?? true} onChange={(v) => setOpt({ lives: v })} label="Clips de los directos (en vivo)" />
            <Toggle on={opt.videos ?? true} onChange={(v) => setOpt({ videos: v })} label="Clips de videos" />
          </div>
        )}
        <label className="mb-4 flex cursor-pointer items-start gap-3">
          <input type="checkbox" checked={!!opt.delete_after} onChange={(e) => setOpt({ delete_after: e.target.checked })}
                 className="mt-0.5 h-5 w-5 accent-amber-400" />
          <span>
            <span className="block font-bold">Borrar de Clipeo cuando llegue bien a Telegram</span>
            <span className="block text-sm text-white/50">Para que los clips no llenen el espacio. Solo se borra si Telegram confirma que lo recibió.</span>
          </span>
        </label>
        <p className="text-xs text-white/40">
          Telegram solo deja que un bot mande videos de hasta 50 MB: si un clip pesa más, te llega una copia más liviana (se ve igual en el teléfono) y el original queda en Clipeo, salvo que actives «Borrar de Clipeo».
        </p>
      </section>
    </div>
  );
}
