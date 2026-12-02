from dataclasses import dataclass
from datetime import date
from typing import List, Literal, Optional

from pydantic import BaseModel, ConfigDict

from app.schemas.common import LongText, NonBlank, UtcDateTime

TaskStatus = Literal["Todo", "In Progress", "Completed"]
TaskPriority = Literal["Low", "Medium", "High"]
IssueType = Literal["Task", "Bug", "Story"]
TaskTitle = NonBlank(200)


class TaskCreate(BaseModel):
    title: TaskTitle
    description: Optional[LongText] = ""
    status: TaskStatus = "Todo"
    priority: TaskPriority = "Medium"
    issue_type: IssueType = "Task"
    due_date: Optional[date] = None
    assignee_id: Optional[int] = None


# In the update schemas, "X = None" means the field may be omitted but not sent as null
class TaskUpdate(BaseModel):
    title: TaskTitle = None
    description: Optional[LongText] = None
    status: TaskStatus = None
    priority: TaskPriority = None
    issue_type: IssueType = None
    due_date: Optional[date] = None
    assignee_id: Optional[int] = None


class TaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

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
    # What the task still needs before it can be Completed (empty when nothing is missing)
    missing_for_completion: List[str] = []
    created_at: Optional[UtcDateTime] = None
    updated_at: Optional[UtcDateTime] = None
    # Actions the current user may take, from the PBAC engine
    allowed_actions: List[str] = []


class MyTaskResponse(TaskResponse):
    assigned_to_me: bool
    created_by_me: bool


@dataclass
class TaskFilters:
    """Search and filters for task lists. None means "do not filter"."""
    q: Optional[str] = None
    status: Optional[str] = None
    priority: Optional[str] = None
    assignee_id: Optional[int] = None
    project_id: Optional[int] = None
