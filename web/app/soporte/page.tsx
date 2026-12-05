"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Icon3D, type IconKind } from "@/components/brand/Icon3D";
import { Brand } from "@/components/brand/LogoMark";
import { DesktopSupport } from "@/components/desktop/DesktopSupport";
import { Shell } from "@/components/Shell";
import { api } from "@/lib/api";
import { LangToggle, useLang } from "@/lib/i18n";
import { desktopBridge, type DesktopBridge } from "@/lib/desktop";
import { useMe } from "@/lib/useMe";
import { waLink } from "@/lib/whatsapp";

export type SiteInfo = {
  whatsapp: string | null; public_signup: boolean; whatsapp_group: string; instagram: string; tiktok: string;
  youtube: string; facebook: string; email: string; hero_video: string;
};

const TOUR = [
  { icon: "projects" as IconKind, title: "Proyectos", text: "Elige «En vivo» o «Video grabado», pega el link y toca «Crear clips». En «Personalizar» cambias duración, formato y encuadre." },
  { icon: "style" as IconKind, title: "Estilo y marca", text: "Elige el estilo de subtítulos y, en «Mi marca», tu logo, marco, música y efecto de sonido. Se guardan para la próxima vez." },
  { icon: "video" as IconKind, title: "Tus clips", text: "Cada clip se puede ver, descargar, editar o borrar. Con «Seleccionar» borras varios a la vez." },
  { icon: "publish" as IconKind, title: "Publicar", text: "Conecta tus redes una vez y publica o programa cada clip. Con el bot de Telegram te llegan solos al teléfono." },
];

export default function SupportPage() {
  const { user } = useMe({ redirect: false });
  const { t } = useLang();
  const [info, setInfo] = useState<SiteInfo | null>(null);
  const [tour, setTour] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [bridge, setBridge] = useState<DesktopBridge | null>(null);
  useEffect(() => {
    const b = desktopBridge();
    setBridge(b);
    // In the PC/Mac app the contact channels come from clipeo.us (the local Clipeo has none).
    const fromSite = b?.siteInfo ? b.siteInfo().then((i) => (i ? (i as SiteInfo) : Promise.reject())) : Promise.reject();
    fromSite.catch(() => api<SiteInfo>("/site/info")).then(setInfo).catch(() => {});
  }, []);

  const channels: { kind: IconKind; name: string; sub: string; href: string | null }[] = [
    { kind: "whatsapp", name: "WhatsApp", sub: "Respuesta más rápida",
      href: info?.whatsapp ? waLink(info.whatsapp, t("Hola, necesito ayuda con Clipeo.")) : null },
    { kind: "instagram", name: "Instagram", sub: "Novedades y tutoriales", href: info?.instagram || null },
    { kind: "tiktok", name: "TikTok", sub: "Ejemplos de clips", href: info?.tiktok || null },
    { kind: "youtube", name: "YouTube", sub: "Tutoriales en video", href: info?.youtube || null },
    { kind: "facebook", name: "Facebook", sub: "Comunidad", href: info?.facebook || null },
    { kind: "email", name: "Correo", sub: info?.email || "Para temas de cuenta y pagos", href: info?.email ? `mailto:${info.email}` : null },
    { kind: "megaphone", name: "Grupo de actualizaciones", sub: "Novedades y avisos oficiales de Clipeo (WhatsApp).", href: info?.whatsapp_group || null },
  ];

  async function copyReport() {
    const lines = [
      "— Clipeo · datos para soporte —",
      user ? `Cuenta: ${user.email}` : "Sin sesión",
      `Página: ${location.href}`,
      `Navegador: ${navigator.userAgent}`,
      `Pantalla: ${screen.width}×${screen.height} · idioma ${navigator.language}`,
      `Fecha: ${new Date().toISOString()}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  }

  const content = (
    <>
      <div className="mb-6 flex items-start gap-4">
        <Icon3D kind="support" size={60} />
        <div>
          <h1 className="text-3xl font-black">Soporte y contacto</h1>
          <p className="mt-1 text-white/60">¿Algo no funciona o tienes una idea? Escríbenos por el canal que prefieras.</p>
        </div>
      </div>

      {bridge ? <DesktopSupport bridge={bridge} /> : (
        <>
          <Link href="/descargar" className="glass mb-4 flex items-center justify-between gap-4 rounded-3xl p-5 transition hover:bg-white/10">
            <div>
              <p className="font-bold">💻 Clipeo para PC y Mac</p>
              <p className="text-sm text-white/55">Descarga la app para Windows y Mac (Intel y Apple M1, M2, M3, M4).</p>
            </div>
            <span className="shrink-0 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black">Descargar</span>
          </Link>

          <div className="glass mb-4 flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5">
            <div>
              <p className="font-bold">📦 Informe para soporte</p>
              <p className="text-sm text-white/55">Copia los datos que necesitamos para ayudarte (tu cuenta, navegador y página). No incluye contraseñas ni videos.</p>
            </div>
            <button onClick={copyReport} className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black">
              {copied ? "Copiado ✓" : "Copiar informe"}
            </button>
          </div>

        </>
      )}

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {channels.map((c) => {
          const inner = (
            <>
              <Icon3D kind={c.kind} size={48} />
              <span className="min-w-0">
                <span className="block font-bold">{c.name}</span>
                <span className="block text-sm text-white/50">{c.href ? c.sub : "Próximamente"}</span>
              </span>
            </>
          );
          return c.href ? (
            <a key={c.name} href={c.href} target="_blank" rel="noopener noreferrer"
               className="group glass flex items-center gap-4 rounded-3xl p-4 transition hover:bg-white/10">{inner}</a>
          ) : (
            <div key={c.name} className="group glass flex items-center gap-4 rounded-3xl p-4 opacity-60">{inner}</div>
          );
        })}
      </div>

      <div className="glass mb-4 flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5">
        <div>
          <p className="font-bold">¿Primera vez en Clipeo?</p>
          <p className="text-sm text-white/55">El recorrido te enseña en un minuto dónde está cada cosa y para qué sirve cada botón.</p>
        </div>
        <button onClick={() => setTour(0)} className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black">▶ Ver el recorrido</button>
      </div>

      <div className="glass rounded-3xl p-5">
        <p className="mb-3 font-bold">Antes de escribir</p>
        <ul className="list-disc space-y-2 pl-5 text-sm text-white/70">
          {bridge && (
            <>
              <li><b className="text-white">El directo dice «se perdió la conexión» o no arranca:</b> actualiza Clipeo (arriba, «Actualizaciones»). Revisa que el directo sea público y que esté en vivo; si es un video ya terminado, úsalo en «Video grabado».</li>
              <li><b className="text-white">YouTube pide «confirmar que no eres un robot»:</b> es YouTube frenando muchas descargas seguidas desde tu internet. Espera unos minutos o descarga el video y súbelo como archivo.</li>
              <li><b className="text-white">Poco espacio en el disco:</b> borra proyectos viejos en Proyectos, o mueve tus clips de la carpeta Videos › Clipeo a otro disco.</li>
            </>
          )}
          {!bridge && (
            <>
              <li><b className="text-white">YouTube u otra plataforma bloquea la descarga:</b> descarga el video y súbelo como archivo en «Video grabado → Subir archivo».</li>
              <li><b className="text-white">El directo no conecta:</b> revisa que el link sea del canal y que el directo sea público. Puedes empezar antes de que arranque: Clipeo espera.</li>
              <li><b className="text-white">Me quedé sin minutos:</b> mira tu saldo en <Link href="/planes" className="text-amber-300 underline">Plan</Link> y escríbenos por WhatsApp para recargar.</li>
              <li><b className="text-white">No me llegan los clips a Telegram:</b> revisa <Link href="/publicar#telegram" className="text-amber-300 underline">Publicar → Telegram</Link> y que le hayas dado «Iniciar» al bot.</li>
            </>
          )}
        </ul>
      </div>

      {tour !== null && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur" onClick={() => setTour(null)}>
          <div className="glass w-full max-w-md rounded-3xl p-6 text-center" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <div className="mb-4 flex justify-center"><Icon3D kind={TOUR[tour].icon} size={72} /></div>
            <p className="mb-1 text-xs text-white/40">{tour + 1} / {TOUR.length}</p>
            <h2 className="mb-2 text-xl font-bold">{TOUR[tour].title}</h2>
            <p className="mb-6 text-sm text-white/70">{TOUR[tour].text}</p>
            <div className="flex justify-between gap-2">
              <button className="rounded-full px-4 py-2 text-sm text-white/60" onClick={() => setTour(tour > 0 ? tour - 1 : null)}>
                {tour > 0 ? "Atrás" : "Cerrar"}
              </button>
              <button className="rounded-full bg-white px-5 py-2 text-sm font-bold text-black"
                      onClick={() => setTour(tour + 1 < TOUR.length ? tour + 1 : null)}>
                {tour + 1 < TOUR.length ? "Siguiente" : "¡Listo!"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (user) return <Shell user={user} wide>{content}</Shell>;
  return (
    <div className="mx-auto max-w-6xl px-4 pb-12 pt-[max(1rem,env(safe-area-inset-top))]">
      <header className="mb-6 flex items-center justify-between">
        <Link href="/"><Brand /></Link>
        <div className="flex items-center gap-2"><LangToggle /><Link href="/login" className="rounded-xl bg-white/10 px-4 py-2 text-sm">Entrar</Link></div>
      </header>
      {content}
    </div>
  );
}
