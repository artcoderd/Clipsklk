import uuid

from fastapi import Request
from sqlalchemy.orm import Session

from app.models import ActivityLog


def client_ip(request: Request | None) -> str | None:
    if request is None:
        return None
    # Through the Spain entry (es.clipeo.us) every visitor arrives from that server's
    # address: it sends the real one, signed with the shared secret.
    from app.config import get_settings
    secret = get_settings().edge_secret
    if secret and request.headers.get("x-edge-secret") == secret and request.headers.get("x-real-client-ip"):
        return request.headers["x-real-client-ip"].strip()
    fwd = request.headers.get("cf-connecting-ip") or request.headers.get("x-forwarded-for")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else None


def log(db: Session, action: str, user_id: uuid.UUID | None = None,
        request: Request | None = None, **detail) -> None:
    db.add(ActivityLog(user_id=user_id, action=action, detail=detail, ip=client_ip(request)))
