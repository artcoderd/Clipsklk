"use client";

import { useEffect, useState } from "react";

import { Button, Card, ErrorText } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";

type Product = { id: string; name: string; detail: string; price: string; icon: string; active: boolean };
const input = "w-full rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-sm";

/** Panel → Tienda: what's on sale, with its price (bought by WhatsApp). */
export function StoreAdmin({ isOwner }: { isOwner: boolean }) {
  const [items, setItems] = useState<Product[] | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    api<{ products: Product[] }>("/admin/store").then((r) => setItems(r.products)).catch((e) => setError(errorMessage(e)));
  }, []);
  if (!items) return error ? <Card className="mb-6"><ErrorText>{error}</ErrorText></Card> : null;

  const set = (i: number, patch: Partial<Product>) => { setSaved(false); setItems(items.map((p, j) => (j === i ? { ...p, ...patch } : p))); };
  async function save() {
    setError("");
    try {
      const r = await api<{ products: Product[] }>("/admin/store", { method: "PUT", json: { products: items } });
      setItems(r.products);
      setSaved(true);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <Card className="mb-6 space-y-4">
      <div>
        <h2 className="text-lg font-semibold">🛍️ Tienda</h2>
        <p className="text-xs text-white/50">Pon el precio de cada producto (por ejemplo «US$15»). Si lo dejas vacío, sale «Consulta el precio». Los clientes compran por tu WhatsApp.</p>
      </div>
      <ul className="space-y-3">
        {items.map((p, i) => (
          <li key={i} className={`rounded-2xl bg-black/25 p-3 ${p.active ? "" : "opacity-50"}`}>
            <div className="grid gap-2 sm:grid-cols-[4rem_1fr_1fr_8rem]">
              <input className={`${input} text-center text-xl`} value={p.icon} disabled={!isOwner} aria-label="Icono"
                     onChange={(e) => set(i, { icon: e.target.value })} />
              <input className={input} value={p.name} disabled={!isOwner} placeholder="Nombre" aria-label="Nombre"
                     onChange={(e) => set(i, { name: e.target.value })} />
              <input className={input} value={p.detail} disabled={!isOwner} placeholder="Qué incluye" aria-label="Qué incluye"
                     onChange={(e) => set(i, { detail: e.target.value })} />
              <input className={`${input} font-bold`} value={p.price} disabled={!isOwner} placeholder="Precio" aria-label="Precio"
                     onChange={(e) => set(i, { price: e.target.value })} />
            </div>
            {isOwner && (
              <div className="mt-2 flex gap-3 text-xs">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={p.active} onChange={(e) => set(i, { active: e.target.checked })} className="h-4 w-4 accent-fuchsia-500" />
                  Visible en la tienda
                </label>
                <button type="button" onClick={() => { setSaved(false); setItems(items.filter((_, j) => j !== i)); }}
                        className="ml-auto text-red-300 hover:text-red-200">Quitar</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {isOwner && (
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => { setSaved(false); setItems([...items, { id: "", name: "", detail: "", price: "", icon: "🛍️", active: true }]); }}>
            ＋ Añadir producto
          </Button>
          <Button onClick={save}>{saved ? "Guardado ✓" : "Guardar tienda"}</Button>
        </div>
      )}
      {error && <ErrorText>{error}</ErrorText>}
    </Card>
  );
}
