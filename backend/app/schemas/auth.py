from datetime import date, datetime, timezone
from pydantic import AfterValidator, BaseModel, EmailStr, StringConstraints, field_validator
from typing import Annotated, Generic, List, Literal, Optional, TypeVar

TaskStatus = Literal["Todo", "In Progress", "Completed"]
TaskPriority = Literal["Low", "Medium", "High"]
UserRole = Literal["member", "manager", "developer", "designer", "tester"]


def _not_blank(value: str) -> str:
    if not value.strip():
        raise ValueError("must not be empty")
    return value.strip()


# Names and titles are trimmed, and empty or whitespace-only values are rejected (422)
ProjectName = Annotated[str, StringConstraints(max_length=150), AfterValidator(_not_blank)]
TaskTitle = Annotated[str, StringConstraints(max_length=200), AfterValidator(_not_blank)]

# SQLite stores datetimes without a timezone. They are saved in UTC, so mark them as UTC in responses.
UtcDateTime = Annotated[datetime, AfterValidator(lambda d: d if d.tzinfo else d.replace(tzinfo=timezone.utc))]

T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    """Every paginated list endpoint returns this shape."""
    items: List[T]
    total: int
    page: int
    limit: int
    pages: int


class MessageResponse(BaseModel):
    message: str

class UserRegister(BaseModel):
    name: str
    email: EmailStr
    password: str
    role: Optional[UserRole] = None

    @field_validator("password")
    @classmethod
    def password_fits_bcrypt(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password must be at most 72 bytes")
        return value

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str
    class Config:
        from_attributes = True

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"

class ProjectCreate(BaseModel):
    name: ProjectName
    description: Optional[str] = ""

# In the update schemas, "str = None" means the field may be omitted but not sent as null.
class ProjectUpdate(BaseModel):
    name: ProjectName = None
    description: Optional[str] = None

class ProjectResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    owner_id: int
    # Actions the current user may take, from the PBAC engine
    created_at: Optional[UtcDateTime] = None
    updated_at: Optional[UtcDateTime] = None
    allowed_actions: List[str] = []
    class Config:
        from_attributes = True

class TaskCreate(BaseModel):
    title: TaskTitle
    description: Optional[str] = ""
    status: TaskStatus = "Todo"
    priority: TaskPriority = "Medium"
    issue_type: Optional[str] = "Task"
    due_date: Optional[date] = None
    assignee_id: Optional[int] = None

class TaskUpdate(BaseModel):
    title: TaskTitle = None
    description: Optional[str] = None
    status: TaskStatus = None
    priority: TaskPriority = None
    issue_type: str = None
    due_date: Optional[date] = None
    assignee_id: Optional[int] = None

class TaskResponse(BaseModel):
    id: int
    title: str
    description: Optional[str]
    status: str
    priority: str
    issue_type: str
    due_date: Optional[date]
    project_id: int
    created_by: int
    assignee_id: Optional[int]
    project_name: Optional[str] = None
    created_at: Optional[UtcDateTime] = None
    updated_at: Optional[UtcDateTime] = None
    allowed_actions: List[str] = []
    class Config:
        from_attributes = True

class MyTaskResponse(TaskResponse):
    assigned_to_me: bool
    created_by_me: bool
