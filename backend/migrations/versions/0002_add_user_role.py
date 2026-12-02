"""Add users.role (a job title chosen at registration; it grants no permissions).

Revision ID: 0002_add_user_role
Revises: 0001_initial
Create Date: 2026-12-02
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_add_user_role"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Existing users get "member"
    op.add_column("users", sa.Column("role", sa.String(length=20), nullable=False, server_default="member"))


def downgrade() -> None:
    with op.batch_alter_table("users") as batch:
        batch.drop_column("role")
