"""Each user's logos (watermark) and background music."""
import uuid
from pathlib import PurePath

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import activity
from app.db import get_db
from app.deps import get_current_user
from app.models import LibraryItem, User
from app.routers.clips import _serve
from app.schemas import LibraryItemOut
from app.storage import StorageError, get_storage

router = APIRouter(prefix="/library", tags=["library"])

KINDS = {
    "logo": ({".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}, 5),
    "music": ({".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".ogg": "audio/ogg"}, 40),
    # Editor: stickers/pictures over the video, and short sound effects.
    "image": ({".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}, 10),
    "sound": ({".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".ogg": "audio/ogg"}, 10),
    # Frame: a transparent PNG drawn over the whole clip (best at 1080x1920).
    "frame": ({".png": "image/png", ".webp": "image/webp"}, 10),
    # B-roll: stock clips the owner shares; the auto editor shows them when their words are said.
    "broll": ({".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".m4v": "video/mp4"}, 80),
}
MAX_ITEMS = 50


@router.get("/builtin")
def builtin_items(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Clipeo's own frames, songs and sounds, plus the songs the owner shared (everyone can use them)."""
    from app.builtin_assets import listing
    shared = [{"id": str(i.id), "kind": i.kind, "name": i.name, "builtin": True, "shared": True,
               "moods": [i.mood] if i.mood else [], "group": i.mood, "tags": i.tags or []}
              for i in db.scalars(select(LibraryItem).where(LibraryItem.shared.is_(True))
                                  .order_by(LibraryItem.created_at.desc()))]
    return shared + listing()


@router.get("/builtin/frame/{key}/render")
def frame_preview(key: str, texts: str = "{}", color: str | None = None, thumb: bool = True,
                  _: User = Depends(get_current_user)):
    """An editable frame drawn with these texts and colour (for the live preview)."""
    import json

    from fastapi.responses import Response

    from app.media.frames import EDITABLE, clean_color, clean_texts, preview_png
    if key not in EDITABLE:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    try:
        raw = json.loads(texts) if texts else {}
    except ValueError:
        raw = {}
    t = clean_texts(key, raw if isinstance(raw, dict) else {})
    try:
        png = preview_png(key, tuple(sorted(t.items())), clean_color(key, color), thumb)
    except Exception:   # never a broken picture: the plain frame instead (and the reason in the log)
        import logging

        from fastapi.responses import FileResponse

        from app import builtin_assets
        logging.getLogger(__name__).exception("frame preview failed: %s", key)
        p = builtin_assets.path("frame", key, thumb=thumb)
        return FileResponse(p if p.exists() else builtin_assets.path("frame", key), media_type="image/png")
    return Response(png, media_type="image/png", headers={"Cache-Control": "private, max-age=3600"})


@router.get("/builtin/{kind}/{key}")
def builtin_file(kind: str, key: str, thumb: bool = False, _: User = Depends(get_current_user)):
    from fastapi.responses import FileResponse

    from app import builtin_assets
    if builtin_assets.parse(f"builtin:{kind}/{key}") is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    p = builtin_assets.path(kind, key, thumb=thumb and kind == "frame")
    if not p.exists():
        p = builtin_assets.path(kind, key)
    if not p.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    return FileResponse(p, media_type=builtin_assets.content_type(kind),
                        headers={"Cache-Control": "private, max-age=86400"})


@router.get("", response_model=list[LibraryItemOut])
def list_items(kind: str | None = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = select(LibraryItem).where(LibraryItem.user_id == user.id, LibraryItem.shared.is_(False))
    if kind:
        q = q.where(LibraryItem.kind == kind)
    return db.scalars(q.order_by(LibraryItem.created_at.desc())).all()


@router.post("", response_model=LibraryItemOut, status_code=201)
def upload_item(request: Request, kind: str = Form(...), file: UploadFile = File(...), name: str = Form(""),
                shared: bool = Form(False), mood: str = Form(""), tags: str = Form(""),
                user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if kind not in KINDS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "invalid_kind")
    if shared:
        # Clipeo's music library: only the owner adds songs/sounds for everyone.
        from app.builtin_assets import MOODS, SOUND_GROUPS
        from app.models import Role
        if user.role != Role.owner:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "owner_only")
        if kind == "broll":
            if not [t for t in tags.split(",") if t.strip()]:
                raise HTTPException(status.HTTP_400_BAD_REQUEST, "broll_needs_words")
        elif kind not in ("music", "sound") or mood not in (MOODS if kind == "music" else SOUND_GROUPS):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "invalid_mood")
    elif kind == "broll":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "owner_only")
    types, max_mb = KINDS[kind]
    filename = PurePath(file.filename or kind).name
    ext = PurePath(filename).suffix.lower()
    if ext not in types:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "unsupported_file_type")
    if not shared and db.scalar(select(func.count()).select_from(LibraryItem).where(
            LibraryItem.user_id == user.id, LibraryItem.shared.is_(False))) >= MAX_ITEMS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "library_full")
    item_id = uuid.uuid4()
    key = f"users/{user.id}/library/{item_id}{ext}"
    try:
        size = get_storage().save_stream(key, file.file, max_mb * 1024 * 1024)
    except StorageError as e:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, str(e))
    item = LibraryItem(id=item_id, user_id=user.id, kind=kind, name=(name or PurePath(filename).stem)[:120],
                       storage_key=key, content_type=types[ext], size=size, shared=shared, mood=mood or None,
                       tags=[t.strip().lower()[:30] for t in tags.split(",") if t.strip()][:12] or None)
    db.add(item)
    activity.log(db, "library_upload", user.id, request, kind=kind, name=item.name)
    db.commit()
    return item


def _own(db: Session, user: User, item_id: uuid.UUID) -> LibraryItem:
    item = db.get(LibraryItem, item_id)
    if item is None or item.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    return item


@router.get("/{item_id}/file")
def item_file(item_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = db.get(LibraryItem, item_id)
    if item is None or (item.user_id != user.id and not item.shared):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    return _serve(item.storage_key, item.content_type)


@router.delete("/{item_id}", status_code=204)
def delete_item(item_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = _own(db, user, item_id)
    get_storage().delete_prefix(item.storage_key)
    db.delete(item)
    db.commit()
