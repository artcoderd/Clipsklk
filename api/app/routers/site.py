"""Public site info: contact links for the landing and the support page."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.billing import auto_delete_days, currency_rates, signup_open
from app.config import get_settings
from app.db import get_db
from app.deps import get_current_user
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


ORDER_STATUSES = ("pending", "paid", "delivered", "canceled")


def _order(o) -> dict:
    return {"id": str(o.id), "product_id": o.product_id, "product_name": o.product_name, "price": o.price,
            "status": o.status, "note": o.note, "created_at": o.created_at.isoformat()}


@router.post("/store/orders", status_code=201)
def create_order(data: dict, user=Depends(get_current_user), db: Session = Depends(get_db)):
    """«Comprar por WhatsApp»: the order is noted so the owner can follow it up."""
    from fastapi import HTTPException, status

    from sqlalchemy import func, select

    from app.models import StoreOrder
    from app.store import products
    product = next((p for p in products(db) if p["id"] == data.get("product_id") and p.get("active")), None)
    if product is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    pending = db.scalar(select(func.count()).select_from(StoreOrder).where(StoreOrder.user_id == user.id,
                                                                           StoreOrder.status == "pending"))
    if pending >= 10:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "too_many_orders")
    o = StoreOrder(user_id=user.id, product_id=product["id"], product_name=product["name"][:80],
                   price=product.get("price", "")[:40], status="pending", note="")
    db.add(o)
    db.commit()
    return _order(o)


@router.get("/store/orders")
def my_orders(user=Depends(get_current_user), db: Session = Depends(get_db)):
    from sqlalchemy import select

    from app.models import StoreOrder
    return [_order(o) for o in db.scalars(select(StoreOrder).where(StoreOrder.user_id == user.id)
                                          .order_by(StoreOrder.created_at.desc()).limit(50))]
