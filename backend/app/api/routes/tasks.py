from types import SimpleNamespace
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from sqlalchemy import or_
from sqlalchemy.orm import Session, contains_eager, selectinload

from app.api.helpers import filter_tasks, get_project_or_404, get_project_task_or_404, search
from app.api.params import DbId, OptionalId, PageNumber, PageSize, Search
from app.api.presenters import my_task_out, page_of, task_out
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Project, Task, User
from app.pbac.engine import authorize, is_allowed
from app.schemas.common import Page
from app.schemas.task import MyTaskResponse, TaskCreate, TaskPriority, TaskResponse, TaskStatus, TaskUpdate

router = APIRouter(tags=["Tasks"])

# Fields the completion policy looks at, read from the stored task before a change is applied
TASK_FIELDS = ("title", "description", "status", "priority", "due_date", "assignee_id", "created_by")


def _check_assignee(project: Project, assignee_id: Optional[int]) -> None:
    if assignee_id is not None and all(m.id != assignee_id for m in project.members):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Assignee must be a member of this project")


def _authorize_completion(user: User, project: Project, state: dict) -> None:
    """Completing is checked on the task as it would be after the change."""
    if state.get("status") == "Completed":
        authorize(user, "task:complete", SimpleNamespace(**state, project=project))


# Declared before /tasks/{task_id} so "my" is not read as an id
@router.get("/tasks/my", response_model=Page[MyTaskResponse])
def list_my_tasks(
    q: Search = None,
    status: Optional[TaskStatus] = None,
    priority: Optional[TaskPriority] = None,
    project_id: OptionalId = None,
    page: PageNumber = 1,
    limit: PageSize = 20,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    """Tasks assigned to or created by the user, across projects. Search matches title, description and project name.

    Unfinished tasks come first, then by due date with undated tasks last.
    """
    # Each task's project and its members are loaded with the tasks, not one query per task
    query = (
        db.query(Task)
        .join(Project)
        .options(contains_eager(Task.project).selectinload(Project.members))
        .filter(or_(Task.assignee_id == user.id, Task.created_by == user.id))
    )
    query = search(query, q, Task.title, Task.description, Project.name)
    query = filter_tasks(query, status, priority, project_id=project_id)
    query = query.order_by(Task.status == "Completed", Task.due_date.is_(None), Task.due_date, Task.id)
    # The policy engine decides visibility per task; the candidates are only this user's own tasks
    visible = [t for t in query.all() if is_allowed(user, "task:view", t)]
    shown = visible[(page - 1) * limit: page * limit]
    return page_of([my_task_out(user, t) for t in shown], len(visible), page, limit)


@router.get("/tasks/{task_id}", response_model=TaskResponse)
def get_task(task_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    task = db.get(Task, task_id)
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    authorize(user, "task:view", task)
    return task_out(user, task)


@router.get("/projects/{project_id}/tasks", response_model=Page[TaskResponse])
def list_project_tasks(
    project_id: DbId,
    q: Search = None,
    status: Optional[TaskStatus] = None,
    priority: Optional[TaskPriority] = None,
    assignee_id: OptionalId = None,
    page: PageNumber = 1,
    limit: PageSize = 20,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    """A project's tasks, oldest first. Search matches title and description."""
    project = get_project_or_404(db, project_id)
    authorize(user, "task:view", project)
    query = db.query(Task).filter(Task.project_id == project_id)
    query = filter_tasks(search(query, q, Task.title, Task.description), status, priority, assignee_id=assignee_id)
    total = query.count()
    tasks = query.order_by(Task.id).offset((page - 1) * limit).limit(limit).all()
    return page_of([task_out(user, t) for t in tasks], total, page, limit)


@router.post("/projects/{project_id}/tasks", response_model=TaskResponse)
def create_task(project_id: DbId, data: TaskCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = get_project_or_404(db, project_id)
    authorize(user, "task:create", project)
    _check_assignee(project, data.assignee_id)
    fields = data.model_dump()
    _authorize_completion(user, project, {**fields, "created_by": user.id})
    task = Task(**fields, project_id=project_id, created_by=user.id)
    db.add(task)
    db.commit()
    db.refresh(task)
    return JSONResponse(content=jsonable_encoder(task_out(user, task)), status_code=status.HTTP_201_CREATED)


@router.put("/projects/{project_id}/tasks/{task_id}", response_model=TaskResponse)
def update_task(project_id: DbId, task_id: DbId, data: TaskUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    task = get_project_task_or_404(db, project_id, task_id)
    authorize(user, "task:update", task)
    changes = data.model_dump(exclude_unset=True)
    _check_assignee(task.project, changes.get("assignee_id"))
    _authorize_completion(user, task.project, {**{f: getattr(task, f) for f in TASK_FIELDS}, **changes})
    for field, value in changes.items():
        setattr(task, field, value)
    db.commit()
    db.refresh(task)
    return task_out(user, task)


@router.delete("/projects/{project_id}/tasks/{task_id}")
def delete_task(project_id: DbId, task_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    task = get_project_task_or_404(db, project_id, task_id)
    authorize(user, "task:delete", task)
    db.delete(task)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
