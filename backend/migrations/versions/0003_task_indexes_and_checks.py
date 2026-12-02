"""Indexes on frequently queried columns, and CHECK constraints on task status and priority.

Indexes: tasks (status, priority, assignee_id, project_id, created_by), projects.owner_id and
project_members.user_id (the primary key already covers lookups by project_id).

Revision ID: 0003_task_indexes_and_checks
Revises: 0002_add_user_role
Create Date: 2026-12-02
"""
from alembic import op

revision = "0003_task_indexes_and_checks"
down_revision = "0002_add_user_role"
branch_labels = None
depends_on = None

TASK_INDEXES = ("status", "priority", "assignee_id", "project_id", "created_by")


def upgrade() -> None:
    # SQLite cannot add a CHECK to an existing table, so batch mode rebuilds "tasks" with the
    # constraints and copies the rows. It fails if any row already breaks a constraint.
    with op.batch_alter_table("tasks", recreate="always") as batch:
        batch.create_check_constraint("ck_tasks_status", "status IN ('Todo', 'In Progress', 'Completed')")
        batch.create_check_constraint("ck_tasks_priority", "priority IN ('Low', 'Medium', 'High')")
    for column in TASK_INDEXES:
        op.create_index(f"ix_tasks_{column}", "tasks", [column])
    op.create_index("ix_projects_owner_id", "projects", ["owner_id"])
    op.create_index("ix_project_members_user_id", "project_members", ["user_id"])


def downgrade() -> None:
    op.drop_index("ix_project_members_user_id", table_name="project_members")
    op.drop_index("ix_projects_owner_id", table_name="projects")
    for column in TASK_INDEXES:
        op.drop_index(f"ix_tasks_{column}", table_name="tasks")
    with op.batch_alter_table("tasks", recreate="always") as batch:
        batch.drop_constraint("ck_tasks_priority", type_="check")
        batch.drop_constraint("ck_tasks_status", type_="check")
