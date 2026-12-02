from typing import Optional

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.params import DbId, OptionalId, PageNumber, PageSize, Search
from app.api.presenters import my_task_out, page_of, task_out
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User
from app.schemas.common import Page
from app.schemas.task import MyTaskResponse, TaskCreate, TaskFilters, TaskPriority, TaskResponse, TaskStatus, TaskUpdate
from app.services import task_service

router = APIRouter(tags=["Tasks"])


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
    filters = TaskFilters(q=q, status=status, priority=priority, project_id=project_id)
    tasks, total = task_service.list_my_tasks(db, user, filters, page, limit)
    return page_of([my_task_out(user, t) for t in tasks], total, page, limit)


@router.get("/tasks/{task_id}", response_model=TaskResponse)
def get_task(task_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return task_out(user, task_service.get_task(db, user, task_id))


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
    filters = TaskFilters(q=q, status=status, priority=priority, assignee_id=assignee_id)
    tasks, total = task_service.list_project_tasks(db, user, project_id, filters, page, limit)
    return page_of([task_out(user, t) for t in tasks], total, page, limit)


@router.post("/projects/{project_id}/tasks", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
def create_task(project_id: DbId, data: TaskCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return task_out(user, task_service.create_task(db, user, project_id, data))


@router.put("/projects/{project_id}/tasks/{task_id}", response_model=TaskResponse)
def update_task(project_id: DbId, task_id: DbId, data: TaskUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return task_out(user, task_service.update_task(db, user, project_id, task_id, data))


@router.delete("/projects/{project_id}/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(project_id: DbId, task_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    task_service.delete_task(db, user, project_id, task_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
