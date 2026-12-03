from typing import List

from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.helpers import find_user_by_email, get_project_or_404, visible_projects
from app.api.params import DbId, PageNumber, PageSize, Search
from app.api.presenters import page_of, project_out
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Project, Task, User
from app.pbac.engine import authorize
from app.schemas.common import MessageResponse, Page
from app.schemas.project import MemberAdd, ProjectCreate, ProjectResponse, ProjectUpdate
from app.schemas.user import UserResponse

router = APIRouter(prefix="/projects", tags=["Projects"])


@router.post("", response_model=ProjectResponse)
def create_project(data: ProjectCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    authorize(user, "project:create")
    project = Project(**data.model_dump(), owner_id=user.id)
    project.members.append(user)  # the owner is always a member
    db.add(project)
    db.commit()
    db.refresh(project)
    return JSONResponse(content=jsonable_encoder(project_out(user, project)), status_code=status.HTTP_201_CREATED)


@router.get("", response_model=Page[ProjectResponse])
def list_projects(
    q: Search = None,
    page: PageNumber = 1,
    limit: PageSize = 20,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    """Projects the user may view, oldest first. Search matches name and description."""
    projects = visible_projects(db, user, q)
    shown = projects[(page - 1) * limit: page * limit]
    # Task counts for the whole page in one query, not one per project
    counts = dict(
        db.query(Task.project_id, func.count(Task.id))
        .filter(Task.project_id.in_([p.id for p in shown]))
        .group_by(Task.project_id)
        .all()
    )
    return page_of([project_out(user, p, counts.get(p.id, 0)) for p in shown], len(projects), page, limit)


@router.get("/{project_id}", response_model=ProjectResponse)
def get_project(project_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = get_project_or_404(db, project_id)
    authorize(user, "project:view", project)
    return project_out(user, project)


@router.put("/{project_id}", response_model=ProjectResponse)
def update_project(project_id: DbId, data: ProjectUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = get_project_or_404(db, project_id)
    authorize(user, "project:update", project)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(project, field, value)
    db.commit()
    db.refresh(project)
    return project_out(user, project)


@router.delete("/{project_id}")
def delete_project(project_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = get_project_or_404(db, project_id)
    authorize(user, "project:delete", project)
    db.delete(project)  # its tasks are deleted too (cascade)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{project_id}/members", response_model=List[UserResponse])
def list_members(project_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = get_project_or_404(db, project_id)
    authorize(user, "project:view", project)
    return project.members


def _add_member(db: Session, user: User, project_id: int, user_id=None, email=None) -> User:
    """Adds the user found by id or by email (case-insensitive). Adding an existing member changes nothing."""
    project = get_project_or_404(db, project_id)
    authorize(user, "project:add_member", project)  # before the lookup, so non-owners cannot probe accounts
    if email is not None:
        member = find_user_by_email(db, email)
        if member is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"No user found with email {email}")
    else:
        member = db.get(User, user_id)
        if member is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"No user found with ID {user_id}")
    if member not in project.members:
        project.members.append(member)
        db.commit()
    return member


@router.post("/{project_id}/members", response_model=UserResponse)
def add_member(project_id: DbId, data: MemberAdd, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Adds a member by email or by user id. Returns the member."""
    return _add_member(db, user, project_id, user_id=data.user_id, email=data.email)


# Older form of the call above, kept so existing clients keep working
@router.post("/{project_id}/members/{user_id}", response_model=MessageResponse)
def add_member_by_path_id(project_id: DbId, user_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _add_member(db, user, project_id, user_id=user_id)
    return {"message": "Member added"}


@router.delete("/{project_id}/members/{user_id}")
def remove_member(project_id: DbId, user_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = get_project_or_404(db, project_id)
    authorize(user, "project:remove_member", project)
    if user_id == project.owner_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The project owner cannot be removed")
    member = next((m for m in project.members if m.id == user_id), None)
    if member is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User is not a member of this project")
    # Assignees must be members, so this user's tasks in the project become unassigned
    for task in project.tasks:
        if task.assignee_id == user_id:
            task.assignee_id = None
    project.members.remove(member)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
