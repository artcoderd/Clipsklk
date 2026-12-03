"""Clipeo para PC y Mac: activation codes.

The website works as always for everyone. The desktop app (desktop/) only opens after
a code is entered: the owner creates codes in the Panel and gives one to each buyer.
Each code works on `max_devices` computers; revoking it locks the app on all of them.
"""
import hashlib
import re
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import activity, ratelimit
from app.billing import get_setting, set_setting
from app.db import get_db
from app.deps import require_admin, require_owner
from app.models import DesktopActivation, DesktopLicense, User

router = APIRouter(tags=["desktop"])

ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"      # no 0/O, 1/I/L: easy to dictate
DEFAULT_PRICE = "US$39.99"
DEFAULT_DEVICES = 2


def new_code() -> str:
    raw = "".join(secrets.choice(ALPHABET) for _ in range(12))
    return f"CLIP-{raw[:4]}-{raw[4:8]}-{raw[8:]}"


def normalize(code: str) -> str:
    """What people type («clip abcd efgh 2345», with dashes or not) -> CLIP-ABCD-EFGH-2345."""
    s = re.sub(r"[^A-Z0-9]", "", code.upper())
    if s.startswith("CLIP"):
        s = s[4:]
    return f"CLIP-{s[:4]}-{s[4:8]}-{s[8:12]}" if len(s) == 12 else ""


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def offer(db: Session) -> dict:
    """The PC/Mac app as shown on the plans page."""
    return {"price_label": get_setting(db, "desktop_price_label", DEFAULT_PRICE) or DEFAULT_PRICE,
            "devices": int(get_setting(db, "desktop_max_devices", DEFAULT_DEVICES) or DEFAULT_DEVICES)}


# --------------------------------------------------------------------- the app
class ActivateIn(BaseModel):
    code: str = Field(max_length=40)
    device_id: str = Field(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9-]+$")
    device_name: str = Field(default="", max_length=120)
    platform: str = Field(default="", max_length=20)


class TokenIn(BaseModel):
    token: str = Field(min_length=20, max_length=200)


@router.post("/desktop/activate")
def activate(data: ActivateIn, request: Request, db: Session = Depends(get_db)):
    ip = activity.client_ip(request) or "unknown"
    if ratelimit.is_blocked("desktop-ip", ip):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "too_many_attempts")
    code = normalize(data.code)
    lic = db.scalar(select(DesktopLicense).where(DesktopLicense.code == code)) if code else None
    if lic is None or lic.revoked:
        ratelimit.register_failure("desktop-ip", ip)
        raise HTTPException(status.HTTP_403_FORBIDDEN, "invalid_code")
    act = next((a for a in lic.activations if a.device_id == data.device_id), None)
    if act is None and len(lic.activations) >= lic.max_devices:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "code_used_up")
    token = secrets.token_urlsafe(32)
    if act is None:
        act = DesktopActivation(license_id=lic.id, device_id=data.device_id, token_hash=_hash(token),
                                device_name=data.device_name.strip()[:120], platform=data.platform[:20])
        db.add(act)
    else:                       # same computer again (reinstalled): new token, same slot
        act.token_hash = _hash(token)
        act.last_seen = datetime.now(timezone.utc)
    ratelimit.reset("desktop-ip", ip)
    db.commit()
    return {"token": token, "code": lic.code}


def _activation(db: Session, token: str) -> DesktopActivation | None:
    act = db.scalar(select(DesktopActivation).where(DesktopActivation.token_hash == _hash(token)))
    return act if act is not None and not act.license.revoked else None


@router.post("/desktop/verify")
def verify(data: TokenIn, db: Session = Depends(get_db)):
    """The app asks on every start: is this computer still activated?"""
    act = _activation(db, data.token)
    if act is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "not_activated")
    act.last_seen = datetime.now(timezone.utc)
    db.commit()
    return {"ok": True}


@router.post("/desktop/deactivate", status_code=204)
def deactivate(data: TokenIn, db: Session = Depends(get_db)):
    """«Desactivar esta computadora»: frees the slot for another computer."""
    act = db.scalar(select(DesktopActivation).where(DesktopActivation.token_hash == _hash(data.token)))
    if act is not None:
        db.delete(act)
        db.commit()


# --------------------------------------------------------------------- the panel
def _out(lic: DesktopLicense) -> dict:
    return {"id": lic.id, "code": lic.code, "note": lic.note, "max_devices": lic.max_devices, "revoked": lic.revoked,
            "created_at": lic.created_at,
            "devices": [{"id": a.id, "name": a.device_name, "platform": a.platform, "created_at": a.created_at,
                         "last_seen": a.last_seen} for a in lic.activations]}


@router.get("/admin/desktop")
def list_codes(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    lics = db.scalars(select(DesktopLicense).order_by(DesktopLicense.id.desc())).all()
    return {"offer": offer(db), "codes": [_out(x) for x in lics]}


class CodeIn(BaseModel):
    note: str = Field(default="", max_length=200)
    max_devices: int | None = Field(default=None, ge=1, le=20)     # default: the offer's number
    count: int = Field(default=1, ge=1, le=50)


@router.post("/admin/desktop", status_code=201)
def create_codes(data: CodeIn, owner: User = Depends(require_owner), db: Session = Depends(get_db)):
    made = []
    devices = data.max_devices or offer(db)["devices"]
    for _ in range(data.count):
        code = new_code()
        while db.scalar(select(DesktopLicense.id).where(DesktopLicense.code == code)) is not None:
            code = new_code()
        lic = DesktopLicense(code=code, note=data.note.strip(), max_devices=devices)
        db.add(lic)
        db.flush()
        made.append(lic)
    db.commit()
    return {"codes": [_out(x) for x in made]}


class CodePatch(BaseModel):
    note: str | None = Field(default=None, max_length=200)
    max_devices: int | None = Field(default=None, ge=1, le=20)
    revoked: bool | None = None


@router.patch("/admin/desktop/{lic_id}")
def update_code(lic_id: int, data: CodePatch, owner: User = Depends(require_owner), db: Session = Depends(get_db)):
    lic = db.get(DesktopLicense, lic_id)
    if lic is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    for k, v in data.model_dump(exclude_none=True).items():
        setattr(lic, k, v.strip() if isinstance(v, str) else v)
    db.commit()
    return _out(lic)


@router.delete("/admin/desktop/{lic_id}/devices/{act_id}", status_code=204)
def remove_device(lic_id: int, act_id: int, owner: User = Depends(require_owner), db: Session = Depends(get_db)):
    act = db.get(DesktopActivation, act_id)
    if act is None or act.license_id != lic_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    db.delete(act)
    db.commit()


class OfferIn(BaseModel):
    price_label: str | None = Field(default=None, min_length=1, max_length=40)
    devices: int | None = Field(default=None, ge=1, le=20)


@router.put("/admin/desktop/offer")
def update_offer(data: OfferIn, owner: User = Depends(require_owner), db: Session = Depends(get_db)):
    if data.price_label is not None:
        set_setting(db, "desktop_price_label", data.price_label.strip())
    if data.devices is not None:
        set_setting(db, "desktop_max_devices", data.devices)
    db.commit()
    return offer(db)
