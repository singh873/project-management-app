from pydantic import BaseModel


class DashboardStats(BaseModel):
    """Counts over the projects the user can see. Pending = Todo + In Progress.
    A project is active when at least one of its tasks is not Completed."""
    total_projects: int
    active_projects: int
    total_tasks: int
    completed_tasks: int
    pending_tasks: int
