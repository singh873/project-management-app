"""Turns models into API responses, adding the actions the current user is allowed to take."""
from math import ceil

from app.models.models import Project, Task, User
from app.pbac.conditions import missing_for_completion
from app.pbac.engine import project_actions, task_actions
from app.schemas.project import ProjectResponse
from app.schemas.task import MyTaskResponse, TaskResponse


def project_out(user: User, project: Project) -> ProjectResponse:
    return ProjectResponse.model_validate(project).model_copy(update={"allowed_actions": project_actions(user, project)})


def task_out(user: User, task: Task) -> TaskResponse:
    return TaskResponse.model_validate(task).model_copy(
        update={
            "project_name": task.project.name,
            "allowed_actions": task_actions(user, task),
            "missing_for_completion": missing_for_completion(task),
        }
    )


def my_task_out(user: User, task: Task) -> MyTaskResponse:
    return MyTaskResponse(
        **task_out(user, task).model_dump(),
        assigned_to_me=task.assignee_id == user.id,
        created_by_me=task.created_by == user.id,
    )


def page_of(items: list, total: int, page: int, limit: int) -> dict:
    return {"items": items, "total": total, "page": page, "limit": limit, "pages": ceil(total / limit)}
