import logging

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.helpers import find_user_by_email
from app.core.database import get_db
from app.core.security import create_access_token, get_current_user, hash_password, security, token_blacklist, verify_password
from app.models.models import User
from app.schemas.common import MessageResponse
from app.schemas.user import TokenResponse, UserLogin, UserRegister, UserResponse

router = APIRouter(prefix="/auth", tags=["Auth"])
logger = logging.getLogger("app.auth")


@router.post("/register", response_model=UserResponse)
def register(data: UserRegister, db: Session = Depends(get_db)):
    if find_user_by_email(db, data.email):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")
    user = User(name=data.name, email=data.email, hashed_password=hash_password(data.password), role=data.role or "member")
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # registered at the same moment by another request
        db.rollback()
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")
    db.refresh(user)
    logger.info("User %s registered", user.id)
    return JSONResponse(content=jsonable_encoder(UserResponse.model_validate(user)), status_code=status.HTTP_201_CREATED)


@router.post("/login", response_model=TokenResponse)
def login(data: UserLogin, db: Session = Depends(get_db)):
    """Unknown email and wrong password get the same message."""
    user = find_user_by_email(db, data.email)
    if not user or not verify_password(data.password, user.hashed_password):
        logger.warning("Failed login for %s", data.email)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    logger.info("User %s logged in", user.id)
    token = create_access_token({"sub": str(user.id)})
    return {"access_token": token, "token_type": "bearer"}


@router.post("/logout", response_model=MessageResponse)
def logout(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token_blacklist.add(credentials.credentials)
    return {"message": "Successfully logged out"}


@router.get("/me", response_model=UserResponse)
def get_me(user: User = Depends(get_current_user)):
    return user
