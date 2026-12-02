"""Case-insensitive unique emails, and a CHECK on task issue_type.

Emails are compared in lower case everywhere, so a unique index on lower(email) stops two accounts
such as Alice@x.com and alice@x.com. Fails if existing rows already clash; fix those first.

Revision ID: 0004_email_ci_and_issue_type
Revises: 0003_task_indexes_and_checks
Create Date: 2026-12-02
"""
from alembic import op
import sqlalchemy as sa

revision = "0004_email_ci_and_issue_type"
down_revision = "0003_task_indexes_and_checks"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_index("ix_users_email_lower", "users", [sa.text("lower(email)")], unique=True)
    with op.batch_alter_table("tasks", recreate="always") as batch:
        batch.create_check_constraint("ck_tasks_issue_type", "issue_type IN ('Task', 'Bug', 'Story')")


def downgrade() -> None:
    with op.batch_alter_table("tasks", recreate="always") as batch:
        batch.drop_constraint("ck_tasks_issue_type", type_="check")
    op.drop_index("ix_users_email_lower", table_name="users")
