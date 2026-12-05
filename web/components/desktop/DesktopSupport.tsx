"use client";

import { useEffect, useState } from "react";

import type { DesktopBridge, Diagnosis, UpdateState } from "@/lib/desktop";

const gb = (n: number) => `${(n / 1e9).toFixed(1)} GB`;

/** Soporte inside Clipeo para PC y Mac: support report, performance check and updates. */
export function DesktopSupport({ bridge }: { bridge: DesktopBridge }) {
  const [version, setVersion] = useState("");
  const [up, setUp] = useState<UpdateState | null>(null);
  const [report, setReport] = useState<"idle" | "busy" | string>("idle");
  const [diag, setDiag] = useState<Diagnosis | null>(null);
  const [diagBusy, setDiagBusy] = useState(false);

  useEffect(() => {
    bridge.info().then((i) => i && setVersion(i.version)).catch(() => {});
    bridge.updateState().then((s) => s && setUp(s)).catch(() => {});
    return bridge.onUpdate(setUp);
  }, [bridge]);

  async function makeReport() {
    setReport("busy");
    try {
      const r = await bridge.supportReport();
      setReport(r ? r.file : "idle");
    } catch {
      setReport("idle");
    }
  }

  async function runDiag() {
    setDiagBusy(true);
    try { setDiag(await bridge.diagnose()); } finally { setDiagBusy(false); }
  }

  const st = up?.status ?? "idle";
  const updateText =
    st === "checking" ? "Buscando…"
      : st === "none" ? `Tienes Clipeo ${version}. Tienes la versión más nueva.`
      : st === "available" ? `Hay una versión nueva: ${up?.latest}${up?.size ? ` (${Math.round(up.size / 1e6)} MB)` : ""}. Se instala sola, sin reinstalar nada; tus videos y tu código se mantienen.`
      : st === "downloading" ? `Descargando Clipeo ${up?.latest}… ${up?.progress ?? 0} %`
      : st === "ready" ? `Clipeo ${up?.latest} está listo. Se instala al reiniciar.`
      : st === "error" ? "No pudimos buscar actualizaciones. Revisa tu conexión."
      : `Tienes Clipeo ${version}.`;
  const updateButton =
    st === "available" ? "Actualizar ahora" : st === "ready" ? "Reiniciar y actualizar" : "Buscar actualizaciones";

  return (
    <>
      <div className="glass mb-4 flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5">
        <div className="min-w-0 flex-1">
          <p className="font-bold">📦 Informe para soporte</p>
          <p className="text-sm text-white/55">Junta en un archivo lo que necesitamos para ayudarte: los registros y los datos de tu computadora. No incluye tus claves ni tus videos.</p>
          {report !== "idle" && report !== "busy" && (
            <p className="mt-2 text-sm text-emerald-300">✓ Guardado en Descargas: <b>{report}</b>. Envíanoslo por WhatsApp.</p>
          )}
        </div>
        <button onClick={makeReport} disabled={report === "busy"} className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black disabled:opacity-60">
          {report === "busy" ? "Creando…" : "Crear informe"}
        </button>
      </div>

      <div className="glass mb-4 rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="font-bold">🩺 Diagnosticar rendimiento</p>
            <p className="text-sm text-white/55">Revisa la memoria, el procesador, la tarjeta de video y el disco, y te dice qué mejorar para que Clipeo vaya más rápido.</p>
          </div>
          <button onClick={runDiag} disabled={diagBusy} className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black disabled:opacity-60">
            {diagBusy ? "Revisando…" : "Diagnosticar rendimiento"}
          </button>
        </div>
        {diag && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Memoria", `${gb(diag.memory.total)}`, `libre ${gb(diag.memory.free)}`],
              ["Procesador", `${diag.cpu.cores} núcleos`, diag.cpu.model],
              ["Disco", diag.disk ? `${gb(diag.disk.free)} libres` : "—", diag.disk ? `de ${gb(diag.disk.total)}` : ""],
              ["Tarjeta de video", diag.gpu || "—", diag.system],
            ].map(([k, v, s]) => (
              <div key={k} className="rounded-2xl bg-white/5 p-3">
                <p className="text-xs text-white/45">{k}</p>
                <p className="truncate font-bold" title={v}>{v}</p>
                <p className="truncate text-xs text-white/45" title={s}>{s}</p>
              </div>
            ))}
            <ul className="space-y-1 rounded-2xl bg-white/5 p-3 text-sm text-white/75 sm:col-span-2 lg:col-span-4">
              {diag.tips.map((t) => <li key={t}>• {t}</li>)}
            </ul>
          </div>
        )}
      </div>

      <div className="glass mb-4 rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="font-bold">Actualizaciones</p>
            <p className="text-sm text-white/55">{updateText}</p>
          </div>
          {st !== "downloading" && st !== "checking" && (
            <button onClick={() => (st === "available" || st === "ready" ? bridge.update() : bridge.checkUpdate().then((s) => s && setUp(s)))}
                    className={`rounded-full px-5 py-2.5 text-sm font-bold ${st === "available" || st === "ready" ? "bg-gradient-to-r from-fuchsia-500 to-orange-500" : "border border-white/15 bg-white/5 hover:bg-white/10"}`}>
              {updateButton}
            </button>
          )}
        </div>
        {st === "downloading" && (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-fuchsia-500 to-orange-500 transition-[width]" style={{ width: `${up?.progress ?? 0}%` }} />
          </div>
        )}
      </div>
    </>
  );
}
