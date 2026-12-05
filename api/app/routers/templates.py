"""«Mis plantillas»: a user's saved combination of subtitle style, frame (with
its texts and colour), music and start sound."""
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import User, UserTemplate
from app.render_options import validate_render
from app.schemas import RenderOptions, TemplateIn, TemplateOut

router = APIRouter(prefix="/templates", tags=["templates"])
MAX_TEMPLATES = 30


@router.get("", response_model=list[TemplateOut])
def list_templates(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(UserTemplate).where(UserTemplate.user_id == user.id)
                      .order_by(UserTemplate.created_at.desc())).all()


@router.post("", response_model=TemplateOut, status_code=201)
def save_template(data: TemplateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if db.scalar(select(func.count()).select_from(UserTemplate).where(UserTemplate.user_id == user.id)) >= MAX_TEMPLATES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "templates_full")
    # The same checks as a project's render options (only the user's own or Clipeo's files).
    checked = validate_render(db, user.id, RenderOptions(**data.data.model_dump()))
    keep = {k: checked.get(k) for k in data.data.model_dump()}
    tpl = UserTemplate(user_id=user.id, name=data.name.strip(), data=keep)
    db.add(tpl)
    db.commit()
    return tpl


@router.delete("/{template_id}", status_code=204)
def delete_template(template_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    tpl = db.get(UserTemplate, template_id)
    if tpl is None or tpl.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "not_found")
    db.delete(tpl)
    db.commit()
