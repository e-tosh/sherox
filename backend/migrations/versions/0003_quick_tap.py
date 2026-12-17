"""survey v2: S13 quick-tap hygiene flag

Revision ID: 0003
Revises: 0002
"""
import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("responses", sa.Column("s13_quick_tap", sa.Boolean, nullable=True))


def downgrade() -> None:
    op.drop_column("responses", "s13_quick_tap")
