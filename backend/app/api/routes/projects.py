from typing import List

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.params import DbId, PageNumber, PageSize, Search
from app.api.presenters import page_of, project_out
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User
from app.schemas.common import MessageResponse, Page
from app.schemas.project import MemberAdd, ProjectCreate, ProjectResponse, ProjectUpdate
from app.schemas.user import UserResponse
from app.services import project_service

router = APIRouter(prefix="/projects", tags=["Projects"])


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def create_project(data: ProjectCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return project_out(user, project_service.create_project(db, user, data))


@router.get("", response_model=Page[ProjectResponse])
def list_projects(
    q: Search = None,
    page: PageNumber = 1,
    limit: PageSize = 20,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    """Projects the user may view, oldest first. Search matches name and description."""
    projects, total = project_service.list_projects_page(db, user, q, page, limit)
    return page_of([project_out(user, p) for p in projects], total, page, limit)


@router.get("/{project_id}", response_model=ProjectResponse)
def get_project(project_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return project_out(user, project_service.view_project(db, user, project_id))


@router.put("/{project_id}", response_model=ProjectResponse)
def update_project(project_id: DbId, data: ProjectUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return project_out(user, project_service.update_project(db, user, project_id, data))


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project_service.delete_project(db, user, project_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{project_id}/members", response_model=List[UserResponse])
def list_members(project_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return project_service.list_members(db, user, project_id)


@router.post("/{project_id}/members", response_model=UserResponse)
def add_member(project_id: DbId, data: MemberAdd, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Adds a member by email or by user id. Returns the member."""
    return project_service.add_member(db, user, project_id, user_id=data.user_id, email=data.email)


# Older form of the call above, kept so existing clients keep working
@router.post("/{project_id}/members/{user_id}", response_model=MessageResponse)
def add_member_by_path_id(project_id: DbId, user_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project_service.add_member(db, user, project_id, user_id=user_id)
    return {"message": "Member added"}


@router.delete("/{project_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(project_id: DbId, user_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project_service.remove_member(db, user, project_id, user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
