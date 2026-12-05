"use client";

import { EarnSection } from "@/components/earn/EarnSection";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";

import { Icon3D } from "@/components/brand/Icon3D";
import { TelegramSetup } from "@/components/publish/TelegramSetup";
import { Loading, Shell } from "@/components/Shell";
import { Button, Card, ErrorText, Field } from "@/components/ui";
import {
  api, errorMessage, PLATFORM_ICON, PLATFORM_NAMES, PUB_ERRORS, PUB_STATUS,
  type Platform, type SocialAccount,
} from "@/lib/api";
import { useMe } from "@/lib/useMe";
import { useSocial } from "@/lib/useSocial";

const fmt = (d: string) => new Date(d).toLocaleString("es", { dateStyle: "medium", timeStyle: "short" });
const CONNECT_ERRORS: Record<string, string> = {
  state: "La conexión caducó o no era tuya. Inténtalo de nuevo.",
  denied: "Cancelaste el permiso.",
  meta_no_pages: "No elegiste ninguna Página de Facebook. Instagram se publica a través de la Página vinculada.",
};

function Content() {
  const { user, loading } = useMe();
  const social = useSocial(!!user);
  const params = useSearchParams();
  const [tgToken, setTgToken] = useState("");
  const [tgChat, setTgChat] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showTg, setShowTg] = useState(false);
  useEffect(() => {
    if (location.hash === "#telegram") setShowTg(true);
  }, []);
  useEffect(() => {
    if (showTg && location.hash === "#telegram") setTimeout(() => document.getElementById("telegram")?.scrollIntoView({ behavior: "smooth" }), 200);
  }, [showTg]);

  const ready = !(loading || !user || !social.status);
  useEffect(() => {
    if (ready && location.hash === "#ganar") setTimeout(() => document.getElementById("ganar")?.scrollIntoView({ behavior: "smooth" }), 250);
  }, [ready]);
  if (loading || !user || !social.status) return <Loading />;
  const accName = (id: string) => social.accounts.find((a) => a.id === id);
  const upcoming = social.pubs.filter((p) => p.status === "scheduled" || p.status === "publishing");
  const history = social.pubs.filter((p) => !(p.status === "scheduled" || p.status === "publishing"));

  async function connect(provider: "meta" | "tiktok") {
    setError("");
    try {
      const { url } = await api<{ url: string }>(`/social/connect/${provider}`);
      location.href = url;
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  async function addTelegram(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/social/telegram", { method: "POST", json: { bot_token: tgToken, chat_id: tgChat } });
      setTgToken("");
      setTgChat("");
      social.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  const row = (a: SocialAccount) => (
    <li key={a.id} className="flex items-center gap-3 py-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {a.picture ? <img src={a.picture} alt="" className="h-9 w-9 rounded-full object-cover" /> :
        <Icon3D kind={a.platform} size={36} />}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm" data-no-translate>{a.name}</span>
        <span className={`text-xs ${a.status === "ok" ? "text-white/40" : "text-amber-300"}`}>
          {PLATFORM_NAMES[a.platform]}{a.status !== "ok" && " · hay que volver a conectarla"}
        </span>
      </span>
      <button className="text-xs text-red-300" onClick={() => api(`/social/accounts/${a.id}`, { method: "DELETE" }).then(social.reload)}>
        Desconectar
      </button>
    </li>
  );
  const isOwner = user.role === "owner" || user.role === "admin";
  const origin = typeof window === "undefined" ? "" : window.location.origin.replace("://es.", "://");
  const group = (platforms: Platform[]) => social.accounts.filter((a) => platforms.includes(a.platform));

  const tiles: { key: string; name: string; icon: "facebook" | "instagram" | "tiktok" | "telegram"; platforms: Platform[];
    ready: boolean; action: () => void; hint: string }[] = [
    { key: "facebook", name: "Facebook", icon: "facebook", platforms: ["facebook"], ready: social.status.meta,
      action: () => connect("meta"), hint: "Reels en tus Páginas" },
    { key: "instagram", name: "Instagram", icon: "instagram", platforms: ["instagram"], ready: social.status.meta,
      action: () => connect("meta"), hint: "Reels en tu cuenta profesional" },
    { key: "tiktok", name: "TikTok", icon: "tiktok", platforms: ["tiktok"], ready: social.status.tiktok,
      action: () => connect("tiktok"),
      hint: social.status.tiktok_mode === "inbox" ? "Llega a tu bandeja para terminar en la app" : "Publicación directa" },
    { key: "telegram", name: "Telegram", icon: "telegram", platforms: ["telegram"], ready: true,
      action: () => { setShowTg(true); setTimeout(() => document.getElementById("telegram")?.scrollIntoView({ behavior: "smooth" }), 50); },
      hint: "Tu bot te manda cada clip" },
  ];

  return (
    <Shell user={user}>
      <h1 className="mb-1 text-2xl font-bold">Publicar</h1>
      <p className="mb-5 text-sm text-white/60">Conecta tus redes una vez. Después, en cada clip toca «Publicar» y elige dónde.</p>
      {params.get("connected") && (
        <p className="mb-4 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-200">
          {`¡Conectado! ${params.get("n")} cuenta${params.get("n") === "1" ? "" : "s"} añadida${params.get("n") === "1" ? "" : "s"}.`}
        </p>
      )}
      {params.get("error") && (
        <p className="mb-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-200">
          {CONNECT_ERRORS[params.get("error")!] ?? "No se pudo conectar. Inténtalo de nuevo."}
        </p>
      )}
      <ErrorText>{error}</ErrorText>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map((tl) => {
          const n = group(tl.platforms).length;
          return (
            <div key={tl.key} className="group glass flex flex-col items-center gap-3 rounded-3xl p-4 text-center">
              <Icon3D kind={tl.icon} size={64} />
              <div>
                <p className="font-bold">{tl.name}</p>
                <p className="text-xs text-white/45">{tl.hint}</p>
              </div>
              {n > 0 && <p className="text-xs font-semibold text-emerald-300">{`✓ ${n} conectada${n === 1 ? "" : "s"}`}</p>}
              {tl.ready ? (
                <Button variant={n ? "ghost" : "primary"} className="!min-h-10 w-full text-sm" onClick={tl.action}>
                  {tl.key === "telegram" ? (n ? "Ajustes" : "Conectar") : n ? "Añadir otra" : "Conectar"}
                </Button>
              ) : (
                <span className="rounded-xl bg-white/5 px-3 py-2 text-xs text-white/40">{isOwner ? "Falta activarla" : "Próximamente"}</span>
              )}
            </div>
          );
        })}
      </div>

      {isOwner && (!social.status.meta || !social.status.tiktok) && (
        <Card className="mb-6 space-y-2 border border-amber-400/30">
          <h2 className="font-semibold">🔧 Activa Facebook, Instagram y TikTok (solo tú ves esto)</h2>
          <p className="text-sm text-white/70">
            Para que las personas enlacen sus cuentas y publiquen solas, crea tus apps de desarrollador en Meta
            {!social.status.meta ? " (falta)" : " ✓"} y TikTok{!social.status.tiktok ? " (falta)" : " ✓"} y pon sus claves en el archivo .env del servidor.
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-white/70">
            <li>Meta: developers.facebook.com → crear app de Empresa → Inicio de sesión con Facebook. Dirección de vuelta: <code className="break-all text-fuchsia-200" data-no-translate>{origin}/api/social/callback/meta</code></li>
            <li>TikTok: developers.tiktok.com → Login Kit + Content Posting API. Dirección de vuelta: <code className="break-all text-fuchsia-200" data-no-translate>{origin}/api/social/callback/tiktok</code></li>
            <li>Guía completa paso a paso: archivo <b>docs/CONECTAR-REDES.md</b> de tu proyecto.</li>
          </ol>
        </Card>
      )}

      {social.accounts.length > 0 && (
        <Card className="mb-4">
          <h2 className="mb-2 font-semibold">Tus cuentas</h2>
          <ul className="divide-y divide-white/5">{social.accounts.map(row)}</ul>
        </Card>
      )}

      {(showTg || group(["telegram"]).length > 0) && (
        <section id="telegram" className="mb-6 scroll-mt-4">
          <h2 className="mb-3 flex items-center gap-3 text-xl font-bold"><Icon3D kind="telegram" size={40} /> Bot de Telegram</h2>
          <TelegramSetup onChange={social.reload} />
          <div className="mt-4">
            <details className="rounded-2xl border border-white/10 bg-black/20 p-4">
              <summary className="cursor-pointer text-sm text-white/70">Avanzado: enviar a un canal o grupo de Telegram</summary>
              <form onSubmit={addTelegram} className="mt-3 space-y-3">
                <p className="text-xs text-white/50">
                  Añade tu bot como administrador del canal o grupo y escribe su @usuario o ID.
                </p>
                <Field label="Token del bot" value={tgToken} onChange={(e) => setTgToken(e.target.value)} required autoComplete="off" />
                <Field label="Canal o chat (@micanal o ID)" value={tgChat} onChange={(e) => setTgChat(e.target.value)} required />
                <Button type="submit" disabled={busy} className="w-full">{busy ? "Comprobando…" : "Conectar Telegram"}</Button>
              </form>
            </details>
          </div>
        </section>
      )}

      {[["Programados", upcoming], ["Historial", history]].map(([title, list]) => (list as typeof upcoming).length > 0 && (
        <Card key={title as string} className="mb-4">
          <h2 className="mb-2 font-semibold">{title as string}</h2>
          <ul className="divide-y divide-white/5 text-sm">
            {(list as typeof upcoming).map((p) => {
              const a = accName(p.account_id);
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <span className="flex min-w-0 items-center gap-3">
                    {a ? <Icon3D kind={a.platform} size={30} /> : <span className="h-[30px] w-[30px] rounded-xl bg-white/10" />}
                    <span className="min-w-0">
                      <span className="block truncate" data-no-translate>{a ? a.name : ""}</span>
                      {!a && <span className="block">Cuenta borrada</span>}
                      <span className="block text-xs text-white/40">
                        {PUB_STATUS[p.status]} · {fmt(p.published_at ?? p.scheduled_at)}
                        {p.error && p.status === "failed" && ` · ${PUB_ERRORS[p.error] ?? p.error}`}
                      </span>
                    </span>
                  </span>
                  <span className="flex gap-3 text-xs">
                    {p.external_url && <a href={p.external_url} target="_blank" rel="noreferrer" className="text-fuchsia-300">Ver</a>}
                    {p.status === "scheduled" && <button className="text-red-300" onClick={() => api(`/publications/${p.id}`, { method: "DELETE" }).then(social.reload)}>Cancelar</button>}
                    {p.status === "failed" && <button className="text-fuchsia-300" onClick={() => api(`/publications/${p.id}/retry`, { method: "POST" }).then(social.reload)}>Reintentar</button>}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      ))}
      <EarnSection />
    </Shell>
  );
}

export default function PublishPage() {
  return <Suspense><Content /></Suspense>;
}
