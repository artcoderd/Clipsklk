"""Clipeo para PC y Mac: the engine on the customer's computer.

One local user on a plan with no limits; the database is a SQLite file and the videos
stay in the customer's folders. Started by local_main.py (bundled in the desktop app).
"""
import logging

from sqlalchemy import inspect, select, text
from sqlalchemy.orm import Session

log = logging.getLogger(__name__)

LOCAL_EMAIL = "yo@clipeo.local"
LOCAL_PLAN = dict(id="local", name="Clipeo para PC y Mac", price_label="", price_cents=0, monthly_minutes=0,
                  unlimited=True, voice_ai=True, live=True, ai=True, max_active_jobs=3, active=False, sort=9)


def _add_missing_columns(engine) -> None:
    """New app versions may add columns; SQLite can add them in place (create_all doesn't)."""
    from app.db import Base
    insp = inspect(engine)
    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if not insp.has_table(table.name):
                continue
            have = {c["name"] for c in insp.get_columns(table.name)}
            for col in table.columns:
                if col.name in have:
                    continue
                ddl = col.type.compile(dialect=engine.dialect)
                default = ""
                if col.server_default is not None:
                    default = f" DEFAULT {col.server_default.arg.compile(dialect=engine.dialect) if hasattr(col.server_default.arg, 'compile') else repr(col.server_default.arg)}"
                elif not col.nullable:
                    default = " DEFAULT 0" if str(ddl).upper() in ("BOOLEAN", "INTEGER", "FLOAT") else " DEFAULT ''"
                conn.execute(text(f'ALTER TABLE "{table.name}" ADD COLUMN "{col.name}" {ddl}{default}'))
                log.info("added column %s.%s", table.name, col.name)


def local_user(db: Session):
    from app.models import User
    return db.scalar(select(User).where(User.email == LOCAL_EMAIL))


def setup() -> None:
    from app.billing import seed, set_setting
    from app.db import Base, SessionLocal, engine
    from app.models import Plan, Role, Subscription, User
    from app.security import hash_password
    import secrets

    Base.metadata.create_all(engine)
    _add_missing_columns(engine)
    db = SessionLocal()
    try:
        seed(db)
        plan = db.get(Plan, "local")
        if plan is None:
            db.add(Plan(**LOCAL_PLAN))
        else:
            for k, v in LOCAL_PLAN.items():
                setattr(plan, k, v)
        user = local_user(db)
        if user is None:
            user = User(email=LOCAL_EMAIL, password_hash=hash_password(secrets.token_urlsafe(24)), role=Role.user)
            db.add(user)
            db.flush()
        sub = db.scalar(select(Subscription).where(Subscription.user_id == user.id))
        if sub is None:
            db.add(Subscription(user_id=user.id, plan_id="local", source="manual", status="active"))
        else:
            sub.plan_id, sub.status = "local", "active"
        set_setting(db, "auto_delete_days", 0)     # their computer, their videos: never auto-delete
        db.commit()
    finally:
        db.close()
