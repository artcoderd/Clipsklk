"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";

import { api, type User } from "@/lib/api";
import { LangToggle } from "@/lib/i18n";
import { Icon3D, type IconKind } from "./brand/Icon3D";
import { Brand } from "./brand/LogoMark";

const NAV: [string, string, IconKind][] = [
  ["/", "Proyectos", "projects"],
  ["/auto", "Editor", "magic"],
  ["/reaccion", "Reacción", "camera"],
  ["/publicar", "Publicar", "publish"],
  ["/planes", "Planes", "plan"],
  ["/tienda", "Tienda", "store"],
  ["/soporte", "Soporte", "support"],
];

// Clipeo para PC y Mac: no plans, store, publishing or panel; clips are uploaded by hand.
const LOCAL_NAV = new Set(["/", "/auto", "/reaccion", "/soporte"]);
// Reacción (camera + clip) is part of the PC/Mac app only.
const APP_ONLY = new Set(["/reaccion"]);

export function Shell({ user, children, wide = false }: { user: User | null; children: ReactNode; wide?: boolean }) {
  const router = useRouter();
  const path = usePathname();
  async function logout() {
    await api("/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
  }
  const local = !!user?.local;
  const nav = local ? NAV.filter(([href]) => LOCAL_NAV.has(href)) : NAV.filter(([href]) => !APP_ONLY.has(href));
  return (
    <div className={`mx-auto min-h-dvh ${wide ? "max-w-6xl" : "max-w-3xl"} px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]`}>
      <header className="mb-5 flex items-center justify-between gap-3">
        <Link href="/" aria-label="Inicio">
          <Brand />
        </Link>
        <nav className="flex items-center gap-2 text-sm">
          <LangToggle />
          {user && !local && (user.role === "owner" || user.role === "admin") && (
            <Link href="/admin" className="rounded-xl bg-white/8 px-3 py-2 hover:bg-white/12">
              Panel
            </Link>
          )}
          {user && (
            <Link href="/cuenta" aria-label="Mi cuenta" title="Mi cuenta"
                  className={`grid h-10 w-10 place-items-center rounded-xl ${path.startsWith("/cuenta") ? "bg-white/15" : "bg-white/8 hover:bg-white/12"}`}>👤</Link>
          )}
          {user && !local && (
            <button onClick={logout} className="rounded-xl px-2 py-2 text-white/60 hover:text-white">
              Salir
            </button>
          )}
        </nav>
      </header>
      {user && (
        <nav className={`mb-6 grid ${local ? "grid-cols-4" : "grid-cols-6"} gap-0.5 text-[10.5px] sm:flex sm:flex-wrap sm:gap-2 sm:text-sm`} aria-label="Secciones">
          {nav.map(([href, label, icon]) => {
            const active = href === "/" ? path === "/" : path.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                    className={`group flex min-w-0 flex-col items-center gap-1 rounded-2xl border px-1 py-2 text-center transition sm:flex-row sm:gap-2 sm:px-3 ${active ? "border-white/20 bg-white/12 text-white" : "border-transparent text-white/60 hover:bg-white/8 hover:text-white"}`}>
                <Icon3D kind={icon} size={26} />
                <span className="w-full truncate sm:w-auto">{label}</span>
              </Link>
            );
          })}
        </nav>
      )}
      {children}
    </div>
  );
}

export function Loading() {
  return <div className="grid min-h-dvh place-items-center text-white/50">Cargando…</div>;
}
