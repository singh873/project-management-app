from typing import List, Optional, Tuple

from sqlalchemy import func
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import BadRequestError, NotFoundError
from app.models.models import Project, User
from app.pbac.engine import authorize, is_allowed, is_superuser
from app.schemas.project import ProjectCreate, ProjectUpdate
from app.services.search import search


def get_project(db: Session, project_id: int) -> Project:
    project = db.get(Project, project_id)
    if project is None:
        raise NotFoundError("Project not found")
    return project


def create_project(db: Session, user: User, data: ProjectCreate) -> Project:
    authorize(user, "project:create")
    project = Project(name=data.name, description=data.description, owner_id=user.id)
    project.members.append(user)  # the owner is always a member
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


def list_projects(db: Session, user: User, q: Optional[str] = None) -> List[Project]:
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


def list_projects_page(db: Session, user: User, q: Optional[str], page: int, limit: int) -> Tuple[List[Project], int]:
    projects = list_projects(db, user, q)
    return projects[(page - 1) * limit: page * limit], len(projects)


def view_project(db: Session, user: User, project_id: int) -> Project:
    project = get_project(db, project_id)
    authorize(user, "project:view", project)
    return project


def update_project(db: Session, user: User, project_id: int, data: ProjectUpdate) -> Project:
    project = get_project(db, project_id)
    authorize(user, "project:update", project)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(project, field, value)
    db.commit()
    db.refresh(project)
    return project


def delete_project(db: Session, user: User, project_id: int) -> None:
    project = get_project(db, project_id)
    authorize(user, "project:delete", project)
    db.delete(project)  # its tasks are deleted too (cascade)
    db.commit()


def list_members(db: Session, user: User, project_id: int) -> List[User]:
    return view_project(db, user, project_id).members


def add_member(db: Session, user: User, project_id: int, user_id: Optional[int] = None, email: Optional[str] = None) -> User:
    """Adds the user found by id or by email (case-insensitive). Adding an existing member changes nothing."""
    project = get_project(db, project_id)
    authorize(user, "project:add_member", project)  # before the lookup, so non-owners cannot probe accounts
    if email is not None:
        member = db.query(User).filter(func.lower(User.email) == email.strip().lower()).first()  # same rule as auth_service.find_by_email
        if member is None:
            raise NotFoundError(f"No user found with email {email}")
    else:
        member = db.get(User, user_id)
        if member is None:
            raise NotFoundError(f"No user found with ID {user_id}")
    if member not in project.members:
        project.members.append(member)
        db.commit()
    return member


def remove_member(db: Session, user: User, project_id: int, user_id: int) -> None:
    project = get_project(db, project_id)
    authorize(user, "project:remove_member", project)
    if user_id == project.owner_id:
        raise BadRequestError("The project owner cannot be removed")
    member = next((m for m in project.members if m.id == user_id), None)
    if member is None:
        raise NotFoundError("User is not a member of this project")
    # Assignees must be members, so this user's tasks in the project become unassigned
    for task in project.tasks:
        if task.assignee_id == user_id:
            task.assignee_id = None
    project.members.remove(member)
    db.commit()
