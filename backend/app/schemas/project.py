from datetime import date
from typing import Annotated, List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, model_validator

from app.schemas.common import LongText, NonBlank, UtcDateTime
from app.schemas.task import TaskPriority

ProjectName = NonBlank(150)


class ProjectCreate(BaseModel):
    name: ProjectName
    description: Optional[LongText] = ""
    priority: TaskPriority = "Medium"
    due_date: Optional[date] = None


# In the update schemas, "X = None" means the field may be omitted but not sent as null
class ProjectUpdate(BaseModel):
    name: ProjectName = None
    description: Optional[LongText] = None
    priority: TaskPriority = None
    due_date: Optional[date] = None


class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: Optional[str]
    priority: str = "Medium"
    due_date: Optional[date] = None
    owner_id: int
    created_at: Optional[UtcDateTime] = None
    updated_at: Optional[UtcDateTime] = None
    owner_name: Optional[str] = None
    member_count: int = 0
    task_count: int = 0
    # Actions the current user may take, from the PBAC engine
    allowed_actions: List[str] = []


class MemberAdd(BaseModel):
    """The user to add, given by exactly one of email or user_id."""
    email: Optional[EmailStr] = None
    user_id: Optional[Annotated[int, Field(ge=1, le=2**63 - 1)]] = None

    @model_validator(mode="after")
    def exactly_one(self):
        if (self.email is None) == (self.user_id is None):
            raise ValueError("Provide either an email or a user_id")
        return self
