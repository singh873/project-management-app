from math import ceil
from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import or_
from sqlalchemy.orm import Session
from types import SimpleNamespace
from typing import Annotated, List, Optional
from app.core.database import get_db
from app.core.security import (
    hash_password, verify_password, create_access_token,
    get_current_user, security, token_blacklist
)
from app.pbac.engine import authorize, is_allowed, project_actions, task_actions
from app.models.models import User, Project, Task
from app.schemas.auth import (
    UserRegister, UserLogin, UserResponse, TokenResponse,
    ProjectCreate, ProjectUpdate, ProjectResponse,
    TaskCreate, TaskUpdate, TaskResponse, MyTaskResponse,
    Page, MessageResponse, TaskStatus, TaskPriority
)

router = APIRouter(prefix="/api", tags=["API"])

# SQLite integers are 64-bit. Larger ids would raise an OverflowError instead of a 422.
DbId = Annotated[int, Path(le=2**63 - 1)]
PageNumber = Annotated[int, Query(ge=1, le=1_000_000, description="1-based page number")]
PageSize = Annotated[int, Query(ge=1, le=100, description="Items per page (max 100)")]
Search = Annotated[Optional[str], Query(max_length=200, description="Case-insensitive text search")]

TASK_FIELDS = ("title", "description", "status", "priority", "due_date", "assignee_id", "created_by")

def project_out(user: User, project: Project) -> ProjectResponse:
    return ProjectResponse.model_validate(project).model_copy(update={"allowed_actions": project_actions(user, project)})

def task_out(user: User, task: Task) -> TaskResponse:
    return TaskResponse.model_validate(task).model_copy(
        update={"project_name": task.project.name, "allowed_actions": task_actions(user, task)}
    )

def page_of(items: list, total: int, page: int, limit: int) -> dict:
    return {"items": items, "total": total, "page": page, "limit": limit, "pages": ceil(total / limit)}

def contains(text: str):
    """LIKE pattern for a plain-text search: % and _ in the text are matched literally."""
    escaped = text.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"

def authorize_completion(user: User, project: Project, state: dict):
    """Completing is checked on the task as it would be after the change."""
    if state.get("status") == "Completed":
        authorize(user, "task:complete", SimpleNamespace(**state, project=project))

# --- AUTH ROUTES ---
@router.post("/auth/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register(data: UserRegister, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == data.email).first():
        raise HTTPException(400, "Email already registered")
    new_user = User(name=data.name, email=data.email, hashed_password=hash_password(data.password), role=data.role or "member")
    db.add(new_user); db.commit(); db.refresh(new_user)
    return new_user

@router.post("/auth/login", response_model=TokenResponse)
def login(data: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == data.email).first()
    if not user or not verify_password(data.password, user.hashed_password):
        raise HTTPException(401, "Invalid email or password")
    return {"access_token": create_access_token({"sub": str(user.id)}), "token_type": "bearer"}

@router.post("/auth/logout", response_model=MessageResponse)
def logout(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token_blacklist.add(credentials.credentials)
    return {"message": "Successfully logged out"}

@router.get("/auth/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user

# --- PROJECT ROUTES ---
@router.post("/projects", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
def create_project(data: ProjectCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    authorize(user, "project:create")
    project = Project(name=data.name, description=data.description, owner_id=user.id)
    project.members.append(user)
    db.add(project); db.commit(); db.refresh(project)
    return project_out(user, project)

@router.get("/projects", response_model=List[ProjectResponse])
def get_projects(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return [project_out(user, p) for p in db.query(Project).all() if is_allowed(user, "project:view", p)]

@router.get("/projects/{project_id}", response_model=ProjectResponse)
def get_project(project_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project: raise HTTPException(404, "Project not found")
    authorize(user, "project:view", project)
    return project_out(user, project)

@router.put("/projects/{project_id}", response_model=ProjectResponse)
def update_project(project_id: DbId, data: ProjectUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project: raise HTTPException(404, "Project not found")
    authorize(user, "project:update", project)
    for k, v in data.model_dump(exclude_unset=True).items(): setattr(project, k, v)
    db.commit(); db.refresh(project)
    return project_out(user, project)

@router.delete("/projects/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(project_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project: raise HTTPException(404, "Project not found")
    authorize(user, "project:delete", project)
    db.delete(project); db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

@router.get("/projects/{project_id}/members", response_model=List[UserResponse])
def get_members(project_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project: raise HTTPException(404, "Project not found")
    authorize(user, "project:view", project)
    return project.members

@router.post("/projects/{project_id}/members/{user_id}", response_model=MessageResponse)
def add_member(project_id: DbId, user_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    member = db.query(User).filter(User.id == user_id).first()
    if not project or not member: raise HTTPException(404, "Not found")
    authorize(user, "project:add_member", project)
    if member not in project.members: project.members.append(member); db.commit()
    return {"message": "Member added"}

@router.delete("/projects/{project_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(project_id: DbId, user_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project: raise HTTPException(404, "Project not found")
    authorize(user, "project:remove_member", project)
    if user_id == project.owner_id: raise HTTPException(400, "The project owner cannot be removed")
    member = next((m for m in project.members if m.id == user_id), None)
    if not member: raise HTTPException(404, "User is not a member of this project")
    # Assignees must be members, so unassign this user's tasks in the project
    for task in project.tasks:
        if task.assignee_id == user_id: task.assignee_id = None
    project.members.remove(member)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

# --- TASK ROUTES ---
def validate_assignee(project: Project, assignee_id: Optional[int]):
    if assignee_id is not None and all(m.id != assignee_id for m in project.members):
        raise HTTPException(400, "Assignee must be a member of this project")

@router.get("/tasks/my", response_model=Page[MyTaskResponse])
def get_my_tasks(
    q: Search = None,
    status: Optional[TaskStatus] = None,
    priority: Optional[TaskPriority] = None,
    project_id: Annotated[Optional[int], Query(ge=1, le=2**63 - 1)] = None,
    page: PageNumber = 1,
    limit: PageSize = 20,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    """Tasks assigned to or created by the user, across projects. Search matches title, description and project name.

    Unfinished tasks come first, then by due date with undated tasks last.
    """
    query = db.query(Task).join(Project).filter(or_(Task.assignee_id == user.id, Task.created_by == user.id))
    if q and q.strip():
        pattern = contains(q)
        query = query.filter(or_(Task.title.ilike(pattern, escape="\\"), Task.description.ilike(pattern, escape="\\"), Project.name.ilike(pattern, escape="\\")))
    if status: query = query.filter(Task.status == status)
    if priority: query = query.filter(Task.priority == priority)
    if project_id: query = query.filter(Task.project_id == project_id)
    query = query.order_by(Task.status == "Completed", Task.due_date.is_(None), Task.due_date, Task.id)
    # Visibility is decided by the policy engine. The candidates are only this user's own tasks,
    # so filtering them in Python before paginating stays small.
    visible = [t for t in query.all() if is_allowed(user, "task:view", t)]
    items = [
        {**task_out(user, t).model_dump(), "assigned_to_me": t.assignee_id == user.id, "created_by_me": t.created_by == user.id}
        for t in visible[(page - 1) * limit: page * limit]
    ]
    return page_of(items, len(visible), page, limit)

@router.get("/tasks/{task_id}", response_model=TaskResponse)
def get_task(task_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task: raise HTTPException(404, "Task not found")
    authorize(user, "task:view", task)
    return task_out(user, task)

@router.post("/projects/{project_id}/tasks", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
def create_task(project_id: DbId, data: TaskCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project: raise HTTPException(404, "Project not found")
    authorize(user, "task:create", project)
    validate_assignee(project, data.assignee_id)
    fields = data.model_dump()
    authorize_completion(user, project, {**fields, "created_by": user.id})
    task = Task(**fields, project_id=project_id, created_by=user.id)
    db.add(task); db.commit(); db.refresh(task)
    return task_out(user, task)

@router.get("/projects/{project_id}/tasks", response_model=Page[TaskResponse])
def get_tasks(
    project_id: DbId,
    q: Search = None,
    status: Optional[TaskStatus] = None,
    priority: Optional[TaskPriority] = None,
    assignee_id: Annotated[Optional[int], Query(ge=1, le=2**63 - 1)] = None,
    page: PageNumber = 1,
    limit: PageSize = 20,
    db: Session = Depends(get_db), user: User = Depends(get_current_user),
):
    """A project's tasks, oldest first. Search matches title and description."""
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project: raise HTTPException(404, "Project not found")
    authorize(user, "task:view", project)
    query = db.query(Task).filter(Task.project_id == project_id)
    if q and q.strip():
        pattern = contains(q)
        query = query.filter(or_(Task.title.ilike(pattern, escape="\\"), Task.description.ilike(pattern, escape="\\")))
    if status: query = query.filter(Task.status == status)
    if priority: query = query.filter(Task.priority == priority)
    if assignee_id: query = query.filter(Task.assignee_id == assignee_id)
    total = query.count()
    tasks = query.order_by(Task.id).offset((page - 1) * limit).limit(limit).all()
    return page_of([task_out(user, t) for t in tasks], total, page, limit)

@router.put("/projects/{project_id}/tasks/{task_id}", response_model=TaskResponse)
def update_task(project_id: DbId, task_id: DbId, data: TaskUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    task = db.query(Task).filter(Task.id == task_id, Task.project_id == project_id).first()
    if not project or not task: raise HTTPException(404, "Not found")
    authorize(user, "task:update", task)
    changes = data.model_dump(exclude_unset=True)
    validate_assignee(project, changes.get("assignee_id"))
    authorize_completion(user, project, {**{f: getattr(task, f) for f in TASK_FIELDS}, **changes})
    for k, v in changes.items(): setattr(task, k, v)
    db.commit(); db.refresh(task)
    return task_out(user, task)

@router.delete("/projects/{project_id}/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_task(project_id: DbId, task_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    task = db.query(Task).filter(Task.id == task_id, Task.project_id == project_id).first()
    if not project or not task: raise HTTPException(404, "Not found")
    authorize(user, "task:delete", task)
    db.delete(task); db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)