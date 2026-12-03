"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Brand } from "@/components/brand/LogoMark";
import { Shell } from "@/components/Shell";
import { LangToggle } from "@/lib/i18n";
import { useMe } from "@/lib/useMe";
import { DESKTOP_FILES as FILES, desktopUrl, type DesktopOS } from "@/lib/desktop";

type OS = DesktopOS | "other";

function detect(): OS {
  const ua = navigator.userAgent;
  if (/Macintosh|Mac OS X/.test(ua) && !/iPhone|iPad/.test(ua)) {
    // Browsers report "Intel" on every Mac; the GPU name tells Apple chips apart.
    try {
      const gl = document.createElement("canvas").getContext("webgl");
      const ext = gl?.getExtension("WEBGL_debug_renderer_info");
      const gpu = ext ? String(gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
      if (/Intel|AMD|Radeon|NVIDIA/i.test(gpu) && !/Apple/i.test(gpu)) return "macintel";
    } catch {}
    return "mac";
  }
  if (/Windows/.test(ua)) return "win";
  return "other";
}

export default function DownloadPage() {
  const { user } = useMe({ redirect: false });
  const [os, setOs] = useState<OS>("other");
  const [inApp, setInApp] = useState(false);
  useEffect(() => {
    setOs(detect());
    setInApp(typeof window !== "undefined" && "clipeoDesktop" in window);
  }, []);
  const main = os === "other" ? null : FILES[os];

  const content = (
    <>
      <section className="glass mb-5 overflow-hidden rounded-3xl p-6 text-center sm:p-10">
        <p className="mb-3 text-5xl">💻</p>
        <h1 className="text-3xl font-black sm:text-4xl">Clipeo para PC y Mac</h1>
        <p className="mx-auto mt-2 max-w-xl text-white/65">
          Clipeo completo en tu computadora: sin minutos ni créditos, y tus videos y clips se guardan y se procesan
          en tu propio equipo. Se activa con el código que recibes al comprarlo.
        </p>
        {inApp ? (
          <p className="mt-6 rounded-2xl bg-emerald-500/15 p-3 text-sm text-emerald-200">✅ Ya estás usando la app de Clipeo. Te avisamos solos cuando haya una versión nueva.</p>
        ) : main ? (
          <div className="mt-6">
            <a href={desktopUrl(os as DesktopOS)} className="accent-gradient inline-flex min-h-14 items-center gap-2 rounded-2xl px-7 text-lg font-bold">
              ⬇️ Descargar para {main.name}
            </a>
            <p className="mt-2 text-xs text-white/45">{main.sub} · necesitas un <Link href="/planes#pc" className="underline">código de activación</Link></p>
          </div>
        ) : (
          <p className="mt-6 text-sm text-white/55">Abre esta página en tu computadora para descargar la app. En el teléfono usa Clipeo desde el navegador.</p>
        )}
      </section>

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        {(Object.keys(FILES) as (keyof typeof FILES)[]).map((k) => (
          <a key={k} href={desktopUrl(k)}
             className={`glass block rounded-3xl p-5 transition hover:bg-white/10 ${os === k ? "ring-2 ring-fuchsia-400" : ""}`}>
            <p className="text-lg font-bold">{FILES[k].icon} {FILES[k].name}</p>
            <p className="mt-1 text-sm text-white/55">{FILES[k].sub}</p>
            {k !== "win" && <p className="mt-1 text-xs text-white/35">¿Cuál tengo? Menú  → Acerca de esta Mac → «Chip» o «Procesador».</p>}
            <p className="mt-3 text-sm font-semibold text-fuchsia-300">Descargar →</p>
          </a>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="glass rounded-3xl p-5">
          <p className="mb-3 font-bold">🍎 Instalar en Mac</p>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-white/70">
            <li>Abre el archivo <b className="text-white">.dmg</b> que descargaste y arrastra <b className="text-white">Clipeo</b> a la carpeta <b className="text-white">Aplicaciones</b>.</li>
            <li>Ábrela desde Aplicaciones o Launchpad y escribe tu <b className="text-white">código de activación</b>.</li>
            <li>Si la primera vez dice que <i>no se puede verificar el desarrollador</i>: ve a <b className="text-white">Ajustes del Sistema → Privacidad y seguridad</b> y toca <b className="text-white">«Abrir igualmente»</b>. Solo se hace una vez.</li>
          </ol>
        </div>
        <div className="glass rounded-3xl p-5">
          <p className="mb-3 font-bold">🪟 Instalar en Windows</p>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-white/70">
            <li>Abre <b className="text-white">Clipeo-Windows.exe</b>. Se instala solo y crea un acceso directo en el escritorio.</li>
            <li>Si aparece <i>«Windows protegió su PC»</i>: toca <b className="text-white">«Más información»</b> y luego <b className="text-white">«Ejecutar de todas formas»</b>.</li>
            <li>Escribe tu <b className="text-white">código de activación</b> (CLIP-XXXX-XXXX-XXXX).</li>
          </ol>
        </div>
      </div>
      <p className="mt-5 text-center text-xs text-white/40">
        La primera vez descarga el modelo de subtítulos (unos minutos, solo una vez). Tus videos quedan en la carpeta
        <b> Videos/Clipeo</b>. La app se avisa sola cuando hay una versión nueva. ¿Problemas? Escríbenos en <Link href="/soporte" className="underline">Soporte</Link>.
      </p>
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
