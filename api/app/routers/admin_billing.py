"""Owner/admin panel: plans and minutes per user, manual (WhatsApp) payments,
plans editor, active jobs, monthly costs and margin."""
import re
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import activity
from app.billing import (AUTO_DELETE_CHOICES, DEFAULT_COSTS, DEFAULT_RATES, auto_delete_days, currency_rates, balance, get_setting, grant, max_lives, period_after, set_setting, signup_open,
                         subscription)
from app.db import get_db
from app.deps import require_admin, require_owner
from app.models import (AIUsage, CreditEntry, CreditPack, Job, JobStatus, MediaAsset, Plan, Subscription,
                        User)

router = APIRouter(prefix="/admin", tags=["admin"])


def _month_start() -> datetime:
    return datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)


@router.get("/usage")
def users_usage(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Plan, minutes and consumption of every user."""
    since = datetime.now(timezone.utc) - timedelta(days=30)
    processed = dict(db.execute(select(MediaAsset.user_id, func.coalesce(func.sum(MediaAsset.duration), 0))
                                .where(MediaAsset.created_at >= since).group_by(MediaAsset.user_id)).all())
    jobs = dict(db.execute(select(Job.user_id, func.count()).where(Job.created_at >= since)
                           .group_by(Job.user_id)).all())
    active = dict(db.execute(select(Job.user_id, func.count()).where(
        Job.status.in_([JobStatus.queued, JobStatus.running])).group_by(Job.user_id)).all())
    out = []
    for u in db.scalars(select(User).order_by(User.created_at)).all():
        b = balance(db, u.id)
        sub = subscription(db, u.id)
        out.append({
            "user_id": str(u.id), "email": u.email, "name": u.name, "role": u.role.value, "is_active": u.is_active,
            "unlimited": u.is_admin, "plan_id": b.plan.id, "plan_name": b.plan.name, "plan_unlimited": b.unlimited, "source": sub.source,
            "status": sub.status, "period_end": b.period_end, "allowance": b.allowance, "used": round(b.used, 1),
            "credits": round(b.credits, 1), "left": round(b.total_left, 1),
            "minutes_30d": round(float(processed.get(u.id, 0)) / 60, 1), "jobs_30d": jobs.get(u.id, 0),
            "active_jobs": active.get(u.id, 0),
        })
    db.commit()
    return out


class ManualPlanIn(BaseModel):
    plan_id: str = Field(max_length=32)
    months: int = Field(default=1, ge=1, le=24)
    amount: str = Field(default="", max_length=40)       # what was paid, for your records ("MXN 350")
    note: str = Field(default="", max_length=200)


@router.post("/users/{user_id}/plan")
def set_plan(user_id: uuid.UUID, data: ManualPlanIn, request: Request, owner: User = Depends(require_owner),
             db: Session = Depends(get_db)):
    """Payment received by hand (e.g. WhatsApp transfer): activate a plan for N months."""
    target = db.get(User, user_id)
    plan = db.get(Plan, data.plan_id)
    if target is None or plan is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    sub = subscription(db, user_id)
    if sub.source == "stripe" and sub.stripe_subscription_id:
        raise HTTPException(status.HTTP_409_CONFLICT, "has_stripe_subscription")
    now = datetime.now(timezone.utc)
    if plan.id == "free":
        sub.plan_id, sub.source, sub.period_end = "free", "free", None
        sub.period_start = _month_start()
    else:
        # Renewing the same plan before it ends extends it; anything else starts a fresh period.
        end = sub.period_end if sub.period_end and sub.period_end.tzinfo else (
            sub.period_end.replace(tzinfo=timezone.utc) if sub.period_end else None)
        if sub.source == "manual" and sub.plan_id == plan.id and end and end > now:
            sub.period_end = period_after(end, data.months)
        else:
            sub.period_start, sub.period_end = now, period_after(now, data.months)
        sub.plan_id, sub.source, sub.status = plan.id, "manual", "active"
    activity.log(db, "manual_plan", owner.id, request, target=str(user_id), plan=plan.id, months=data.months,
                 amount=data.amount, note=data.note)
    db.commit()
    return {"plan_id": sub.plan_id, "period_end": sub.period_end}


class MinutesIn(BaseModel):
    minutes: int = Field(ge=-100000, le=100000)
    amount: str = Field(default="", max_length=40)
    note: str = Field(default="", max_length=200)


@router.post("/users/{user_id}/minutes")
def add_minutes(user_id: uuid.UUID, data: MinutesIn, request: Request, owner: User = Depends(require_owner),
                db: Session = Depends(get_db)):
    if db.get(User, user_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    if data.minutes == 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "zero")
    grant(db, user_id, data.minutes, "manual", f"manual:{uuid.uuid4()}",
          data.note or ("Minutos añadidos" if data.minutes > 0 else "Minutos retirados"))
    activity.log(db, "manual_minutes", owner.id, request, target=str(user_id), minutes=data.minutes,
                 amount=data.amount, note=data.note)
    db.commit()
    return {"left": round(balance(db, user_id).total_left, 1)}


@router.get("/jobs/active")
def active_jobs(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.execute(select(Job, User.email).join(User, User.id == Job.user_id)
                      .where(Job.status.in_([JobStatus.queued, JobStatus.running]))
                      .order_by(Job.created_at).limit(200)).all()
    return [{"id": str(j.id), "email": email, "title": j.title or j.original_filename or j.source_url,
             "source": j.source.value, "status": j.status.value, "stage": j.stage, "progress": j.progress,
             "created_at": j.created_at} for j, email in rows]


class PlanIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    price_label: str = Field(default="", max_length=40)
    price_cents: int = Field(default=0, ge=0, le=10_000_000)
    monthly_minutes: int = Field(ge=0, le=1_000_000)
    unlimited: bool = False
    voice_ai: bool = False
    live: bool = False
    ai: bool = True
    max_active_jobs: int = Field(default=2, ge=1, le=50)
    stripe_price_id: str | None = Field(default=None, max_length=64)
    active: bool = True
    sort: int = 0


class PackIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    minutes: int = Field(ge=1, le=1_000_000)
    price_label: str = Field(default="", max_length=40)
    price_cents: int = Field(default=0, ge=0, le=10_000_000)
    stripe_price_id: str | None = Field(default=None, max_length=64)
    active: bool = True




def _cols(obj, names):
    return {n: getattr(obj, n) for n in names}


@router.get("/plans")
def list_plans(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    return {
        "plans": [{"id": p.id, **_cols(p, PlanIn.model_fields)} for p in db.scalars(select(Plan).order_by(Plan.sort))],
        "packs": [{"id": k.id, **_cols(k, PackIn.model_fields)} for k in
                  db.scalars(select(CreditPack).order_by(CreditPack.minutes))],
    }


def _check_id(item_id: str):
    import re
    if not re.fullmatch(r"[a-z0-9_-]{1,32}", item_id):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_id")


@router.put("/plans/{plan_id}")
def save_plan(plan_id: str, data: PlanIn, request: Request, owner: User = Depends(require_owner),
              db: Session = Depends(get_db)):
    _check_id(plan_id)
    if plan_id == "free" and not data.active:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "free_required")
    p = db.get(Plan, plan_id) or Plan(id=plan_id)
    for k, v in data.model_dump().items():
        setattr(p, k, (v or None) if k == "stripe_price_id" else v)
    db.add(p)
    activity.log(db, "plan_saved", owner.id, request, plan=plan_id)
    db.commit()
    return {"id": plan_id}


@router.put("/packs/{pack_id}")
def save_pack(pack_id: str, data: PackIn, request: Request, owner: User = Depends(require_owner),
              db: Session = Depends(get_db)):
    _check_id(pack_id)
    k = db.get(CreditPack, pack_id) or CreditPack(id=pack_id)
    for f, v in data.model_dump().items():
        setattr(k, f, (v or None) if f == "stripe_price_id" else v)
    db.add(k)
    activity.log(db, "pack_saved", owner.id, request, pack=pack_id)
    db.commit()
    return {"id": pack_id}


def _costs(db: Session) -> dict:
    return {**DEFAULT_COSTS, **(get_setting(db, "costs", {}) or {})}


CONTACT_KEYS = ("whatsapp_group", "instagram", "tiktok", "youtube", "facebook", "email", "hero_video")


def contact(db: Session) -> dict:
    """Links shown on the support page and the landing (empty = "Próximamente")."""
    saved = get_setting(db, "contact", {}) or {}
    return {k: saved.get(k, "") for k in CONTACT_KEYS}


@router.get("/settings")
def get_app_settings(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    from app.config import get_settings
    return {"public_signup": signup_open(db), "costs": _costs(db), "contact": contact(db),
            "web_url_es": get_settings().web_url_es, "max_lives": max_lives(db),
            "live_slots": get_settings().live_worker_slots, "auto_delete_days": auto_delete_days(db),
            "currency_rates": currency_rates(db), "voice_ai": _voice_ai_admin(db)}


def _voice_ai_admin(db) -> dict:
    """Voz IA in the panel: is the key set, the monthly allowance per user, this month's use."""
    from sqlalchemy import func as f

    from app import voiceai
    from app.models import VoiceUsage
    month = voiceai._month_start()
    used = db.scalar(select(f.coalesce(f.sum(VoiceUsage.credits), 0)).where(VoiceUsage.created_at >= month)) or 0
    return {"ready": voiceai.configured(), "credits_per_user": voiceai.monthly_allowance(db), "used_month": int(used)}


class SettingsIn(BaseModel):
    public_signup: bool | None = None
    costs: dict[str, float] | None = None
    contact: dict[str, str] | None = None
    max_lives: int | None = None
    auto_delete_days: int | None = None
    currency_rates: dict[str, float] | None = None
    voice_ai_credits: int | None = Field(default=None, ge=0, le=10_000_000)


@router.put("/settings")
def put_app_settings(data: SettingsIn, request: Request, owner: User = Depends(require_owner),
                     db: Session = Depends(get_db)):
    if data.public_signup is not None:
        set_setting(db, "public_signup", data.public_signup)
    if data.voice_ai_credits is not None:
        set_setting(db, "voice_ai_credits", int(data.voice_ai_credits))
    if data.currency_rates is not None:
        clean = {k: float(v) for k, v in data.currency_rates.items() if k in DEFAULT_RATES and 0 < float(v) < 1e7}
        set_setting(db, "currency_rates", {**currency_rates(db), **clean})
    if data.auto_delete_days is not None:
        if data.auto_delete_days not in AUTO_DELETE_CHOICES:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "invalid_days")
        set_setting(db, "auto_delete_days", data.auto_delete_days)
    if data.max_lives is not None:
        from app.config import get_settings
        set_setting(db, "max_lives", max(1, min(int(data.max_lives), get_settings().live_worker_slots)))
    if data.costs is not None:
        clean = {k: max(0.0, float(v)) for k, v in data.costs.items() if k in DEFAULT_COSTS}
        set_setting(db, "costs", {**_costs(db), **clean})
    if data.contact is not None:
        out = {}
        for k in CONTACT_KEYS:
            v = (data.contact.get(k) or "").strip()[:300]
            if not v:
                out[k] = ""
            elif k == "email":
                if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", v):
                    raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_email")
                out[k] = v
            else:
                if not re.fullmatch(r"https://[^\s<>\"']+", v):
                    raise HTTPException(status.HTTP_400_BAD_REQUEST, "bad_link")
                out[k] = v
        set_setting(db, "contact", out)
    activity.log(db, "settings_saved", owner.id, request, **data.model_dump(exclude_none=True))
    db.commit()
    return get_app_settings(owner, db)


@router.get("/finance")
def finance(_: User = Depends(require_owner), db: Session = Depends(get_db)):
    """This month: estimated income (paid plans + packs), costs (server, AI...) and margin, in USD."""
    month = _month_start()
    costs = _costs(db)
    paid = db.execute(select(Plan.id, Plan.name, Plan.price_cents, Subscription.source, func.count())
                      .join(Subscription, Subscription.plan_id == Plan.id)
                      .where(Subscription.source.in_(("stripe", "manual")), Subscription.status == "active")
                      .group_by(Plan.id, Plan.name, Plan.price_cents, Subscription.source)).all()
    plans_income = sum(c * n for _, _, c, _, n in paid) / 100
    packs = {k.minutes: k.price_cents for k in db.scalars(select(CreditPack))}
    bought = db.execute(select(CreditEntry.minutes, func.count()).where(
        CreditEntry.kind == "purchase", CreditEntry.created_at >= month).group_by(CreditEntry.minutes)).all()
    packs_income = sum(packs.get(int(m), 0) * n for m, n in bought) / 100
    stripe_income = sum(c * n for _, _, c, src, n in paid if src == "stripe") / 100 + packs_income
    tok_in, tok_out = db.execute(select(func.coalesce(func.sum(AIUsage.input_tokens), 0),
                                        func.coalesce(func.sum(AIUsage.output_tokens), 0))
                                 .where(AIUsage.created_at >= month)).one()
    ai_cost = tok_in / 1e6 * costs["ai_per_million_input"] + tok_out / 1e6 * costs["ai_per_million_output"]
    fixed = costs["gpu_server"] + costs["storage"] + costs["domain_other"]
    fees = stripe_income * costs["stripe_percent"] / 100
    income = plans_income + packs_income
    processed = db.scalar(select(func.coalesce(func.sum(MediaAsset.duration), 0))
                          .where(MediaAsset.created_at >= month)) or 0
    total_cost = fixed + ai_cost + fees
    return {
        "month": month.strftime("%Y-%m"),
        "subscribers": [{"plan": n, "source": src, "count": c, "price": p / 100} for _, n, p, src, c in paid],
        "income": {"plans": round(plans_income, 2), "packs": round(packs_income, 2), "total": round(income, 2)},
        "costs": {"fixed": round(fixed, 2), "ai": round(ai_cost, 2), "payment_fees": round(fees, 2),
                  "total": round(total_cost, 2)},
        "margin": round(income - total_cost, 2),
        "minutes_processed": round(float(processed) / 60, 1),
        "cost_per_minute": round(total_cost / (float(processed) / 60), 4) if processed else None,
    }


class StoreIn(BaseModel):
    products: list[dict]


@router.get("/store")
def admin_store(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    from app.store import products
    return {"products": products(db)}


@router.put("/store")
def admin_store_save(data: StoreIn, request: Request, owner: User = Depends(require_owner),
                     db: Session = Depends(get_db)):
    from app.store import save
    items = save(db, data.products)
    activity.log(db, "store_updated", owner.id, request, count=len(items))
    db.commit()
    return {"products": items}


@router.get("/orders")
def admin_orders(status_filter: str | None = None, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    from app.models import StoreOrder
    q = select(StoreOrder, User.email).join(User, User.id == StoreOrder.user_id)
    if status_filter:
        q = q.where(StoreOrder.status == status_filter)
    rows = db.execute(q.order_by(StoreOrder.created_at.desc()).limit(200)).all()
    return [{"id": str(o.id), "email": email, "product_name": o.product_name, "price": o.price, "status": o.status,
             "note": o.note, "created_at": o.created_at.isoformat()} for o, email in rows]


class OrderPatch(BaseModel):
    status: str | None = None
    note: str | None = Field(default=None, max_length=500)


@router.patch("/orders/{order_id}")
def admin_order_update(order_id: uuid.UUID, data: OrderPatch, request: Request, admin: User = Depends(require_admin),
                       db: Session = Depends(get_db)):
    from app.models import StoreOrder
    o = db.get(StoreOrder, order_id)
    if o is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    if data.status is not None:
        if data.status not in ("pending", "paid", "delivered", "canceled"):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "invalid_status")
        o.status = data.status
    if data.note is not None:
        o.note = data.note.strip()
    activity.log(db, "order_updated", admin.id, request, order=str(o.id), status=o.status)
    db.commit()
    return {"id": str(o.id), "status": o.status, "note": o.note}
