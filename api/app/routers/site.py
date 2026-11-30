"""Public site info: contact links for the landing and the support page."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.billing import auto_delete_days, currency_rates, signup_open
from app.config import get_settings
from app.db import get_db
from app.routers.admin_billing import contact

router = APIRouter(prefix="/site", tags=["site"])


@router.get("/store")
def store(db: Session = Depends(get_db)):
    """Products on sale (bought by WhatsApp)."""
    from app.store import products
    wa = "".join(c for c in (get_settings().whatsapp_number or "") if c.isdigit())
    return {"whatsapp": wa or None, "products": [p for p in products(db) if p.get("active")]}


@router.get("/info")
def site_info(db: Session = Depends(get_db)):
    wa = "".join(c for c in (get_settings().whatsapp_number or "") if c.isdigit())
    return {"whatsapp": wa or None, "public_signup": signup_open(db), "auto_delete_days": auto_delete_days(db),
            "currency_rates": currency_rates(db),
            **contact(db)}
