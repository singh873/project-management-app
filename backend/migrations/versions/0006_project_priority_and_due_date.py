"""Add priority (Low/Medium/High, default Medium) and an optional due_date to projects.

Existing projects get priority "Medium" and no due date.

Revision ID: 0006_project_priority_and_due_date
Revises: 0005_due_date_as_date
Create Date: 2026-12-03
"""
from alembic import op
import sqlalchemy as sa

revision = "0006_project_priority_and_due_date"
down_revision = "0005_due_date_as_date"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # SQLite cannot add a CHECK to an existing table, so batch mode rebuilds "projects"
    with op.batch_alter_table("projects", recreate="always") as batch:
        batch.add_column(sa.Column("priority", sa.String(20), nullable=False, server_default="Medium"))
        batch.add_column(sa.Column("due_date", sa.Date(), nullable=True))
        batch.create_check_constraint("ck_projects_priority", "priority IN ('Low', 'Medium', 'High')")


def downgrade() -> None:
    with op.batch_alter_table("projects", recreate="always") as batch:
        batch.drop_constraint("ck_projects_priority", type_="check")
        batch.drop_column("due_date")
        batch.drop_column("priority")
