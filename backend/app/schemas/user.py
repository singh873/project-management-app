from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, field_validator

from app.core.security import MAX_PASSWORD_BYTES
from app.schemas.common import NonBlank

MIN_PASSWORD_LENGTH = 8

UserRole = Literal["member", "manager", "developer", "designer", "tester"]


class UserRegister(BaseModel):
    name: NonBlank(100)
    email: EmailStr
    password: str
    role: Optional[UserRole] = None

    @field_validator("password")
    @classmethod
    def password_strength(cls, value: str) -> str:
        if len(value) < MIN_PASSWORD_LENGTH:
            raise ValueError(f"Password must be at least {MIN_PASSWORD_LENGTH} characters")
        if len(value.encode("utf-8")) > MAX_PASSWORD_BYTES:
            raise ValueError(f"Password must be at most {MAX_PASSWORD_BYTES} bytes")
        return value


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    role: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
