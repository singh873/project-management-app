"""Small query helpers shared by several routes. Business logic lives in the route functions;
permission decisions always go through app.pbac (authorize / is_allowed)."""
from typing import List, Optional

from fastapi import HTTPException, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Query, Session, selectinload

from app.models.models import Project, Task, User
from app.pbac.engine import is_allowed, is_superuser


def contains(text: str) -> str:
    """LIKE pattern for a plain-text search: % and _ in the text are matched literally."""
    escaped = text.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def search(query: Query, q: Optional[str], *columns) -> Query:
    """Keeps rows where any of the columns contains q (case-insensitive). A blank q changes nothing."""
    if q and q.strip():
        pattern = contains(q)
        query = query.filter(or_(*(column.ilike(pattern, escape="\\") for column in columns)))
    return query


def find_user_by_email(db: Session, email: str) -> Optional[User]:
    """Emails are compared without regard to upper/lower case."""
    return db.query(User).filter(func.lower(User.email) == email.strip().lower()).first()


def get_project_or_404(db: Session, project_id: int) -> Project:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return project


def get_project_task_or_404(db: Session, project_id: int, task_id: int) -> Task:
    """A task, which must belong to the given project."""
    get_project_or_404(db, project_id)
    task = db.query(Task).filter(Task.id == task_id, Task.project_id == project_id).first()
    if task is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Task not found")
    return task


def visible_projects(db: Session, user: User, q: Optional[str] = None) -> List[Project]:
    """Every project the user may view, oldest first, optionally filtered by name or description.

    The policy engine decides visibility for each project. As an optimization, the SQL query first
    narrows the rows to projects the user is a member of, because project:view requires membership
    (or superuser). If that policy changes, update this filter too. Members are loaded in one extra
    query (selectinload), so the policy checks do not query once per project.
    """
    query = db.query(Project).options(selectinload(Project.members))
    if not is_superuser(user):
        query = query.filter(Project.members.any(User.id == user.id))
    query = search(query, q, Project.name, Project.description)
    return [p for p in query.order_by(Project.id).all() if is_allowed(user, "project:view", p)]


def filter_tasks(query: Query, status_: Optional[str] = None, priority: Optional[str] = None,
                 assignee_id: Optional[int] = None, project_id: Optional[int] = None) -> Query:
    """Applies the optional task filters. None means "do not filter"."""
    if status_:
        query = query.filter(Task.status == status_)
    if priority:
        query = query.filter(Task.priority == priority)
    if assignee_id:
        query = query.filter(Task.assignee_id == assignee_id)
    if project_id:
        query = query.filter(Task.project_id == project_id)
    return query
