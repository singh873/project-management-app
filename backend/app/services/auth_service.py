import logging

from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.exceptions import BadRequestError, UnauthorizedError
from app.core.security import create_access_token, hash_password, token_blacklist, verify_password
from app.models.models import User
from app.schemas.user import UserLogin, UserRegister

logger = logging.getLogger("app.auth")


def find_by_email(db: Session, email: str):
    """Emails are compared without regard to upper/lower case."""
    return db.query(User).filter(func.lower(User.email) == email.strip().lower()).first()


def register(db: Session, data: UserRegister) -> User:
    if find_by_email(db, data.email):
        raise BadRequestError("Email already registered")
    user = User(name=data.name, email=data.email, hashed_password=hash_password(data.password), role=data.role or "member")
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # registered at the same moment by another request
        db.rollback()
        raise BadRequestError("Email already registered")
    db.refresh(user)
    logger.info("User %s registered", user.id)
    return user


def login(db: Session, data: UserLogin) -> str:
    """Returns an access token. Unknown email and wrong password get the same message."""
    user = find_by_email(db, data.email)
    if not user or not verify_password(data.password, user.hashed_password):
        logger.warning("Failed login for %s", data.email)
        raise UnauthorizedError("Invalid email or password")
    logger.info("User %s logged in", user.id)
    return create_access_token({"sub": str(user.id)})


def logout(token: str) -> None:
    token_blacklist.add(token)


def ensure_admin(db: Session) -> None:
    """Creates the admin from ADMIN_EMAIL / ADMIN_PASSWORD if both are set and it does not exist yet.
    An existing account is never changed."""
    if not (settings.ADMIN_EMAIL and settings.ADMIN_PASSWORD):
        return
    if find_by_email(db, settings.ADMIN_EMAIL):
        return
    db.add(User(name=settings.ADMIN_NAME, email=settings.ADMIN_EMAIL, hashed_password=hash_password(settings.ADMIN_PASSWORD)))
    db.commit()
    logger.info("Created admin account %s", settings.ADMIN_EMAIL)
