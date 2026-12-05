import Link from "next/link";

import { DESKTOP_FILES, desktopUrl, type DesktopOS, type DesktopOffer } from "@/lib/desktop";

/** «Clipeo para PC y Mac» on the plans pages: one payment, activated with a code. */
export function DesktopOfferCard({ offer, buy, className = "" }: {
  offer: DesktopOffer; buy: React.ReactNode; className?: string;
}) {
  return (
    <article id="pc" className={`glass scroll-mt-24 rounded-3xl p-6 ring-1 ring-sky-400/30 ${className}`}>
      <div className="grid gap-5 md:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-sky-300">Pago único · sin mensualidad</p>
          <h3 className="mt-1 text-2xl font-black">💻 Clipeo para PC y Mac</h3>
          <p className="my-2 text-3xl font-black">{offer.price_label}</p>
          <ul className="space-y-1.5 text-sm text-white/75">
            <li>♾️ Sin minutos ni créditos: úsalo todo lo que quieras</li>
            <li>🔒 Todo se guarda y se procesa en <b className="text-white">tu computadora</b>: tus videos no salen de ella</li>
            <li>✂️ Clips, editor automático, subtítulos Flow, marcos, música y directos</li>
            <li>🤖 IA y 🎙️ Voz IA con tu propia clave (opcional; sin clave elige los momentos solo)</li>
            <li>🔑 Se activa con un código · sirve en {offer.devices} {offer.devices === 1 ? "computadora" : "computadoras"}</li>
          </ul>
          <div className="mt-4">{buy}</div>
          <p className="mt-2 text-xs text-white/45">Al pagar te enviamos tu código de activación. La web con los planes de arriba sigue igual.</p>
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold text-white/70">Descargar</p>
          {(Object.keys(DESKTOP_FILES) as DesktopOS[]).map((k) => (
            <a key={k} href={desktopUrl(k)} className="flex items-center justify-between rounded-2xl bg-white/5 px-4 py-3 text-sm hover:bg-white/10">
              <span><b>{DESKTOP_FILES[k].icon} {DESKTOP_FILES[k].name}</b><span className="block text-xs text-white/45">{DESKTOP_FILES[k].sub}</span></span>
              <span className="text-fuchsia-300">⬇️</span>
            </a>
          ))}
          <Link href="/descargar" className="block text-center text-xs text-white/50 underline">Cómo instalar</Link>
        </div>
      </div>
    </article>
  );
}
