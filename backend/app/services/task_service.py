from types import SimpleNamespace
from typing import List, Optional, Tuple

from sqlalchemy import or_
from sqlalchemy.orm import Query, Session

from app.core.exceptions import BadRequestError, NotFoundError
from app.models.models import Project, Task, User
from app.pbac.engine import authorize, is_allowed
from app.schemas.task import TaskCreate, TaskFilters, TaskUpdate
from app.services.project_service import get_project

# Fields the completion policy looks at, read from the stored task before a change is applied
TASK_FIELDS = ("title", "description", "status", "priority", "due_date", "assignee_id", "created_by")


def _contains(text: str) -> str:
    """LIKE pattern for a plain-text search: % and _ in the text are matched literally."""
    escaped = text.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def _search(query: Query, q: Optional[str], *columns) -> Query:
    if q and q.strip():
        pattern = _contains(q)
        query = query.filter(or_(*(column.ilike(pattern, escape="\\") for column in columns)))
    return query


def _filter(query: Query, filters: TaskFilters) -> Query:
    if filters.status:
        query = query.filter(Task.status == filters.status)
    if filters.priority:
        query = query.filter(Task.priority == filters.priority)
    if filters.assignee_id:
        query = query.filter(Task.assignee_id == filters.assignee_id)
    if filters.project_id:
        query = query.filter(Task.project_id == filters.project_id)
    return query


def _validate_assignee(project: Project, assignee_id: Optional[int]) -> None:
    if assignee_id is not None and all(m.id != assignee_id for m in project.members):
        raise BadRequestError("Assignee must be a member of this project")


def _authorize_completion(user: User, project: Project, state: dict) -> None:
    """Completing is checked on the task as it would be after the change."""
    if state.get("status") == "Completed":
        authorize(user, "task:complete", SimpleNamespace(**state, project=project))


def _get_project_task(db: Session, project_id: int, task_id: int) -> Task:
    get_project(db, project_id)
    task = db.query(Task).filter(Task.id == task_id, Task.project_id == project_id).first()
    if task is None:
        raise NotFoundError("Task not found")
    return task


def list_project_tasks(db: Session, user: User, project_id: int, filters: TaskFilters, page: int, limit: int) -> Tuple[List[Task], int]:
    """A page of a project's tasks, oldest first, and the total number that match."""
    project = get_project(db, project_id)
    authorize(user, "task:view", project)
    query = db.query(Task).filter(Task.project_id == project_id)
    query = _filter(_search(query, filters.q, Task.title, Task.description), filters)
    total = query.count()
    tasks = query.order_by(Task.id).offset((page - 1) * limit).limit(limit).all()
    return tasks, total


def list_my_tasks(db: Session, user: User, filters: TaskFilters, page: int, limit: int) -> Tuple[List[Task], int]:
    """Tasks assigned to or created by the user, across projects: unfinished first, then by due date.

    Visibility is decided by the policy engine for each task. The candidates are only this user's
    own tasks, so filtering them in Python before paginating stays small.
    """
    query = db.query(Task).join(Project).filter(or_(Task.assignee_id == user.id, Task.created_by == user.id))
    query = _filter(_search(query, filters.q, Task.title, Task.description, Project.name), filters)
    query = query.order_by(Task.status == "Completed", Task.due_date.is_(None), Task.due_date, Task.id)
    visible = [t for t in query.all() if is_allowed(user, "task:view", t)]
    return visible[(page - 1) * limit: page * limit], len(visible)


def get_task(db: Session, user: User, task_id: int) -> Task:
    task = db.get(Task, task_id)
    if task is None:
        raise NotFoundError("Task not found")
    authorize(user, "task:view", task)
    return task


def create_task(db: Session, user: User, project_id: int, data: TaskCreate) -> Task:
    project = get_project(db, project_id)
    authorize(user, "task:create", project)
    _validate_assignee(project, data.assignee_id)
    fields = data.model_dump()
    _authorize_completion(user, project, {**fields, "created_by": user.id})
    task = Task(**fields, project_id=project_id, created_by=user.id)
    db.add(task)
    db.commit()
    db.refresh(task)
    return task


def update_task(db: Session, user: User, project_id: int, task_id: int, data: TaskUpdate) -> Task:
    task = _get_project_task(db, project_id, task_id)
    authorize(user, "task:update", task)
    changes = data.model_dump(exclude_unset=True)
    _validate_assignee(task.project, changes.get("assignee_id"))
    _authorize_completion(user, task.project, {**{f: getattr(task, f) for f in TASK_FIELDS}, **changes})
    for field, value in changes.items():
        setattr(task, field, value)
    db.commit()
    db.refresh(task)
    return task


def delete_task(db: Session, user: User, project_id: int, task_id: int) -> None:
    task = _get_project_task(db, project_id, task_id)
    authorize(user, "task:delete", task)
    db.delete(task)
    db.commit()
