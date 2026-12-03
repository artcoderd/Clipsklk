from datetime import datetime, timezone

import segno
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import activity, ratelimit
from app.billing import signup_open
from app.config import get_settings
from app.db import get_db
from app.deps import get_current_user
from app.models import Invitation, Role, User
from app.schemas import (InvitationLookupOut, LoginIn, RegisterIn, TotpCodeIn,
                         TotpSetupOut, UserOut)
from app.security import (DUMMY_HASH, create_session_token, hash_password, hash_token,
                          new_totp_secret, totp_uri, verify_password, verify_totp)

router = APIRouter(prefix="/auth", tags=["auth"])


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _set_session(response: Response, user: User) -> None:
    s = get_settings()
    response.set_cookie(
        s.session_cookie_name,
        create_session_token(str(user.id)),
        max_age=s.session_ttl_hours * 3600,
        httponly=True,
        secure=s.is_production,
        samesite="lax",
        path="/",
    )


def _valid_invitation(db: Session, token: str) -> Invitation | None:
    inv = db.scalar(select(Invitation).where(Invitation.token_hash == hash_token(token)))
    if inv is None or inv.used_at or inv.revoked_at or _aware(inv.expires_at) < _now() \
            or (inv.uses or 0) >= (inv.max_uses or 1):
        return None
    return inv


@router.get("/config")
def public_config(db: Session = Depends(get_db)):
    wa = "".join(c for c in (get_settings().whatsapp_number or "") if c.isdigit())
    return {"public_signup": signup_open(db), "whatsapp": wa or None, "local": get_settings().local_mode}


@router.post("/local-session", response_model=UserOut)
def local_session(request: Request, response: Response, db: Session = Depends(get_db)):
    """PC/Mac app only: the desktop app that started this engine signs its one user in.
    It proves it with the secret it passed to the engine (no other program knows it)."""
    import hmac
    s = get_settings()
    given = request.headers.get("x-clipeo-local", "")
    if not (s.local_mode and s.local_secret and hmac.compare_digest(given, s.local_secret)):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    from app.local import local_user
    user = local_user(db)
    if user is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    _set_session(response, user)
    return user


@router.get("/invitations/{token}", response_model=InvitationLookupOut)
def lookup_invitation(token: str, db: Session = Depends(get_db)):
    inv = _valid_invitation(db, token)
    if inv is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "invitation_invalid")
    from app.routers.admin import _gift_text
    return InvitationLookupOut(email=inv.email, expires_at=inv.expires_at, gift=_gift_text(db, inv))


def _apply_gift(db: Session, inv: Invitation, user: User) -> None:
    """The plan and minutes the owner chose when inviting this person."""
    from app.billing import grant, period_after, subscription
    from app.models import Plan
    if inv.gift_plan_id and inv.gift_months > 0 and db.get(Plan, inv.gift_plan_id) is not None:
        sub = subscription(db, user.id)
        now = _now()
        sub.plan_id, sub.source, sub.status = inv.gift_plan_id, "manual", "active"
        sub.period_start, sub.period_end = now, period_after(now, inv.gift_months)
    if inv.gift_minutes > 0:
        grant(db, user.id, inv.gift_minutes, "manual", f"invite:{inv.id}:{user.id}", "Regalo de bienvenida")


@router.post("/register", response_model=UserOut, status_code=201)
def register(data: RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)):
    email = data.email.lower()
    role = Role.user
    inv = None
    if data.invitation_token:
        inv = _valid_invitation(db, data.invitation_token)
        if inv is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "invitation_invalid")
        if inv.email and inv.email.lower() != email:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "invitation_email_mismatch")
        role = inv.role if inv.role != Role.owner else Role.user
    elif not signup_open(db):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "invitation_required")

    if db.scalar(select(func.count()).select_from(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "email_taken")

    user = User(email=email, name=data.name.strip(), password_hash=hash_password(data.password), role=role)
    db.add(user)
    if inv is not None:
        inv.uses = (inv.uses or 0) + 1
        if inv.uses >= (inv.max_uses or 1):
            inv.used_at = _now()      # all its places are taken
    db.flush()
    if inv is not None:
        _apply_gift(db, inv, user)
    activity.log(db, "register", user.id, request, via="invitation" if inv else "public")
    db.commit()
    _set_session(response, user)
    return user


@router.post("/login", response_model=UserOut)
def login(data: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    email = data.email.lower()
    ip = activity.client_ip(request) or "unknown"
    if ratelimit.is_blocked("login-email", email) or ratelimit.is_blocked("login-ip", ip):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "too_many_attempts")

    user = db.scalar(select(User).where(User.email == email))
    ok = verify_password(data.password, user.password_hash if user else DUMMY_HASH)
    if not ok or user is None or not user.is_active:
        ratelimit.register_failure("login-email", email)
        ratelimit.register_failure("login-ip", ip)
        activity.log(db, "login_failed", user.id if user else None, request, email=email)
        db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid_credentials")

    if user.totp_enabled:
        if not data.totp_code:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "totp_required")
        if not verify_totp(user.totp_secret, data.totp_code):
            ratelimit.register_failure("login-email", email)
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "totp_invalid")

    ratelimit.reset("login-email", email)
    user.last_login_at = _now()
    activity.log(db, "login", user.id, request)
    db.commit()
    _set_session(response, user)
    return user


@router.post("/logout", status_code=204)
def logout(response: Response):
    response.delete_cookie(get_settings().session_cookie_name, path="/")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    out = UserOut.model_validate(user)
    out.local = get_settings().local_mode
    return out


@router.post("/2fa/setup", response_model=TotpSetupOut)
def totp_setup(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.totp_enabled:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "2fa_already_enabled")
    user.totp_secret = new_totp_secret()
    db.commit()
    uri = totp_uri(user.totp_secret, user.email)
    qr = segno.make(uri, error="m").svg_data_uri(scale=6, border=2, dark="#000000", light="#ffffff")
    return TotpSetupOut(secret=user.totp_secret, otpauth_uri=uri, qr_data_uri=qr)


@router.post("/2fa/enable", response_model=UserOut)
def totp_enable(data: TotpCodeIn, request: Request, user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    if user.totp_enabled:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "2fa_already_enabled")
    if not verify_totp(user.totp_secret, data.code):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "totp_invalid")
    user.totp_enabled = True
    activity.log(db, "2fa_enabled", user.id, request)
    db.commit()
    return user
