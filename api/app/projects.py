"""Deleting whole projects (a video job, or a live stream with its jobs):
clips, publications, the source video and its analysis files, so they stop
taking space. A source video shared with another project is kept."""
import shutil
from pathlib import Path

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Clip, Job, LiveSession, MediaAsset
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
