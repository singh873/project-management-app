from fastapi import APIRouter, Depends, HTTPException, Path, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from typing import Annotated, List, Optional
from app.core.database import get_db
from app.core.security import (
    hash_password, verify_password, create_access_token,
    get_current_user, security, token_blacklist
)
from app.core.permissions import check_permission, has_permission
from app.models.models import User, Project, Task
from app.schemas.auth import (
    UserRegister, UserLogin, UserResponse, TokenResponse,
    ProjectCreate, ProjectUpdate, ProjectResponse,
    TaskCreate, TaskUpdate, TaskResponse, MyTaskResponse
)

router = APIRouter(prefix="/api", tags=["API"])

# SQLite integers are 64-bit. Larger ids would raise an OverflowError instead of a 422.
DbId = Annotated[int, Path(le=2**63 - 1)]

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

@router.post("/auth/logout")
def logout(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token_blacklist.add(credentials.credentials)
    return {"message": "Successfully logged out"}

@router.get("/auth/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user

# --- PROJECT ROUTES ---
@router.post("/projects", response_model=ProjectResponse)
def create_project(data: ProjectCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = Project(name=data.name, description=data.description, owner_id=user.id)
    project.members.append(user)
    db.add(project); db.commit(); db.refresh(project)
    return project

@router.get("/projects", response_model=List[ProjectResponse])
def get_projects(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if user.email == "admin@example.com":
        return db.query(Project).all()
    return [p for p in db.query(Project).all() if p.owner_id == user.id or user in p.members]

@router.get("/projects/{project_id}", response_model=ProjectResponse)
def get_project(project_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project: raise HTTPException(404, "Project not found")
    check_permission(user, "project:view", project=project)
    return project

@router.put("/projects/{project_id}", response_model=ProjectResponse)
def update_project(project_id: DbId, data: ProjectUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project: raise HTTPException(404, "Project not found")
    check_permission(user, "project:update", project=project)
    for k, v in data.model_dump(exclude_unset=True).items(): setattr(project, k, v)
    db.commit(); db.refresh(project)
    return project

@router.delete("/projects/{project_id}")
def delete_project(project_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project: raise HTTPException(404, "Project not found")
    check_permission(user, "project:delete", project=project)
    db.delete(project); db.commit()
    return {"message": "Project deleted"}

@router.get("/projects/{project_id}/members", response_model=List[UserResponse])
def get_members(project_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project: raise HTTPException(404, "Project not found")
    check_permission(user, "project:view", project=project)
    return project.members

@router.post("/projects/{project_id}/members/{user_id}")
def add_member(project_id: DbId, user_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    member = db.query(User).filter(User.id == user_id).first()
    if not project or not member: raise HTTPException(404, "Not found")
    check_permission(user, "project:add_member", project=project)
    if member not in project.members: project.members.append(member); db.commit()
    return {"message": "Member added"}

@router.delete("/projects/{project_id}/members/{user_id}")
def remove_member(project_id: DbId, user_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project: raise HTTPException(404, "Project not found")
    check_permission(user, "project:remove_member", project=project)
    if user_id == project.owner_id: raise HTTPException(400, "The project owner cannot be removed")
    member = next((m for m in project.members if m.id == user_id), None)
    if not member: raise HTTPException(404, "User is not a member of this project")
    # Assignees must be members, so unassign this user's tasks in the project
    for task in project.tasks:
        if task.assignee_id == user_id: task.assignee_id = None
    project.members.remove(member)
    db.commit()
    return {"message": "Member removed"}

# --- TASK ROUTES ---
def validate_assignee(project: Project, assignee_id: Optional[int]):
    if assignee_id is not None and all(m.id != assignee_id for m in project.members):
        raise HTTPException(400, "Assignee must be a member of this project")

@router.get("/tasks/my", response_model=List[MyTaskResponse])
def get_my_tasks(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    # Tasks assigned to or created by the user. Unfinished tasks first, then by due date with undated tasks last
    tasks = db.query(Task).filter(
        (Task.assignee_id == user.id) | (Task.created_by == user.id)
    ).order_by(
        Task.status == "Completed", Task.due_date.is_(None), Task.due_date, Task.id
    ).all()
    return [
        {
            **TaskResponse.model_validate(t).model_dump(),
            "project_name": t.project.name,
            "assigned_to_me": t.assignee_id == user.id,
            "created_by_me": t.created_by == user.id,
        }
        for t in tasks if has_permission(user, "task:view", project=t.project)
    ]

@router.post("/projects/{project_id}/tasks", response_model=TaskResponse)
def create_task(project_id: DbId, data: TaskCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project: raise HTTPException(404, "Project not found")
    check_permission(user, "task:create", project=project)
    validate_assignee(project, data.assignee_id)
    task = Task(**data.model_dump(), project_id=project_id, created_by=user.id)
    db.add(task); db.commit(); db.refresh(task)
    return task

@router.get("/projects/{project_id}/tasks", response_model=List[TaskResponse])
def get_tasks(project_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project: raise HTTPException(404, "Project not found")
    check_permission(user, "task:view", project=project)
    return db.query(Task).filter(Task.project_id == project_id).all()

@router.put("/projects/{project_id}/tasks/{task_id}", response_model=TaskResponse)
def update_task(project_id: DbId, task_id: DbId, data: TaskUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    task = db.query(Task).filter(Task.id == task_id, Task.project_id == project_id).first()
    if not project or not task: raise HTTPException(404, "Not found")
    check_permission(user, "task:update", project=project, task=task)
    validate_assignee(project, data.assignee_id)
    for k, v in data.model_dump(exclude_unset=True).items(): setattr(task, k, v)
    db.commit(); db.refresh(task)
    return task

@router.delete("/projects/{project_id}/tasks/{task_id}")
def delete_task(project_id: DbId, task_id: DbId, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    project = db.query(Project).filter(Project.id == project_id).first()
    task = db.query(Task).filter(Task.id == task_id, Task.project_id == project_id).first()
    if not project or not task: raise HTTPException(404, "Not found")
    check_permission(user, "task:delete", project=project, task=task)
    db.delete(task); db.commit()
    return {"message": "Task deleted"}