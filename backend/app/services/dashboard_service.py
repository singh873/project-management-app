from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.models import Task, User
from app.pbac.engine import is_allowed
from app.schemas.dashboard import DashboardStats
from app.services.project_service import list_projects


def get_stats(db: Session, user: User) -> DashboardStats:
    projects = list_projects(db, user)  # only projects the user may view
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
    completed = sum(count for _, status, count in rows if status == "Completed")
    active = {project_id for project_id, status, _ in rows if status != "Completed"}
    return DashboardStats(
        total_projects=len(projects),
        active_projects=len(active),
        total_tasks=total,
        completed_tasks=completed,
        pending_tasks=total - completed,
    )
