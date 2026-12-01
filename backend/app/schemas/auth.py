from datetime import date
from pydantic import BaseModel, EmailStr, field_validator
from typing import Literal, Optional

TaskStatus = Literal["Todo", "In Progress", "Completed"]
TaskPriority = Literal["Low", "Medium", "High"]
UserRole = Literal["member", "manager", "developer", "designer", "tester"]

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
    name: str
    description: Optional[str] = ""

# In the update schemas, "str = None" means the field may be omitted but not sent as null.
class ProjectUpdate(BaseModel):
    name: str = None
    description: Optional[str] = None

class ProjectResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    owner_id: int
    class Config:
        from_attributes = True

class TaskCreate(BaseModel):
    title: str
    description: Optional[str] = ""
    status: TaskStatus = "Todo"
    priority: TaskPriority = "Medium"
    issue_type: Optional[str] = "Task"
    due_date: Optional[date] = None
    assignee_id: Optional[int] = None

class TaskUpdate(BaseModel):
    title: str = None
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
    class Config:
        from_attributes = True

class MyTaskResponse(TaskResponse):
    project_name: str
    assigned_to_me: bool
    created_by_me: bool
