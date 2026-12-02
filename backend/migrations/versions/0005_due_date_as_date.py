"""Store tasks.due_date as a DATE, matching the API (which only uses the day).

Existing values were saved as "YYYY-MM-DD 00:00:00.000000" and keep only "YYYY-MM-DD".

SQLite cannot change a column type, so batch mode rebuilds the table and copies the rows with
CAST(due_date AS DATE). SQLite reads that cast as a number and would turn "2026-12-23" into 2026,
so the dates are read first and written back after the rebuild.

Revision ID: 0005_due_date_as_date
Revises: 0004_email_ci_and_issue_type
Create Date: 2026-12-02
"""
from alembic import op
import sqlalchemy as sa

revision = "0005_due_date_as_date"
down_revision = "0004_email_ci_and_issue_type"
branch_labels = None
depends_on = None


def _change_type(new_type, old_type, keep_chars, suffix):
    conn = op.get_bind()
    dates = conn.execute(
        sa.text("SELECT id, substr(due_date, 1, :n) FROM tasks WHERE due_date IS NOT NULL"), {"n": keep_chars}
    ).fetchall()
    with op.batch_alter_table("tasks") as batch:
        batch.alter_column("due_date", type_=new_type, existing_type=old_type, existing_nullable=True)
    for task_id, day in dates:
        conn.execute(sa.text("UPDATE tasks SET due_date = :d WHERE id = :id"), {"d": day + suffix, "id": task_id})


def upgrade() -> None:
    _change_type(sa.Date(), sa.DateTime(), 10, "")


def downgrade() -> None:
    _change_type(sa.DateTime(), sa.Date(), 10, " 00:00:00.000000")
