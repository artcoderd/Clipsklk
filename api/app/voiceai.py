"""Voz IA with ElevenLabs (Clipeo's own account, for the plans that include it).

- «Voz limpia»: removes background noise, echo and wind from the voice (audio isolation).
- «Narrador»: a voice says the hook title at the start of the video (text to speech).

The key lives in .env (ELEVENLABS_API_KEY). Every use is logged in credits (the
ElevenLabs unit: ~1 per character spoken, ~1000 per minute cleaned) and each user
has a monthly allowance the owner sets in the panel.
"""
import logging
import math
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

import httpx2
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings

log = logging.getLogger(__name__)
API = "https://api.elevenlabs.io/v1"
MODEL = "eleven_multilingual_v2"
CLEAN_CREDITS_PER_MIN = 1000
MAX_CLEAN_MINUTES = 30          # longer videos keep their own sound
DEFAULT_MONTHLY_CREDITS = 40000  # per user (≈ 40 min of «voz limpia» or many narrations)

# Clipeo's own voices (cloned in Clipeo's ElevenLabs account by the owner): offered first,
# by their exact name. No other cloned voice is ever offered.
OWN = {"CLIPEO 1": ("Clipeo 1", "Voz de Clipeo · dominicana, joven"),
       "CLIPEO 2": ("Clipeo 2", "Voz de Clipeo · dominicana, joven"),
       "ANDREA MESA": ("Andrea Mesa", "Española, joven")}
# Voices offered for the narrator (when they exist in the account). Spanish-first;
# the premade ones speak Spanish too with the multilingual model.
PREFERRED = ["Tony", "Liam", "Jessica", "Laura", "Charlie", "Brian", "Sarah", "George", "Hale"]
DESCRIPTIONS = {"Tony": "Español de España, rápido y espontáneo", "Liam": "Energético, de creador de redes",
                "Jessica": "Alegre y cercana", "Laura": "Entusiasta y divertida", "Charlie": "Grave y con energía",
                "Brian": "Grave y profunda", "Sarah": "Segura y madura", "George": "Cálida, de narrador",
                "Hale": "De anuncio comercial"}


class VoiceAIError(Exception):
    pass


def _api_key() -> str | None:
    """The server's key; on the PC/Mac app, the customer's own key (saved in «Mi cuenta»)."""
    s = get_settings()
    if s.elevenlabs_api_key or not s.local_mode:
        return s.elevenlabs_api_key
    return local_key()


def local_key() -> str | None:
    from app.db import SessionLocal
    from app.local import local_user
    from app.models import AIPrefs
    from app.social.crypto import decrypt
    db = SessionLocal()
    try:
        user = local_user(db)
        prefs = db.get(AIPrefs, user.id) if user else None
        enc = (prefs.keys_enc or {}).get("elevenlabs") if prefs else None
        return decrypt(enc) if enc else None
    finally:
        db.close()


def configured() -> bool:
    return bool(_api_key())


def _headers() -> dict:
    return {"xi-api-key": _api_key() or ""}


def _client(timeout: float = 120) -> httpx2.Client:
    return httpx2.Client(timeout=timeout)


_voices_cache: tuple[float, list[dict]] = (0.0, [])


def voices() -> list[dict]:
    """[{id, name, description, preview_url}] offered to users (cached 1 h)."""
    global _voices_cache
    if not configured():
        return []
    if time.time() - _voices_cache[0] < 3600 and _voices_cache[1] and not get_settings().local_mode:
        return _voices_cache[1]
    try:
        with _client(20) as c:
            r = c.get(f"{API}/voices", headers=_headers())
            r.raise_for_status()
            found = r.json().get("voices", [])
    except Exception:
        log.warning("elevenlabs voices unavailable", exc_info=True)
        return _voices_cache[1]
    out = []
    for key, (name, desc) in OWN.items():
        v = next((v for v in found if v.get("name", "").strip().upper() == key), None)
        if v:
            out.append({"id": v["voice_id"], "name": name, "description": desc, "preview_url": v.get("preview_url") or ""})
    for want in PREFERRED:
        for v in found:
            name = v.get("name", "")
            if v.get("category") == "cloned" or not name.lower().startswith(want.lower()):
                continue
            out.append({"id": v["voice_id"], "name": want, "description": DESCRIPTIONS.get(want, ""),
                        "preview_url": v.get("preview_url") or ""})
            break
    _voices_cache = (time.time(), out)
    return out


def default_voice() -> str | None:
    vs = voices()
    return vs[0]["id"] if vs else None


def isolate(src: Path, dest: Path) -> None:
    """Clean voice: `src` audio (any format ffmpeg reads) -> `dest` (mp3)."""
    with _client(600) as c, open(src, "rb") as f:
        r = c.post(f"{API}/audio-isolation", headers=_headers(), files={"audio": (src.name, f, "audio/mpeg")})
    if r.status_code != 200:
        raise VoiceAIError(f"isolation {r.status_code}: {r.text[:200]}")
    dest.write_bytes(r.content)


def speak(text: str, voice_id: str, dest: Path) -> None:
    """Text to speech (mp3) with an energetic, social-media delivery."""
    body = {"text": text, "model_id": MODEL,
            "voice_settings": {"stability": 0.38, "similarity_boost": 0.8, "style": 0.45, "use_speaker_boost": True}}
    with _client(120) as c:
        r = c.post(f"{API}/text-to-speech/{voice_id}?output_format=mp3_44100_128", headers=_headers(), json=body)
    if r.status_code != 200:
        raise VoiceAIError(f"tts {r.status_code}: {r.text[:200]}")
    dest.write_bytes(r.content)


# --------------------------------------------------------------- who may use it, and how much
def _month_start() -> datetime:
    return datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def monthly_allowance(db: Session) -> int:
    from app.billing import get_setting
    return int(get_setting(db, "voice_ai_credits", DEFAULT_MONTHLY_CREDITS) or 0)


def used_this_month(db: Session, user_id: uuid.UUID) -> int:
    from app.models import VoiceUsage
    return int(db.scalar(select(func.coalesce(func.sum(VoiceUsage.credits), 0)).where(
        VoiceUsage.user_id == user_id, VoiceUsage.created_at >= _month_start())) or 0)


def status(db: Session, user) -> dict:
    """What the web shows: is it in your plan, is it set up, how much is left."""
    from app.billing import plan_of
    if get_settings().local_mode:     # PC/Mac app: their own ElevenLabs key, no monthly limit
        return {"included": True, "ready": configured(), "allowance": 0, "used": used_this_month(db, user.id),
                "left": None, "own_key": True}
    included = bool(user.is_admin or plan_of(db, user.id).voice_ai)
    allowance = monthly_allowance(db)
    used = used_this_month(db, user.id)
    return {"included": included, "ready": configured(), "allowance": allowance, "used": used,
            "left": None if user.is_admin else max(0, allowance - used)}


def can_use(db: Session, user, credits: int) -> bool:
    s = status(db, user)
    return s["included"] and s["ready"] and (s["left"] is None or s["left"] >= credits)


def record(db: Session, user_id: uuid.UUID, kind: str, credits: int, ref: str = "") -> None:
    from app.models import VoiceUsage
    db.add(VoiceUsage(user_id=user_id, kind=kind, credits=max(0, int(credits)), ref=ref[:120]))
    db.flush()


def clean_credits(seconds: float) -> int:
    return CLEAN_CREDITS_PER_MIN * max(1, math.ceil(seconds / 60))
