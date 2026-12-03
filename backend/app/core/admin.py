import logging

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_password
from app.models.models import User

logger = logging.getLogger("app.auth")


def ensure_admin(db: Session) -> None:
    """Runs at startup. Creates the admin from ADMIN_EMAIL / ADMIN_PASSWORD if both are set and it
    does not exist yet. An existing account is never changed."""
    if not (settings.ADMIN_EMAIL and settings.ADMIN_PASSWORD):
        return
    if db.query(User).filter(func.lower(User.email) == settings.ADMIN_EMAIL.strip().lower()).first():
        return
    db.add(User(name=settings.ADMIN_NAME, email=settings.ADMIN_EMAIL, hashed_password=hash_password(settings.ADMIN_PASSWORD)))
    db.commit()
    logger.info("Created admin account %s", settings.ADMIN_EMAIL)
