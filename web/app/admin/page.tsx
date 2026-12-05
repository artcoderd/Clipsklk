"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

import { BillingAdmin } from "@/components/admin/BillingAdmin";
import { DesktopAdmin } from "@/components/admin/DesktopAdmin";
import { StoreAdmin } from "@/components/admin/StoreAdmin";
import { OrdersAdmin } from "@/components/admin/OrdersAdmin";
import { SharedMusicAdmin } from "@/components/admin/SharedMusicAdmin";
import { Loading, Shell } from "@/components/Shell";
import { Button, Card, ErrorText, Field } from "@/components/ui";
import { api, ApiError, errorMessage, type Role, type User } from "@/lib/api";
import { useMe } from "@/lib/useMe";

type Invitation = {
  id: string;
  email: string | null;
  role: Role;
  max_uses?: number;
  uses?: number;
  expires_at: string;
  used_at: string | null;
  revoked_at: string | null;
  created_at: string;
  link?: string;
  emailed?: boolean;
  gift_plan_id?: string | null;
  gift_months?: number;
  gift_minutes?: number;
};
type Activity = { id: number; user_id: string | null; action: string; detail: Record<string, unknown>; ip: string | null; created_at: string };
type AIUse = { provider: string; model: string; calls: number; input_tokens: number; output_tokens: number; cached_tokens: number };
type Stats = { users: number; active_jobs: number; jobs_total: number; ai_usage_30d: AIUse[]; live_now?: number;
  scheduled_posts?: number; pending_orders?: number; disk?: { free_gb: number; total_gb: number; used_pct: number } | null };

/** A folded section of the panel: only the summary shows until you open it. */
function Fold({ title, children, open = false }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group mb-4 rounded-3xl border border-white/10 bg-white/[0.03]">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-5 font-semibold">
        {title}<span className="text-white/50 transition group-open:rotate-180">⌄</span>
      </summary>
      <div className="px-2 pb-2 sm:px-3">{children}</div>
    </details>
  );
}

const ROLE_LABEL: Record<Role, string> = { owner: "Dueño", admin: "Administrador", user: "Usuario" };
const fmt = (d: string) => new Date(d).toLocaleString("es", { dateStyle: "short", timeStyle: "short" });

function inviteState(i: Invitation) {
  if (i.used_at) return "Usada";
  if (i.revoked_at) return "Revocada";
  if (new Date(i.expires_at) < new Date()) return "Caducada";
  return "Pendiente";
}

function TwoFactorSetup({ onDone }: { onDone: (u: User) => void }) {
  const [setup, setSetup] = useState<{ secret: string; qr_data_uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");

  async function start() {
    setError("");
    try {
      setSetup(await api("/auth/2fa/setup", { method: "POST" }));
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  async function enable(e: FormEvent) {
    e.preventDefault();
    try {
      onDone(await api<User>("/auth/2fa/enable", { method: "POST", json: { code } }));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <Card className="space-y-4">
      <h1 className="text-xl font-semibold">Activa la verificación en dos pasos</h1>
      <p className="text-sm text-white/60">
        Es obligatoria para administradores. Usa Google Authenticator, 1Password, Authy o similar.
      </p>
      {!setup ? (
        <Button onClick={start}>Empezar</Button>
      ) : (
        <form onSubmit={enable} className="space-y-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={setup.qr_data_uri} alt="Código QR para tu app de autenticación" className="mx-auto w-52 rounded-xl" />
          <p className="break-all text-center font-mono text-xs text-white/50">{setup.secret}</p>
          <Field label="Código de 6 dígitos" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} />
          <Button type="submit" className="w-full">Activar</Button>
        </form>
      )}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}

export default function AdminPage() {
  const { user, setUser, loading } = useMe();
  const [blocked, setBlocked] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [invites, setInvites] = useState<Invitation[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("user");
  const [region, setRegion] = useState<"main" | "es">("main");
  const [esUrl, setEsUrl] = useState<string | null>(null);
  const [plans, setPlans] = useState<{ id: string; name: string }[]>([]);
  const [giftPlan, setGiftPlan] = useState("");
  const [byLink, setByLink] = useState(false);
  const [maxUses, setMaxUses] = useState(1);
  const [days, setDays] = useState(7);
  const [linkInfo, setLinkInfo] = useState("");
  const [giftMonths, setGiftMonths] = useState(1);
  const [giftMinutes, setGiftMinutes] = useState(0);
  const [newLink, setNewLink] = useState("");
  const [emailed, setEmailed] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [s, u, i, a] = await Promise.all([
        api<Stats>("/admin/stats"),
        api<User[]>("/admin/users"),
        api<Invitation[]>("/admin/invitations"),
        api<Activity[]>("/admin/activity?limit=50"),
      ]);
      setStats(s);
      api<{ web_url_es: string | null }>("/admin/settings").then((x) => setEsUrl(x.web_url_es)).catch(() => {});
      setUsers(u);
      setInvites(i);
      setActivity(a);
      setBlocked(null);
    } catch (e) {
      setBlocked(e instanceof ApiError ? e.code : "network");
    }
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  useEffect(() => {
    if (user?.role !== "owner") return;
    api<{ plans: { id: string; name: string }[] }>("/admin/plans")
      .then((r) => setPlans(r.plans.filter((p) => p.id !== "free"))).catch(() => {});
  }, [user]);

  async function invite(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const inv = await api<Invitation>("/admin/invitations", { method: "POST", json: {
        email: byLink ? null : email, max_uses: byLink ? maxUses : 1, expires_days: days, role, region, plan_id: giftPlan || null, months: giftPlan ? giftMonths : 0, minutes: giftMinutes } });
      setNewLink(inv.link ?? "");
      setLinkInfo(`${byLink ? (maxUses === 1 ? "Enlace para 1 persona" : `Enlace para ${maxUses} personas`) : "Enlace de un solo uso"} · caduca en ${days} días`);
      setEmailed(!!inv.emailed);
      setEmail("");
      setGiftPlan("");
      setGiftMinutes(0);
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function updateUser(id: string, patch: Partial<Pick<User, "role" | "is_active">>) {
    setError("");
    try {
      await api(`/admin/users/${id}`, { method: "PATCH", json: patch });
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function revoke(id: string) {
    await api(`/admin/invitations/${id}`, { method: "DELETE" }).catch(() => {});
    load();
  }

  if (loading || !user) return <Loading />;
  const isOwner = user.role === "owner";
  const emailById = Object.fromEntries(users.map((u) => [u.id, u.email]));

  if (blocked === "2fa_required") {
    return (
      <Shell user={user}>
        <TwoFactorSetup onDone={(u) => { setUser(u); load(); }} />
      </Shell>
    );
  }
  if (blocked) {
    return (
      <Shell user={user}>
        <Card>{errorMessage(new ApiError(403, blocked))}</Card>
      </Shell>
    );
  }

  return (
    <Shell user={user}>
      <h1 className="mb-4 text-2xl font-bold">Panel de administración</h1>

      {stats && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {([
            ["🔴 Directos grabando", stats.live_now ?? 0, ""],
            ["⚙️ Proyectos en proceso", stats.active_jobs, ""],
            ["💾 Espacio libre", stats.disk ? `${stats.disk.free_gb} GB` : "—",
             stats.disk && stats.disk.used_pct >= 85 ? "text-red-300" : ""],
            ["👥 Usuarios", stats.users, ""],
          ] as [string, string | number, string][]).map(([label, n, tone]) => (
            <Card key={label} className="!p-4 text-center">
              <p className={`text-2xl font-bold ${tone}`}>{n}</p>
              <p className="text-xs text-white/50">{label}</p>
            </Card>
          ))}
        </div>
      )}
      {stats?.disk && stats.disk.used_pct >= 85 && (
        <p className="mb-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-200">
          El disco está casi lleno. Baja los días de «Borrar proyectos terminados» en Ajustes o borra proyectos viejos.
        </p>
      )}
      {stats && (stats.scheduled_posts ?? 0) > 0 && (
        <p className="mb-4 text-sm text-white/60">{`📅 ${stats.scheduled_posts} publicaciones programadas esperando su hora.`}</p>
      )}


      <Card className="mb-6 space-y-4">
        <h2 className="text-lg font-semibold">Invitar a alguien</h2>
        <form onSubmit={invite} className="space-y-3">
          <div className="space-y-3 sm:flex sm:items-end sm:gap-3 sm:space-y-0">
          <div className="flex-1 space-y-2">
            <div className="flex gap-2 text-sm">
              {([[false, "✉️ Con su correo"], [true, "🔗 Solo enlace"]] as const).map(([v, l]) => (
                <button key={l} type="button" onClick={() => setByLink(v)} aria-pressed={byLink === v}
                  className={`min-h-10 flex-1 rounded-xl px-3 ${byLink === v ? "accent-gradient text-white" : "bg-white/8 text-white/70"}`}>{l}</button>
              ))}
            </div>
            {byLink ? (
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1.5">
                  <span className="text-sm text-white/70">¿Cuántas personas?</span>
                  <select className="input-glass" value={maxUses} onChange={(e) => setMaxUses(Number(e.target.value))}>
                    {[1, 2, 3, 5, 10, 20, 50, 100].map((n) => <option key={n} value={n}>{n === 1 ? "1 persona" : `${n} personas`}</option>)}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-sm text-white/70">Caduca en</span>
                  <select className="input-glass" value={days} onChange={(e) => setDays(Number(e.target.value))}>
                    {[1, 3, 7, 15, 30, 60, 90].map((n) => <option key={n} value={n}>{n === 1 ? "1 día" : `${n} días`}</option>)}
                  </select>
                </label>
              </div>
            ) : (
              <Field label="Correo" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            )}
          </div>
          {isOwner && (
            <label className="block space-y-1.5">
              <span className="text-sm text-white/70">Rol</span>
              <select className="input-glass" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                <option value="user">Usuario</option>
                <option value="admin">Administrador</option>
              </select>
            </label>
          )}
          {esUrl && (
            <label className="block space-y-1.5">
              <span className="text-sm text-white/70">Enlace para</span>
              <select className="input-glass" value={region} onChange={(e) => setRegion(e.target.value as "main" | "es")}>
                <option value="main">Todo el mundo</option>
                <option value="es">España (es.clipeo.us)</option>
              </select>
            </label>
          )}
          </div>
          {isOwner && (
            <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
              <p className="text-sm font-semibold">🎁 Regalo con la invitación (opcional)</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block space-y-1.5">
                  <span className="text-sm text-white/70">Plan</span>
                  <select className="input-glass" value={giftPlan} onChange={(e) => setGiftPlan(e.target.value)}>
                    <option value="">Sin plan (gratis)</option>
                    {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-sm text-white/70">Meses</span>
                  <select className="input-glass" value={giftMonths} disabled={!giftPlan}
                    onChange={(e) => setGiftMonths(Number(e.target.value))}>
                    {[1, 2, 3, 4, 5, 6, 9, 12, 18, 24].map((m) => <option key={m} value={m}>{m === 1 ? "1 mes" : `${m} meses`}</option>)}
                  </select>
                </label>
                <label className="block space-y-1.5">
                  <span className="text-sm text-white/70">Minutos extra (créditos)</span>
                  <input className="input-glass" type="number" min={0} max={100000} step={10} inputMode="numeric"
                    value={giftMinutes || ""} placeholder="0"
                    onChange={(e) => setGiftMinutes(Math.max(0, Math.min(100000, Number(e.target.value) || 0)))} />
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                {[60, 120, 300, 600, 1000].map((n) => (
                  <button key={n} type="button" onClick={() => setGiftMinutes(n)}
                    className={`rounded-full px-3 py-1 text-xs ${giftMinutes === n ? "bg-fuchsia-500 text-white" : "bg-white/10 text-white/70"}`}>
                    {`+${n} min`}
                  </button>
                ))}
              </div>
              <p className="text-xs text-white/50">Se activa solo cuando la persona crea su cuenta con el enlace. El plan dura los meses que elijas y luego vuelve a gratis.</p>
            </div>
          )}
          <Button type="submit" className="w-full">{byLink ? "Crear enlace" : "Invitar"}</Button>
        </form>
        {newLink && (
          <div className="space-y-2 rounded-2xl bg-emerald-500/10 p-3">
            <p className="text-sm text-emerald-200">
              {emailed ? "Le enviamos la invitación por correo. También puedes copiar el enlace" : `${linkInfo}. Cópialo y envíalo por WhatsApp o redes`}:
            </p>
            <div className="flex gap-2">
              <input readOnly value={newLink} className="input-glass font-mono !text-xs" onFocus={(e) => e.target.select()} />
              <Button variant="ghost" type="button" onClick={() => navigator.clipboard.writeText(newLink)}>
                Copiar
              </Button>
            </div>
          </div>
        )}
        <ErrorText>{error}</ErrorText>
        {invites.length > 0 && (
          <ul className="divide-y divide-white/5 text-sm">
            {invites.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0 truncate">
                  {i.email ?? `🔗 Enlace abierto · ${i.uses ?? 0}/${i.max_uses ?? 1} ${(i.max_uses ?? 1) === 1 ? "uso" : "usos"}`} <span className="text-white/40">· {ROLE_LABEL[i.role]}</span>
                  {(i.gift_plan_id || !!i.gift_minutes) && (
                    <span className="block text-xs text-emerald-300/80">
                      {`🎁 ${[i.gift_plan_id ? `${plans.find((p) => p.id === i.gift_plan_id)?.name ?? i.gift_plan_id} · ${i.gift_months} ${i.gift_months === 1 ? "mes" : "meses"}` : "",
                        i.gift_minutes ? `+${i.gift_minutes} min` : ""].filter(Boolean).join(" · ")}`}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-2 text-white/50">
                  {inviteState(i)}
                  {inviteState(i) === "Pendiente" && (
                    <button onClick={() => revoke(i.id)} className="text-red-300 hover:text-red-200">
                      Revocar
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Fold title="💳 Planes, ventas y ajustes"><BillingAdmin isOwner={isOwner} /></Fold>
      <Fold title="💻 Clipeo para PC y Mac (códigos)"><DesktopAdmin isOwner={isOwner} /></Fold>
      <Fold title={`🛒 Pedidos de la tienda${stats?.pending_orders ? ` (${stats.pending_orders} pendientes)` : ""}`} open={!!stats?.pending_orders}><OrdersAdmin /></Fold>
      <Fold title="🛍️ Tienda"><StoreAdmin isOwner={isOwner} /></Fold>
      <Fold title="🎵 Música y sonidos de Clipeo"><SharedMusicAdmin isOwner={isOwner} /></Fold>
      <Fold title="👥 Usuarios">
      <Card className="">
        <h2 className="mb-3 text-lg font-semibold">Usuarios</h2>
        <ul className="divide-y divide-white/5">
          {users.map((u) => {
            const locked = u.role === "owner" || u.id === user.id || (u.role === "admin" && !isOwner);
            return (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate">{u.email}</p>
                  <p className="text-xs text-white/40">
                    {ROLE_LABEL[u.role]} · {u.is_active ? "Activo" : "Pausado"}
                    {u.totp_enabled && " · 2FA"} · último acceso {u.last_login_at ? fmt(u.last_login_at) : "nunca"}
                  </p>
                </div>
                {!locked && (
                  <div className="flex gap-2">
                    {isOwner && (
                      <select
                        className="rounded-xl border border-white/10 bg-black/30 px-2 py-2"
                        value={u.role}
                        onChange={(e) => updateUser(u.id, { role: e.target.value as Role })}
                      >
                        <option value="user">Usuario</option>
                        <option value="admin">Admin</option>
                      </select>
                    )}
                    <Button
                      variant={u.is_active ? "danger" : "ghost"}
                      className="!min-h-9 !px-3 text-xs"
                      onClick={() => updateUser(u.id, { is_active: !u.is_active })}
                    >
                      {u.is_active ? "Quitar acceso" : "Reactivar"}
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      </Fold>
      {stats && stats.ai_usage_30d.length > 0 && (
        <Fold title="🤖 Uso de IA (30 días)">
          <Card>
            <ul className="space-y-2 text-sm">
              {stats.ai_usage_30d.map((u) => (
                <li key={u.provider + u.model} className="flex flex-wrap justify-between gap-2">
                  <span>{u.model} <span className="text-white/40">· {u.calls} llamadas</span></span>
                  <span className="text-white/60">
                    {(u.input_tokens / 1000).toFixed(1)}k entrada ({(u.cached_tokens / 1000).toFixed(1)}k de caché) ·{" "}
                    {(u.output_tokens / 1000).toFixed(1)}k salida
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-white/40">Multiplica por el precio por millón de tokens de tu proveedor para estimar el costo.</p>
          </Card>
        </Fold>
      )}
      <Fold title="🕑 Actividad reciente">
      <Card>
        <h2 className="mb-3 text-lg font-semibold">Actividad reciente</h2>
        <ul className="space-y-2 text-xs">
          {activity.map((a) => (
            <li key={a.id} className="text-white/60">
              <div className="flex justify-between gap-3">
                <span className="min-w-0 truncate">
                  <b className={a.action === "job_failed" ? "text-rose-300" : "text-white/80"}>
                    {a.action === "job_failed" ? `❌ Proyecto falló${a.detail?.kind === "auto" ? " (edición automática)" : ""}` : a.action}
                  </b>{" "}
                  {a.user_id ? emailById[a.user_id] ?? "" : ""}
                </span>
                <span className="shrink-0">{fmt(a.created_at)}</span>
              </div>
              {a.action === "job_failed" && (
                <p className="mt-1 break-words rounded-lg bg-rose-500/10 px-2 py-1 font-mono text-[11px] text-rose-200/90">
                  {String(a.detail?.stage ?? "")} · {String(a.detail?.code ?? "")} · {String(a.detail?.error ?? "")}
                </p>
              )}
            </li>
          ))}
        </ul>
      </Card>
      </Fold>
    </Shell>
  );
}
