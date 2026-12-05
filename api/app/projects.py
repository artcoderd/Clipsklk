"""Deleting whole projects (a video job, or a live stream with its jobs):
clips, publications, the source video and its analysis files, so they stop
taking space. A source video shared with another project is kept."""
import shutil
from pathlib import Path

from datetime import datetime, timedelta, timezone

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Clip, Job, JobStatus, LiveSession, MediaAsset, Publication
from app.routers.clips import _remove as remove_clip
from app.storage import get_storage


def _drop(key: str | None) -> None:
    if not key:
        return
    try:
        get_storage().delete_prefix(key)
    except Exception:
        pass   # best effort: the rows go away either way


def delete_job(db: Session, job: Job) -> None:
    assets = {job.asset_id} if job.asset_id else set()
    for clip in db.scalars(select(Clip).where(Clip.job_id == job.id)).all():
        if clip.asset_id:
            assets.add(clip.asset_id)
        remove_clip(db, clip)
    _drop(job.storage_key)          # an uploaded file
    db.delete(job)
    db.flush()
    for aid in assets:
        still_used = db.scalar(select(Job.id).where(Job.asset_id == aid).limit(1)) or \
            db.scalar(select(Clip.id).where(Clip.asset_id == aid).limit(1))
        asset = db.get(MediaAsset, aid)
        if asset is None or still_used:
            continue
        _drop(f"users/{asset.user_id}/assets/{asset.id}")
        _drop(asset.storage_key)
        db.delete(asset)


def delete_live(db: Session, live: LiveSession) -> None:
    job_ids = [j for j in (live.job_id, live.final_job_id) if j]
    db.delete(live)
    db.flush()
    for jid in job_ids:
        other = db.scalar(select(LiveSession.id).where(or_(LiveSession.job_id == jid, LiveSession.final_job_id == jid)))
        job = db.get(Job, jid)
        if job is not None and other is None:
            delete_job(db, job)
    shutil.rmtree(Path(get_settings().live_dir) / str(live.id), ignore_errors=True)


FINISHED = (JobStatus.done, JobStatus.failed, JobStatus.canceled)
PENDING_PUBS = ("scheduled", "publishing", "queued")


def _has_pending_posts(db: Session, job_ids: list) -> bool:
    return db.scalar(select(Publication.id).join(Clip, Clip.id == Publication.clip_id)
                     .where(Clip.job_id.in_(job_ids), Publication.status.in_(PENDING_PUBS)).limit(1)) is not None


def delete_expired(db: Session, days: int, now: datetime | None = None) -> int:
    """Deletes projects that finished more than `days` days ago (lives that
    ended, video jobs that are done/failed). Projects with posts still waiting
    to be published are kept. Returns how many projects were removed."""
    if days <= 0:
        return 0
    cutoff = (now or datetime.now(timezone.utc)) - timedelta(days=days)
    removed = 0
    for live in db.scalars(select(LiveSession).where(LiveSession.status.in_(("ended", "failed")),
                                                     LiveSession.ended_at.is_not(None),
                                                     LiveSession.ended_at < cutoff)).all():
        jobs = [j for j in (live.job_id, live.final_job_id) if j]
        busy = any((job := db.get(Job, j)) is not None and job.status not in FINISHED for j in jobs)
        if busy or (jobs and _has_pending_posts(db, jobs)):
            continue
        delete_live(db, live)
        db.commit()
        removed += 1
    live_jobs = select(LiveSession.job_id).where(LiveSession.job_id.is_not(None)).union(
        select(LiveSession.final_job_id).where(LiveSession.final_job_id.is_not(None)))
    for job in db.scalars(select(Job).where(Job.status.in_(FINISHED), Job.updated_at < cutoff,
                                            Job.id.not_in(live_jobs))).all():
        if _has_pending_posts(db, [job.id]):
            continue
        delete_job(db, job)
        db.commit()
        removed += 1
    return removed


REMIND_BEFORE = timedelta(hours=12)


def due_for_reminder(db: Session, days: int, now: datetime | None = None) -> list[tuple]:
    """Projects that will be deleted within the next 12 hours:
    [(user_id, key, title, url)]. The caller makes sure each is reminded once."""
    if days <= 0:
        return []
    now = now or datetime.now(timezone.utc)
    lo, hi = now - timedelta(days=days), now - timedelta(days=days) + REMIND_BEFORE
    out = []
    for live in db.scalars(select(LiveSession).where(LiveSession.status.in_(("ended", "failed")),
                                                     LiveSession.ended_at.is_not(None),
                                                     LiveSession.ended_at >= lo, LiveSession.ended_at < hi)).all():
        out.append((live.user_id, f"live-{live.id}", "Directo", f"/live/{live.id}"))
    live_jobs = select(LiveSession.job_id).where(LiveSession.job_id.is_not(None)).union(
        select(LiveSession.final_job_id).where(LiveSession.final_job_id.is_not(None)))
    for job in db.scalars(select(Job).where(Job.status == JobStatus.done, Job.updated_at >= lo, Job.updated_at < hi,
                                            Job.id.not_in(live_jobs))).all():
        out.append((job.user_id, f"job-{job.id}", job.title or "Proyecto", f"/jobs/{job.id}"))
    return out
