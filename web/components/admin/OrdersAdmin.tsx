"use client";

import { useEffect, useState } from "react";

import { Card } from "@/components/ui";
import { api } from "@/lib/api";

type Row = { id: string; email: string; product_name: string; price: string; status: string; note: string; created_at: string };
const STATUS: [string, string][] = [["pending", "⏳ Pendiente"], ["paid", "💵 Pagado"], ["delivered", "✅ Entregado"], ["canceled", "✖️ Cancelado"]];

/** Panel → Pedidos: who tapped «Comprar por WhatsApp», to follow each one up. */
export function OrdersAdmin() {
  const [rows, setRows] = useState<Row[]>([]);
  const [filter, setFilter] = useState("pending");
  const load = (f = filter) => api<Row[]>(`/admin/orders${f ? `?status_filter=${f}` : ""}`).then(setRows).catch(() => {});
  useEffect(() => { load(filter); }, [filter]);   // eslint-disable-line react-hooks/exhaustive-deps
  async function update(id: string, patch: Partial<Row>) {
    await api(`/admin/orders/${id}`, { method: "PATCH", json: patch }).catch(() => {});
    load();
  }
  return (
    <Card className="mb-6 space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {[["pending", "Pendientes"], ["paid", "Pagados"], ["delivered", "Entregados"], ["", "Todos"]].map(([k, l]) => (
          <button key={k} type="button" onClick={() => setFilter(k)} aria-pressed={filter === k}
                  className={`rounded-full px-3 py-1.5 text-xs ${filter === k ? "bg-white text-black" : "bg-white/8 text-white/65"}`}>{l}</button>
        ))}
      </div>
      {rows.length === 0 ? <p className="text-sm text-white/50">No hay pedidos aquí.</p> : (
        <ul className="divide-y divide-white/5">
          {rows.map((r) => (
            <li key={r.id} className="space-y-2 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span><b data-no-translate>{r.product_name}</b> {r.price && <span className="text-white/60" data-no-translate>· {r.price}</span>}</span>
                <span className="text-xs text-white/45">{new Date(r.created_at).toLocaleString()}</span>
              </div>
              <p className="text-xs text-white/60" data-no-translate>{r.email}</p>
              <div className="flex flex-wrap gap-1.5">
                {STATUS.map(([k, l]) => (
                  <button key={k} type="button" onClick={() => update(r.id, { status: k })} aria-pressed={r.status === k}
                          className={`rounded-xl px-2.5 py-1.5 text-xs ${r.status === k ? "accent-gradient" : "bg-white/8 text-white/65"}`}>{l}</button>
                ))}
              </div>
              <input className="input-glass !min-h-9 !py-1.5 text-xs" placeholder="Nota (ej.: pagó por transferencia)" defaultValue={r.note}
                     onBlur={(e) => e.target.value !== r.note && update(r.id, { note: e.target.value })} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
