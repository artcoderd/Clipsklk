"use client";

import { Icon3D } from "@/components/brand/Icon3D";
import { Loading, Shell } from "@/components/Shell";
import { useMe } from "@/lib/useMe";

type Platform = { name: string; pays: string; how: string; note?: string; url: string; color: string };

// Links: official sites where confirmed; otherwise a search (the owner can send the exact link).
const PLATFORMS: Platform[] = [
  { name: "Content Rewards (Whop)", color: "from-orange-500/25",
    pays: "Las marcas pagan por cada 1.000 vistas (lo más común ronda $1), por publicación o un fijo por ciclo. Cada campaña tiene tope por clip y presupuesto.",
    how: "Los pagos los procesa Whop.",
    note: "Es el mercado de clipping más grande. Sin mínimo de seguidores; la marca aprueba cada clip.",
    url: "https://contentrewards.com" },
  { name: "Vyro (de MrBeast)", color: "from-sky-500/25",
    pays: "Pago por cada 1.000 vistas verificadas, con la tarifa y el presupuesto que fija cada campaña.",
    how: "Billetera dentro de Vyro.",
    note: "Conectas tus cuentas de TikTok, Reels, Shorts o X para que cuente las vistas solo.",
    url: "https://www.google.com/search?q=Vyro+MrBeast+clipping" },
  { name: "Clipping.net", color: "from-emerald-500/25",
    pays: "Cada campaña paga entre unos $10 y $300 por cada 100.000 vistas. Muchas piden un mínimo de vistas por clip.",
    how: "PayPal o cripto (USDC/USDT), según la campaña. Se paga al cerrar cada ciclo.",
    note: "Los clips deben seguir públicos hasta que te paguen.",
    url: "https://clipping.net" },
  { name: "Promote.fun", color: "from-violet-500/25",
    pays: "Entre $0,50 y $3 por cada 1.000 vistas, según la campaña.",
    how: "Solo en cripto: USDC en la red Solana.",
    note: "Tablero abierto: cualquier persona puede unirse a las campañas.",
    url: "https://promote.fun" },
  { name: "Shoot", color: "from-pink-500/25",
    pays: "Pago por vistas a la tarifa de cada campaña, más premios por llegar a metas de vistas.",
    how: "Banco (Wise) o USDT. Retiro desde $10; cobra 7 % al retirar.",
    note: "Mayores de 13 años y una verificación de identidad. Sin mínimo de seguidores.",
    url: "https://www.google.com/search?q=Shoot+clipping+app+paid+per+view" },
  { name: "Elev8or", color: "from-amber-500/25",
    pays: "Entre $0,50 y $1 por cada 1.000 vistas.",
    how: "Billetera de Elev8or; retiro desde $5.",
    note: "Clips de 15 a 60 segundos en TikTok, Reels o Shorts. La marca aprueba cada clip.",
    url: "https://www.elev8or.io" },
];

export default function EarnPage() {
  const { user, loading } = useMe();
  if (loading || !user) return <Loading />;
  return (
    <Shell user={user} wide>
      <div className="mb-6 flex items-start gap-4">
        <Icon3D kind="money" size={60} />
        <div>
          <h1 className="text-3xl font-black">Gana dinero clipeando</h1>
          <p className="mt-1 max-w-3xl text-white/60">
            Plataformas donde marcas y creadores pagan por subir clips de su contenido a tus redes. Haz los clips con Clipeo y cobra por las vistas.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PLATFORMS.map((p) => (
          <article key={p.name} className={`glass flex flex-col rounded-3xl bg-gradient-to-br ${p.color} to-transparent p-6`}>
            <h2 className="mb-3 text-lg font-bold" data-no-translate>{p.name}</h2>
            <p className="mb-2 text-sm text-white/85"><b>Qué paga:</b> {p.pays}</p>
            <p className="mb-2 text-sm text-white/85"><b>Cómo cobras:</b> {p.how}</p>
            {p.note && <p className="mb-4 text-xs text-white/50">{p.note}</p>}
            <a href={p.url} target="_blank" rel="noopener noreferrer"
               className="mt-auto inline-flex w-fit items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-bold text-black transition hover:scale-[1.03]">
              Ir a <span data-no-translate>{p.name.replace(/ \(.*\)$/, "")}</span> ↗
            </a>
          </article>
        ))}
      </div>

      <section className="glass mt-6 rounded-3xl p-6">
        <h2 className="mb-3 text-lg font-bold">Cómo empezar en 4 pasos</h2>
        <ol className="grid gap-3 text-sm text-white/75 sm:grid-cols-4">
          {["Únete a una campaña en una de estas plataformas y descarga su video.",
            "Súbelo a Clipeo (o pega el link) y elige el formato 9:16 con subtítulos.",
            "Publica los mejores clips en TikTok, Reels o Shorts, como pida la campaña.",
            "Registra tus publicaciones en la plataforma y cobra por las vistas."].map((s, i) => (
            <li key={i} className="rounded-2xl bg-black/25 p-4">
              <span className="mb-2 block text-2xl font-black text-fuchsia-300">{i + 1}</span>{s}
            </li>
          ))}
        </ol>
      </section>

      <p className="mt-6 text-xs text-white/40">
        Clipeo no tiene ninguna relación con estas plataformas: no las respalda ni responde por sus pagos. Las tarifas cambian en cada campaña; revisa sus condiciones antes de empezar. Datos revisados el 19 de noviembre de 2026.
      </p>
    </Shell>
  );
}
