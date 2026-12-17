"""link opens: top of the funnel

Revision ID: 0002
Revises: 0001
"""
import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "link_opens",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("day", sa.Date, nullable=False),
        sa.Column("device_hash", sa.String(64), nullable=False),
        sa.Column("source", sa.String(24), nullable=False),
        sa.Column("ref_code", sa.String(32)),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("day", "device_hash", name="uq_link_open_day_device"),
    )
    op.create_index("ix_link_opens_day", "link_opens", ["day"])
    op.create_index("ix_link_opens_source", "link_opens", ["source"])


def downgrade() -> None:
    op.drop_table("link_opens")
