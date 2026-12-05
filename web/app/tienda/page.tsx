"use client";

import { useEffect, useState } from "react";

import { Icon3D } from "@/components/brand/Icon3D";
import { Loading, Shell } from "@/components/Shell";
import { api } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { useLocalPrices } from "@/lib/currency";
import { useMe } from "@/lib/useMe";
import { WhatsAppIcon, waLink } from "@/lib/whatsapp";

export type Product = { id: string; name: string; detail: string; price: string; icon: string; active: boolean };

const GLOW = ["from-fuchsia-500/25", "from-sky-500/25", "from-amber-500/25", "from-emerald-500/25", "from-rose-500/25", "from-violet-500/25"];

export default function StorePage() {
  const { user, loading } = useMe();
  const { t } = useLang();
  const local = useLocalPrices();
  const [data, setData] = useState<{ whatsapp: string | null; products: Product[] } | null>(null);
  useEffect(() => {
    if (user) api<{ whatsapp: string | null; products: Product[] }>("/site/store").then(setData).catch(() => setData({ whatsapp: null, products: [] }));
  }, [user]);
  if (loading || !user) return <Loading />;

  return (
    <Shell user={user} wide>
      <div className="mb-6 flex items-start gap-4">
        <Icon3D kind="store" size={60} />
        <div>
          <h1 className="text-3xl font-black">Tienda</h1>
          <p className="mt-1 max-w-2xl text-white/60">Herramientas premium para crear mejor contenido. Toca «Comprar» y te atendemos por WhatsApp.</p>
        </div>
      </div>

      {!data ? (
        <p className="text-white/50">Cargando…</p>
      ) : data.products.length === 0 ? (
        <p className="glass rounded-3xl p-6 text-white/60">Pronto habrá productos aquí.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.products.map((p, i) => (
            <article key={p.id} className={`glass flex flex-col rounded-3xl bg-gradient-to-br ${GLOW[i % GLOW.length]} to-transparent p-6`}>
              <div className="mb-4 flex items-center gap-4">
                <span className="grid h-16 w-16 shrink-0 place-items-center rounded-[30%] bg-white/10 text-3xl shadow-[inset_0_2px_3px_rgb(255_255_255/.35),0_10px_18px_-6px_rgb(0_0_0/.55)]">{p.icon}</span>
                <div className="min-w-0">
                  <h2 className="text-xl font-black" data-no-translate>{p.name}</h2>
                  <p className="text-sm text-white/65">{p.detail}</p>
                </div>
              </div>
              <p className="mb-5 text-3xl font-black">
                {p.price ? <span data-no-translate>{p.price}</span> : <span className="text-lg font-semibold text-white/60">Consulta el precio</span>}
                {p.price && local(p.price) && <span className="block text-sm font-medium text-white/55" data-no-translate>{local(p.price)}</span>}
              </p>
              {data.whatsapp ? (
                <a href={waLink(data.whatsapp, `${t("Hola, quiero comprar en la tienda de Clipeo:")} ${p.name} — ${p.detail}${p.price ? ` (${p.price})` : ""}`)}
                   target="_blank" rel="noopener noreferrer"
                   onClick={() => { fetch("/api/site/store/orders", { method: "POST", keepalive: true, credentials: "same-origin",
                                                                       headers: { "content-type": "application/json" }, body: JSON.stringify({ product_id: p.id }) }).catch(() => {}); }}
                   className="mt-auto flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-br from-green-400 to-green-600 font-bold text-white shadow-lg shadow-green-500/25 transition active:scale-[0.97]">
                  <WhatsAppIcon /> Comprar por WhatsApp
                </a>
              ) : (
                <p className="mt-auto text-sm text-white/50">Escríbenos desde la página de Soporte para comprar.</p>
              )}
            </article>
          ))}
        </div>
      )}
      <p className="mt-6 text-xs text-white/40">
        Los pagos y la entrega se acuerdan por WhatsApp. Las marcas pertenecen a sus dueños; Clipeo no tiene relación oficial con ellas.
      </p>
    </Shell>
  );
}
