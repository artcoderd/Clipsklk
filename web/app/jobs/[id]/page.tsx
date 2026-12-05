"use client";

import { useLibrary } from "@/lib/useLibrary";
import { AutoAdjust } from "@/components/AutoAdjust";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { Icon3D } from "@/components/brand/Icon3D";
import { ClipCard } from "@/components/ClipCard";
import { ClipEditor } from "@/components/ClipEditor";
import { PublishSheet } from "@/components/PublishSheet";
import { BatchPublishSheet } from "@/components/BatchPublishSheet";
import { jobTitle } from "@/components/JobCard";
import { Loading, Shell } from "@/components/Shell";
import { Button, Card, ErrorText, ProgressBar } from "@/components/ui";
import {
  api, errorMessage, JOB_ERRORS, PLATFORM_LABELS, STAGE_LABELS,
  type Clip, type Job, type JobEvent, type Person,
} from "@/lib/api";
import { useSocial } from "@/lib/useSocial";
import { useLang } from "@/lib/i18n";
import { useMe } from "@/lib/useMe";

const FINAL = new Set(["done", "failed", "canceled"]);

function byScore(a: Clip, b: Clip) {
  return b.score - a.score || a.index - b.index;
}

export default function JobPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useMe();
  const social = useSocial(!!user);
  const [publishing, setPublishing] = useState<Clip | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const library = useLibrary(true, true);
  const [clips, setClips] = useState<Clip[]>([]);
  const [missing, setMissing] = useState(false);
  const [moreCount, setMoreCount] = useState(3);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0); // bump to reconnect after "more clips"
  const [editing, setEditing] = useState<Clip | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [batch, setBatch] = useState(false);
  const [batchDone, setBatchDone] = useState("");
  const [deleting, setDeleting] = useState(false);
  const { t } = useLang();

  async function deleteProject() {
    if (!window.confirm(t("¿Eliminar este proyecto con todos sus clips? Se libera el espacio y no se puede deshacer."))) return;
    try {
      await api(`/jobs/${id}`, { method: "DELETE" });
      location.href = "/";
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function removeClips(ids: string[], all = false) {
    const msg = all ? t("¿Eliminar todos los clips de este proyecto? No se puede deshacer.")
                    : t("¿Eliminar los clips seleccionados? No se puede deshacer.");
    if (!ids.length || !window.confirm(msg)) return;
    setDeleting(true);
    setError("");
    try {
      const r = await api<{ deleted: number; busy: number }>("/clips/delete", { method: "POST", json: { ids } });
      setClips((prev) => prev.filter((c) => !ids.includes(c.id) || c.render_status === "rendering"));
      setSelected(new Set());
      setSelecting(false);
      if (r.busy) setError(t("Algunos clips se están renderizando; bórralos cuando terminen."));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setDeleting(false);
    }
  }
  const [person, setPerson] = useState<number | null>(null);

  // New clips are added; re-rendered ones replace their old version.
  const addClip = useCallback((c: Clip) => {
    setClips((prev) => [...prev.filter((p) => p.id !== c.id), c].sort(byScore));
  }, []);

  // While a clip re-renders, check on it every few seconds.
  const renderingIds = clips.filter((c) => c.render_status === "rendering").map((c) => c.id).join(",");
  useEffect(() => {
    if (!renderingIds) return;
    const t = setInterval(() => {
      renderingIds.split(",").forEach((cid) => api<Clip>(`/clips/${cid}`).then(addClip).catch(() => {}));
    }, 2500);
    return () => clearInterval(t);
  }, [renderingIds, addClip]);

  useEffect(() => {
    if (user && job?.status === "done") api<Person[]>(`/jobs/${id}/people`).then(setPeople).catch(() => {});
  }, [user, id, job?.status]);

  useEffect(() => {
    if (!user) return;
    api<Clip[]>(`/jobs/${id}/clips`).then((cs) => setClips(cs.sort(byScore))).catch(() => {});
    let poll: ReturnType<typeof setInterval> | undefined;
    // Live progress + new clips via Server-Sent Events; polling as a fallback.
    const es = new EventSource(`/api/jobs/${id}/events`);
    es.onmessage = (e) => {
      const ev = JSON.parse(e.data) as JobEvent;
      if (ev.type === "clip") addClip(ev.clip);
      else {
        setJob(ev.job);
        if (FINAL.has(ev.job.status)) {
          es.close();
          api<Clip[]>(`/jobs/${id}/clips`).then((cs) => setClips(cs.sort(byScore))).catch(() => {});
        }
      }
    };
    es.onerror = () => {
      es.close();
      if (poll) return;
      const step = () =>
        Promise.all([api<Job>(`/jobs/${id}`), api<Clip[]>(`/jobs/${id}/clips`)])
          .then(([j, cs]) => {
            setJob(j);
            setClips(cs.sort(byScore));
            if (FINAL.has(j.status)) clearInterval(poll);
          })
          .catch(() => {
            setMissing(true);
            clearInterval(poll);
          });
      step();
      poll = setInterval(step, 3000);
    };
    return () => {
      es.close();
      clearInterval(poll);
    };
  }, [id, user, tick, addClip]);

  async function more() {
    setError("");
    try {
      setJob(await api<Job>(`/jobs/${id}/more`, { method: "POST", json: { count: moreCount, person } }));
      setTick((t) => t + 1);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  if (loading || !user) return <Loading />;
  const busy = job && !FINAL.has(job.status);
  const title = job ? jobTitle(job) : "";

  return (
    <Shell user={user}>
      <Link href="/" className="mb-4 inline-block text-sm text-white/60 hover:text-white">
        ← Volver
      </Link>
      {missing ? (
        <Card>No encontramos este proyecto.</Card>
      ) : !job ? (
        <Card>Conectando…</Card>
      ) : (
        <>
          <Card className="mb-6 space-y-4">
            <div className="relative pr-12">
              {!busy && (
                <button type="button" onClick={deleteProject} title="Eliminar proyecto" aria-label="Eliminar proyecto"
                        className="group absolute right-0 top-0 rounded-xl p-1 transition hover:bg-red-500/15">
                  <Icon3D kind="trash" size={30} />
                </button>
              )}
              <p className="text-xs uppercase tracking-wider text-white/40">
                {job.platform ? PLATFORM_LABELS[job.platform] : "Archivo subido"}
              </p>
              <h1 className="mt-1 break-words text-lg font-semibold">{title}</h1>
              <p className="mt-1 text-sm text-white/50">
                {job.auto_edit ? `🪄 Edición automática de ${job.auto_edit.parts.length} clip${job.auto_edit.parts.length === 1 ? "" : "s"}`
                  : `${job.clip_count} clips · ${job.clip_duration}s cada uno`}
              </p>
            </div>
            {job.status !== "done" && (
              <div className="space-y-2">
                <ProgressBar value={job.progress} />
                <div className="flex justify-between text-sm">
                  <span className={job.status === "failed" ? "text-red-300" : "text-white/80"}>
                    {STAGE_LABELS[job.stage] ?? job.stage}
                  </span>
                  <span className="text-white/50">{job.progress}%</span>
                </div>
              </div>
            )}
            {job.error && (
              <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-200">
                {JOB_ERRORS[job.error] ?? JOB_ERRORS.processing_failed}
              </p>
            )}
            {job.auto_edit?.choices && (
              <div className="rounded-2xl bg-gradient-to-br from-violet-500/20 to-pink-500/15 p-4 text-sm">
                <p className="mb-1 font-semibold">{`✨ Clipeo eligió el estilo «${job.auto_edit.choices.name}»`}</p>
                <ul className="list-disc space-y-0.5 pl-5 text-white/75">
                  {job.auto_edit.choices.reasons.map((r) => <li key={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</li>)}
                  <li>{`Ritmo ${({ calm: "tranquilo", normal: "normal", fast: "rápido" } as const)[job.auto_edit.options.pace]}, ${job.auto_edit.options.target_seconds ? `unos ${job.auto_edit.options.target_seconds} segundos` : "todo lo bueno del video"}`}</li>
                </ul>
              </div>
            )}
            {job.status === "done" && job.auto_edit && (
              <AutoAdjust job={job} clip={clips[0]} frames={library.frames} onQueued={addClip}
                          onRefresh={() => api<Job>(`/jobs/${id}`).then(setJob).catch(() => {})} />
            )}
            {job.status === "done" && job.auto_edit && (
              <p className="text-sm text-white/60">
                Tu video está listo abajo. Toca «✂️ Editar» para ajustar cortes, textos o música, o <Link href="/auto" className="underline">haz otro</Link>.
              </p>
            )}
            {job.status === "done" && !job.auto_edit && (
              <div className="flex items-center gap-2">
                <select
                  aria-label="Cuántos clips más"
                  value={moreCount}
                  onChange={(e) => setMoreCount(Number(e.target.value))}
                  className="min-h-12 rounded-2xl border border-white/10 bg-black/30 px-3"
                >
                  {[1, 2, 3, 5, 10].map((n) => (
                    <option key={n} value={n}>+{n}</option>
                  ))}
                </select>
                <Button onClick={more} variant="ghost" className="flex-1">
                  {person === null ? "Más clips de este video" : "Más clips de esta persona"}
                </Button>
              </div>
            )}
            {job.status === "done" && !job.auto_edit && people.length > 1 && (
              <div className="space-y-2">
                <p className="text-sm text-white/70">Clips solo de una persona</p>
                <div className="flex gap-3 overflow-x-auto pb-1">
                  {people.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setPerson(person === p.id ? null : p.id)}
                      aria-pressed={person === p.id}
                      aria-label={`Persona ${p.id + 1}`}
                      className={`shrink-0 overflow-hidden rounded-full border-2 transition ${person === p.id ? "border-fuchsia-400 ring-4 ring-fuchsia-500/30" : "border-white/10 opacity-80"}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`/api/jobs/${id}/people/${p.id}/thumbnail`} alt="" className="h-16 w-16 object-cover" />
                    </button>
                  ))}
                </div>
                {person !== null && <p className="text-xs text-white/50">Elige cuántos y toca “Más clips de esta persona”.</p>}
              </div>
            )}
            <ErrorText>{error}</ErrorText>
          </Card>

          {clips.length > 0 && (
            <div className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-black/70 p-2 backdrop-blur">
              {selecting ? (
                <>
                  <span className="px-2 text-sm">{`${selected.size} seleccionado${selected.size === 1 ? "" : "s"}`}</span>
                  <span className="flex flex-wrap gap-2">
                    <Button variant="ghost" className="!min-h-10 text-sm" onClick={() => setSelected(selected.size === clips.length ? new Set() : new Set(clips.map((c) => c.id)))}>
                      {selected.size === clips.length ? "Quitar todos" : "Seleccionar todos"}
                    </Button>
                    <Button className="!min-h-10 text-sm" disabled={!selected.size} onClick={() => setBatch(true)}>
                      {`📅 Programar (${selected.size})`}
                    </Button>
                    <Button variant="danger" className="!min-h-10 text-sm" disabled={!selected.size || deleting} onClick={() => removeClips([...selected])}>
                      {`🗑 Eliminar (${selected.size})`}
                    </Button>
                    <Button variant="ghost" className="!min-h-10 text-sm" onClick={() => { setSelecting(false); setSelected(new Set()); }}>Cancelar</Button>
                  </span>
                </>
              ) : (
                <>
                  <span className="px-2 text-sm text-white/60">{`${clips.length} clip${clips.length === 1 ? "" : "s"}`}</span>
                  <span className="flex gap-2">
                    <Button variant="ghost" className="!min-h-10 text-sm" onClick={() => setSelecting(true)}>Seleccionar</Button>
                    <Button className="!min-h-10 text-sm" onClick={() => { setSelected(new Set(clips.filter((c) => c.render_status === "ready").map((c) => c.id))); setBatch(true); }}>
                      📅 Programar todos
                    </Button>
                    <Button variant="danger" className="!min-h-10 text-sm" disabled={deleting} onClick={() => removeClips(clips.map((c) => c.id), true)}>
                      🗑 Eliminar todos
                    </Button>
                  </span>
                </>
              )}
            </div>
          )}
          {clips.length > 0 && (
            <section className="grid gap-4 sm:grid-cols-2">
              {clips.map((c) => (
                <ClipCard key={c.id} clip={c} title={title} onEdit={() => setEditing(c)} onChange={addClip}
                          aiAvailable={false} pubs={social.pubs.filter((p) => p.clip_id === c.id)}
                          accounts={social.accounts} onPublish={() => setPublishing(c)}
                          selecting={selecting} selected={selected.has(c.id)}
                          onSelect={() => setSelected((s) => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })} />
              ))}
            </section>
          )}
          {batch && (
            <BatchPublishSheet clipIds={[...selected].filter((id) => clips.some((c) => c.id === id && c.render_status === "ready"))}
                               accounts={social.accounts} status={social.status}
                               onClose={() => setBatch(false)}
                               onDone={(p) => { setBatch(false); setSelecting(false); setSelected(new Set()); social.reload();
                                                setBatchDone(`✓ ${new Set(p.map((x) => x.clip_id)).size} clips programados. Los ves en Publicar → Programados.`); }} />
          )}
          {batchDone && <p className="rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-200">{batchDone}</p>}
          {publishing && (
            <PublishSheet clip={publishing} accounts={social.accounts} status={social.status}
                          onClose={() => setPublishing(null)} onDone={() => setTimeout(social.reload, 300)} />
          )}
          {editing && (
            <ClipEditor clip={editing} jobId={id} onClose={() => setEditing(null)} onQueued={addClip} />
          )}
          {busy && clips.length === 0 && job.stage === "rendering" && (
            <p className="text-center text-sm text-white/50">Los clips aparecerán aquí a medida que estén listos…</p>
          )}
        </>
      )}
    </Shell>
  );
}
