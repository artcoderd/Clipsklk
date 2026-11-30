"""The shop: products the owner sells by WhatsApp (prices set in the panel)."""
import re

from sqlalchemy.orm import Session

from app.billing import get_setting, set_setting

DEFAULT_PRODUCTS = [
    {"id": "capcut-1m", "name": "CapCut Pro", "detail": "1 mes · 1.600 créditos para usar la IA", "price": "",
     "icon": "🎬", "active": True},
    {"id": "elevenlabs-3m", "name": "ElevenLabs", "detail": "3 meses · voces con IA", "price": "",
     "icon": "🎙️", "active": True},
    {"id": "muse-1b", "name": "Muse IA", "detail": "1B (mil millones) de tokens", "price": "",
     "icon": "🧠", "active": True},
    {"id": "adobe-express-12m", "name": "Adobe Express", "detail": "12 meses", "price": "",
     "icon": "🎨", "active": True},
]
MAX_PRODUCTS = 30


def products(db: Session) -> list[dict]:
    saved = get_setting(db, "store_products", None)
    return saved if isinstance(saved, list) else [dict(p) for p in DEFAULT_PRODUCTS]


def clean(items: list[dict]) -> list[dict]:
    out, seen = [], set()
    for i, raw in enumerate(items[:MAX_PRODUCTS]):
        name = str(raw.get("name", "")).strip()[:60]
        if not name:
            continue
        pid = re.sub(r"[^a-z0-9-]", "", str(raw.get("id") or "").lower())[:40] or f"p{i}"
        while pid in seen:
            pid += "x"
        seen.add(pid)
        out.append({"id": pid, "name": name, "detail": str(raw.get("detail", "")).strip()[:140],
                    "price": str(raw.get("price", "")).strip()[:40], "icon": str(raw.get("icon", "🛍️")).strip()[:8] or "🛍️",
                    "active": bool(raw.get("active", True))})
    return out


def save(db: Session, items: list[dict]) -> list[dict]:
    items = clean(items)
    set_setting(db, "store_products", items)
    return items
