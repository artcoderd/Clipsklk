import re
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app import activity
from app.models import Clip, Job, MediaAsset, Publication, User
from app.render_options import validate_render
from app.schemas import ClipOut, ClipTextIn, RenderOptions
from app.storage import get_storage
from app.worker import enqueue_cover, enqueue_rerender

router = APIRouter(prefix="/clips", tags=["clips"])


def _own_clip(db: Session, user: User, clip_id: uuid.UUID) -> Clip:
    clip = db.get(Clip, clip_id)
    if clip is None or clip.user_id != user.id or clip.storage_key is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    return clip


def _download_name(db: Session, clip: Clip) -> str:
    job = db.get(Job, clip.job_id)
    base = re.sub(r"[^\w\-]+", "-", (job.title or "clipeo") if job else "clipeo", flags=re.UNICODE)
    return f"{base.strip('-')[:60] or 'clipeo'}-clip{clip.index}.mp4"


def _serve(key: str, media_type: str, download_name: str | None = None, cache: str = "private, max-age=3600"):
    storage = get_storage()
    url = storage.url(key, download_name)
    if url:  # S3/R2: the browser fetches straight from the bucket/CDN (presigned, expiring)
        return RedirectResponse(url, status_code=307)
    path = storage.local_path(key)
    if path is None or not path.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    # FileResponse supports HTTP Range, so the player can seek and iOS can stream.
    return FileResponse(path, media_type=media_type, filename=download_name,
                        content_disposition_type="attachment" if download_name else "inline",
                        headers={"Cache-Control": cache})


class ClipBrief(BaseModel):
    id: uuid.UUID
    job_id: uuid.UUID
    project: str
    title: str
    duration: float
    version: int
    created_at: datetime


@router.get("", response_model=list[ClipBrief])
def list_clips(limit: int = 200, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The user's finished clips, newest first (Reacción picks one of them)."""
    rows = db.execute(
        select(Clip, Job.title).join(Job, Job.id == Clip.job_id)
        .where(Clip.user_id == user.id, Clip.render_status == "ready", Clip.storage_key.is_not(None))
        .order_by(Clip.created_at.desc()).limit(max(1, min(limit, 500)))
    ).all()
    return [ClipBrief(id=c.id, job_id=c.job_id, project=title or "Proyecto", title=c.title or f"Clip {c.index}",
                      duration=round(float(c.end - c.start), 1), version=c.version or 0, created_at=c.created_at)
            for c, title in rows]


class DeleteClipsIn(BaseModel):
    ids: list[uuid.UUID] = Field(min_length=1, max_length=500)


def _remove(db: Session, clip: Clip) -> None:
    storage = get_storage()
    keys = {clip.storage_key, clip.thumbnail_key, clip.cover_key, clip.proxy_key,
            f"users/{clip.user_id}/clips/{clip.id}"}
    for key in keys:
        if key:
            try:
                storage.delete_prefix(key)
            except Exception:
                pass     # files are cleaned best-effort; the clip is gone either way
    db.query(Publication).filter(Publication.clip_id == clip.id).delete(synchronize_session=False)
    db.delete(clip)


@router.post("/delete")
def delete_clips(data: DeleteClipsIn, request: Request, user: User = Depends(get_current_user),
                 db: Session = Depends(get_db)):
    """Deletes several of the user's clips (skips the ones still rendering)."""
    deleted, busy = 0, 0
    for cid in dict.fromkeys(data.ids):
        clip = db.get(Clip, cid)
        if clip is None or clip.user_id != user.id:
            continue
        if clip.render_status == "rendering":
            busy += 1
            continue
        _remove(db, clip)
        deleted += 1
    activity.log(db, "clips_deleted", user.id, request, count=deleted)
    db.commit()
    return {"deleted": deleted, "busy": busy}


@router.delete("/{clip_id}", status_code=204)
def delete_clip(clip_id: uuid.UUID, request: Request, user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    clip = db.get(Clip, clip_id)
    if clip is None or clip.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    if clip.render_status == "rendering":
        raise HTTPException(status.HTTP_409_CONFLICT, "clip_busy")
    _remove(db, clip)
    activity.log(db, "clips_deleted", user.id, request, count=1)
    db.commit()


@router.get("/{clip_id}/video")
def clip_video(clip_id: uuid.UUID, download: bool = False, user: User = Depends(get_current_user),
               db: Session = Depends(get_db)):
    clip = _own_clip(db, user, clip_id)
    return _serve(clip.storage_key, "video/mp4", _download_name(db, clip) if download else None)


@router.get("/{clip_id}/thumbnail")
def clip_thumbnail(clip_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    clip = _own_clip(db, user, clip_id)
    if not clip.thumbnail_key:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    return _serve(clip.thumbnail_key, "image/jpeg")


@router.get("/{clip_id}", response_model=ClipOut)
def get_clip(clip_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _own_clip(db, user, clip_id)


@router.post("/{clip_id}/render", response_model=ClipOut)
def rerender(clip_id: uuid.UUID, opts: RenderOptions, request: Request, user: User = Depends(get_current_user),
             db: Session = Depends(get_db)):
    """Render this clip again with other options (format, layout, subtitles, music...)."""
    clip = _own_clip(db, user, clip_id)
    if clip.render_status == "rendering":
        raise HTTPException(status.HTTP_409_CONFLICT, "clip_busy")
    job = db.get(Job, clip.job_id)
    asset_id = clip.asset_id or (job.asset_id if job else None)
    asset = db.get(MediaAsset, asset_id) if asset_id else None
    if asset is None or not asset.storage_key:
        raise HTTPException(status.HTTP_409_CONFLICT, "job_not_ready")
    clip.render = validate_render(db, user.id, opts)
    clip.render_status = "rendering"
    activity.log(db, "clip_rerender", user.id, request, clip=str(clip.id))
    db.commit()
    enqueue_rerender(clip.id)
    return clip


@router.get("/{clip_id}/cover")
def clip_cover(clip_id: uuid.UUID, download: bool = False, user: User = Depends(get_current_user),
               db: Session = Depends(get_db)):
    clip = _own_clip(db, user, clip_id)
    if not clip.cover_key:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    name = _download_name(db, clip).replace(".mp4", "-portada.jpg") if download else None
    # The cover changes when the title is edited: always revalidate (cheap, ETag).
    return _serve(clip.cover_key, "image/jpeg", name, cache="private, no-cache")


@router.patch("/{clip_id}", response_model=ClipOut)
def edit_text(clip_id: uuid.UUID, data: ClipTextIn, user: User = Depends(get_current_user),
              db: Session = Depends(get_db)):
    """Edit the cover title, caption or hashtags. A new title redraws the cover."""
    from app.ai.captions import clean_tags

    clip = _own_clip(db, user, clip_id)
    title_changed = data.title is not None and data.title.strip() != clip.title
    if data.title is not None:
        clip.title = data.title.strip()
    if data.caption is not None:
        clip.caption = data.caption.strip()
    if data.hashtags is not None:
        clip.hashtags = clean_tags(data.hashtags, 30)
    db.commit()
    if title_changed and clip.render_status == "ready":
        enqueue_cover(clip.id)
    return clip


@router.post("/{clip_id}/caption", response_model=ClipOut)
def regenerate_caption(clip_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Ask the AI for another title/caption/hashtags (only the clip's words are sent)."""
    from app.ai import AIError
    from app.ai.captions import ai_caption
    from app.ai.prefs import record, resolve

    clip = _own_clip(db, user, clip_id)
    job = db.get(Job, clip.job_id)
    provider, rules, hashtags = resolve(db, user.id, {**(job.ai or {}), "use_ai": True} if job else {"use_ai": True})
    if not provider:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "ai_not_configured")
    if not clip.text.strip():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "no_text")
    try:
        cap, result = ai_caption(provider, clip.text, rules, hashtags)
    except AIError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, e.code)
    record(db, user.id, result, "caption")
    clip.title, clip.caption, clip.hashtags, clip.ai_provider = cap.title[:120], cap.caption, cap.hashtags, provider
    db.commit()
    if clip.render_status == "ready":
        enqueue_cover(clip.id)
    return clip
