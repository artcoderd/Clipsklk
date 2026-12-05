import uuid
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import activity, payments
from app.billing import balance, subscription, unlimited
from app.config import get_settings
from app.db import get_db
from app.deps import get_current_user
from app.models import CreditEntry, CreditPack, Plan, User

router = APIRouter(prefix="/billing", tags=["billing"])


def _plan(p: Plan) -> dict:
    return {"id": p.id, "name": p.name, "price_label": p.price_label, "monthly_minutes": p.monthly_minutes,
            "unlimited": bool(p.unlimited), "voice_ai": bool(p.voice_ai),
            "live": p.live, "ai": p.ai, "max_active_jobs": p.max_active_jobs, "buyable": bool(p.stripe_price_id)}


def _pack(k: CreditPack) -> dict:
    return {"id": k.id, "name": k.name, "minutes": k.minutes, "price_label": k.price_label,
            "buyable": bool(k.stripe_price_id)}


def desktop_offer(db: Session) -> dict:
    from app.routers.desktop import offer
    return offer(db)


@router.get("/plans")
def public_plans(db: Session = Depends(get_db)):
    """Public (landing page): active plans and minute packs."""
    plans = db.scalars(select(Plan).where(Plan.active).order_by(Plan.sort)).all()
    packs = db.scalars(select(CreditPack).where(CreditPack.active).order_by(CreditPack.minutes)).all()
    return {"plans": [_plan(p) for p in plans], "packs": [_pack(k) for k in packs],
            "whatsapp": _digits(get_settings().whatsapp_number), "card": payments.enabled(),
            "desktop": desktop_offer(db)}


def _digits(v: str | None) -> str | None:
    d = "".join(c for c in (v or "") if c.isdigit())
    return d or None


@router.get("/me")
def my_billing(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    b = balance(db, user.id)
    sub = subscription(db, user.id)
    db.commit()
    s = get_settings()
    wa = None
    if s.whatsapp_number:
        text = quote(f"Hola, quiero pagar un plan de Clipeo. Mi cuenta: {user.email}")
        wa = f"https://wa.me/{s.whatsapp_number}?text={text}"
    return {
        "unlimited": unlimited(user),
        "plan": _plan(b.plan), "source": sub.source, "status": sub.status,
        "period_start": b.period_start, "period_end": b.period_end, "cancel_at_period_end": sub.cancel_at_period_end,
        "allowance": b.allowance, "used": round(b.used, 1), "credits": round(b.credits, 1),
        "left": round(b.total_left, 1),
        "stripe": payments.enabled(), "can_manage": bool(sub.stripe_customer_id) and payments.enabled(),
        "whatsapp": wa,
    }


@router.get("/history")
def history(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(CreditEntry).where(CreditEntry.user_id == user.id)
                      .order_by(CreditEntry.id.desc()).limit(60)).all()
    return [{"kind": r.kind, "minutes": round(r.minutes, 1), "note": r.note, "created_at": r.created_at} for r in rows]


class CheckoutIn(BaseModel):
    plan_id: str | None = Field(default=None, max_length=32)
    pack_id: str | None = Field(default=None, max_length=32)


@router.post("/checkout")
def checkout(data: CheckoutIn, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not payments.enabled():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "stripe_not_configured")
    item = db.get(Plan, data.plan_id) if data.plan_id else db.get(CreditPack, data.pack_id) if data.pack_id else None
    if item is None or not item.active or not item.stripe_price_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "not_buyable")
    if isinstance(item, Plan):
        sub = subscription(db, user.id)
        if sub.source == "stripe" and sub.stripe_subscription_id:
            raise HTTPException(status.HTTP_409_CONFLICT, "already_subscribed")   # change it in the portal
    try:
        url = payments.checkout_url(db, user, item)
    except Exception:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "stripe_error")
    activity.log(db, "checkout_started", user.id, request, item=item.id)
    db.commit()
    return {"url": url}


@router.post("/portal")
def portal(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    sub = subscription(db, user.id)
    if not payments.enabled() or not sub.stripe_customer_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "no_stripe_customer")
    return {"url": payments.portal_url(sub.stripe_customer_id)}


@router.post("/webhook", include_in_schema=False)
async def webhook(request: Request, db: Session = Depends(get_db)):
    """Called by Stripe. The signature proves it really came from Stripe."""
    payload = await request.body()
    try:
        event = payments.parse_event(payload, request.headers.get("stripe-signature"))
    except Exception:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_signature")
    return {"result": payments.handle_event(db, event)}


@router.get("/voice-ai")
def voice_ai(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Voz IA (voz limpia, narrador): whether your plan includes it, what's left this month, the voices."""
    from app import voiceai
    st = voiceai.status(db, user)
    return {**st, "voices": voiceai.voices() if st["included"] and st["ready"] else []}


class VoiceKeyIn(BaseModel):
    key: str = Field(min_length=20, max_length=200)


@router.put("/voice-ai/key")
def save_voice_key(data: VoiceKeyIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """PC/Mac app: the customer's own ElevenLabs key (stored encrypted on their computer)."""
    from app.models import AIPrefs
    from app.social.crypto import encrypt
    if not get_settings().local_mode:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    key = data.key.strip()
    if any(c.isspace() for c in key):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_voice_key")
    prefs = db.get(AIPrefs, user.id) or AIPrefs(user_id=user.id, use_ai=True, rules="", hashtags=5)
    prefs.keys_enc = {**(prefs.keys_enc or {}), "elevenlabs": encrypt(key)}
    db.add(prefs)
    db.commit()
    return voice_ai(user, db)


@router.delete("/voice-ai/key")
def delete_voice_key(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from app.models import AIPrefs
    prefs = db.get(AIPrefs, user.id)
    if prefs and prefs.keys_enc and "elevenlabs" in prefs.keys_enc:
        prefs.keys_enc = {k: v for k, v in prefs.keys_enc.items() if k != "elevenlabs"}
        db.commit()
    return voice_ai(user, db)
