from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, Column, Date, DateTime, ForeignKey, Index, Integer, String, Table, Text, func
from sqlalchemy.orm import relationship

from app.core.database import Base

# The schema is created and changed only by Alembic migrations (backend/migrations).
# After changing a model, add a migration: alembic revision --autogenerate -m "..."

TASK_STATUSES = ("Todo", "In Progress", "Completed")
TASK_PRIORITIES = ("Low", "Medium", "High")
ISSUE_TYPES = ("Task", "Bug", "Story")


def get_utc_now():
    return datetime.now(timezone.utc)


def _in(column: str, values) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


# Many-to-many: which users are members of which projects
project_members = Table(
    "project_members",
    Base.metadata,
    Column("project_id", Integer, ForeignKey("projects.id", ondelete="CASCADE"), primary_key=True),
    Column("user_id", Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True),
)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(150), unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    created_at = Column(DateTime, default=get_utc_now)
    # Job title only. Permissions come from policies.json, never from this field.
    role = Column(String(20), default="member", server_default="member", nullable=False)


# One account per email, whatever the letter case
Index("ix_users_email_lower", func.lower(User.email), unique=True)


class Project(Base):
    __tablename__ = "projects"
    __table_args__ = (CheckConstraint(_in("priority", TASK_PRIORITIES), name="ck_projects_priority"),)

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    priority = Column(String(20), default="Medium", server_default="Medium", nullable=False)
    due_date = Column(Date, nullable=True)
    owner_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at = Column(DateTime, default=get_utc_now)
    updated_at = Column(DateTime, default=get_utc_now, onupdate=get_utc_now)

    owner = relationship("User", backref="owned_projects")
    members = relationship("User", secondary=project_members, backref="projects")
    tasks = relationship("Task", backref="project", cascade="all, delete-orphan")


class Task(Base):
    __tablename__ = "tasks"
    __table_args__ = (
        CheckConstraint(_in("status", TASK_STATUSES), name="ck_tasks_status"),
        CheckConstraint(_in("priority", TASK_PRIORITIES), name="ck_tasks_priority"),
        CheckConstraint(_in("issue_type", ISSUE_TYPES), name="ck_tasks_issue_type"),
    )

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    issue_type = Column(String(20), default="Task", nullable=False)
    status = Column(String(20), default="Todo", nullable=False, index=True)
    priority = Column(String(20), default="Medium", nullable=False, index=True)
    due_date = Column(Date, nullable=True)

    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    assignee_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    created_by = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)

    created_at = Column(DateTime, default=get_utc_now)
    updated_at = Column(DateTime, default=get_utc_now, onupdate=get_utc_now)

    assignee = relationship("User", foreign_keys=[assignee_id], backref="assigned_tasks")
    creator = relationship("User", foreign_keys=[created_by], backref="created_tasks")
