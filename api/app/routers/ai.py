from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi import status as http
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.ai.prefs import get_prefs
from app.ai.prompts import SYSTEM
from app.ai.providers import LABELS, configured, model_for
from app.config import get_settings
from app.db import get_db
from app.deps import get_current_user
from app.models import AIPrefs, User
from app.schemas import AIPrefsIO

router = APIRouter(prefix="/ai", tags=["ai"])


@router.get("/status")
def status(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Which AI providers this user can use: their own keys (and the server's for admins).
    Keys themselves never leave the server."""
    from app.ai.prefs import resolve
    resolve(db, user.id, {"use_ai": True})
    avail = configured()
    return {
        "available": [{"id": p, "label": LABELS[p], "model": model_for(p)} for p in avail],
        "default": get_settings().ai_provider if get_settings().ai_provider in avail else (avail[0] if avail else None),
        "viral_rules": SYSTEM,
    }


@router.get("/prefs", response_model=AIPrefsIO)
def read_prefs(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_prefs(db, user.id)


@router.put("/prefs", response_model=AIPrefsIO)
def save_prefs(data: AIPrefsIO, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    prefs = db.get(AIPrefs, user.id) or AIPrefs(user_id=user.id)
    prefs.use_ai, prefs.provider, prefs.rules, prefs.hashtags = data.use_ai, data.provider, data.rules.strip(), data.hashtags
    db.add(prefs)
    db.commit()
    return prefs


KEY_FORMATS = {"anthropic": ("sk-ant-",), "openai": ("sk-",), "gemini": ("AIza",)}


def _mask(key: str) -> str:
    return f"…{key[-4:]}" if len(key) > 8 else "…"


@router.get("/keys")
def my_keys(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Which of the user's own AI keys are saved (only the last 4 characters are shown)."""
    from app.ai.prefs import user_keys
    from app.ai.providers import PROVIDERS
    keys = user_keys(get_prefs(db, user.id))
    return {p: {"saved": p in keys, "hint": _mask(keys[p]) if p in keys else None, "label": LABELS[p],
                "model": model_for(p)} for p in PROVIDERS}


class KeyIn(BaseModel):
    provider: Literal["anthropic", "openai", "gemini"]
    key: str = Field(min_length=20, max_length=300)


@router.put("/keys")
def save_key(data: KeyIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from app import activity
    from app.social.crypto import encrypt
    key = data.key.strip()
    if not key.startswith(KEY_FORMATS[data.provider]) or any(c.isspace() for c in key):
        raise HTTPException(http.HTTP_400_BAD_REQUEST, "bad_ai_key")
    prefs = db.get(AIPrefs, user.id) or AIPrefs(user_id=user.id, use_ai=True, rules="", hashtags=5)
    prefs.keys_enc = {**(prefs.keys_enc or {}), data.provider: encrypt(key)}
    if not prefs.provider:
        prefs.provider = data.provider
    db.add(prefs)
    activity.log(db, "ai_key_saved", user.id, request, provider=data.provider)   # never the key itself
    db.commit()
    return my_keys(user, db)


@router.delete("/keys/{provider}")
def delete_key(provider: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    prefs = db.get(AIPrefs, user.id)
    if prefs and prefs.keys_enc and provider in prefs.keys_enc:
        prefs.keys_enc = {k: v for k, v in prefs.keys_enc.items() if k != provider}
        db.commit()
    return my_keys(user, db)


@router.post("/keys/{provider}/test")
def test_key(provider: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """A tiny real request with the user's key, to tell them it works."""
    from app.ai.prefs import user_keys
    from app.ai.providers import check_key
    key = user_keys(get_prefs(db, user.id)).get(provider)
    if not key:
        raise HTTPException(http.HTTP_404_NOT_FOUND, "no_ai_key")
    ok, code = check_key(provider, key)
    return {"ok": ok, "error": code}
