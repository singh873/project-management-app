from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.helpers import visible_projects
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import Task, User
from app.pbac.engine import is_allowed
from app.schemas.dashboard import DashboardStats

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/stats", response_model=DashboardStats)
def get_stats(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Counts over the projects the user may view. Active = has a task that is not Completed."""
    projects = visible_projects(db, user)
    task_project_ids = [p.id for p in projects if is_allowed(user, "task:view", p)]
    rows = []
    if task_project_ids:
        rows = (
            db.query(Task.project_id, Task.status, func.count(Task.id))
            .filter(Task.project_id.in_(task_project_ids))
            .group_by(Task.project_id, Task.status)
            .all()
        )
    total = sum(count for _, _, count in rows)
    completed = sum(count for _, task_status, count in rows if task_status == "Completed")
    active = {project_id for project_id, task_status, _ in rows if task_status != "Completed"}
    return DashboardStats(
        total_projects=len(projects),
        active_projects=len(active),
        total_tasks=total,
        completed_tasks=completed,
        pending_tasks=total - completed,
    )
