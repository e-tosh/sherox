"""initial schema

Revision ID: 0001
Revises:
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql as pg

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE SEQUENCE IF NOT EXISTS pass_no_seq START 1001")

    op.create_table(
        "responses",
        sa.Column("id", pg.UUID(as_uuid=True), primary_key=True),
        sa.Column("survey_version", sa.String(20), nullable=False),
        sa.Column("device_hash", sa.String(64), nullable=False),
        sa.Column("soft_fingerprint", sa.String(64), nullable=False),
        sa.Column("attempt_number", sa.Integer, nullable=False, server_default="1"),
        sa.Column("is_sandbox_replay", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("segment", sa.String(32)),
        sa.Column("lang", sa.String(8), nullable=False, server_default="en"),
        sa.Column("share_code", sa.String(12), nullable=False, unique=True),
        sa.Column("ref_code", sa.String(32)),
        sa.Column("utm", pg.JSONB, nullable=False, server_default="{}"),
        sa.Column("user_agent", sa.Text),
        sa.Column("answers", pg.JSONB, nullable=False, server_default="{}"),
        sa.Column("path", pg.JSONB, nullable=False, server_default="[]"),
        sa.Column("screen_ms", pg.JSONB, nullable=False, server_default="{}"),
        sa.Column("current_screen", sa.String(12)),
        sa.Column("persona", sa.String(32)),
        sa.Column("age_band", sa.String(8)),
        sa.Column("city", sa.String(80)),
        sa.Column("city_tier", sa.Integer),
        sa.Column("pass_no", sa.Integer, unique=True),
        sa.Column("attention_passed", sa.Boolean),
        sa.Column("is_speeder", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("is_straightliner", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("contradictions", pg.JSONB, nullable=False, server_default="[]"),
        sa.Column("possible_duplicate", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("stage1_seconds", sa.Integer),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("stage1_completed_at", sa.DateTime(timezone=True)),
        sa.Column("stage2_completed_at", sa.DateTime(timezone=True)),
    )
    for col in ["device_hash", "soft_fingerprint", "is_sandbox_replay", "segment", "ref_code", "current_screen", "persona",
                "age_band", "city_tier", "started_at", "stage1_completed_at"]:
        op.create_index(f"ix_responses_{col}", "responses", [col])
    op.create_index("ix_responses_answers_gin", "responses", ["answers"], postgresql_using="gin")

    op.create_table(
        "waitlist_leads",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("contact_type", sa.String(10), nullable=False),
        sa.Column("contact_value", sa.String(160), nullable=False),
        sa.Column("consent_marketing", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("segment", sa.String(32)),
        sa.Column("persona", sa.String(32)),
        sa.Column("notify_mens_line", sa.Boolean, nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_waitlist_leads_contact_value", "waitlist_leads", ["contact_value"], unique=True)

    op.create_table(
        "admin_users",
        sa.Column("email", sa.String(160), primary_key=True),
        sa.Column("role", sa.String(16), nullable=False, server_default="analyst"),
        sa.Column("active", sa.Boolean, nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_table(
        "admin_login_codes",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("email", sa.String(160), sa.ForeignKey("admin_users.email", ondelete="CASCADE"), nullable=False),
        sa.Column("code_hash", sa.String(64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("attempts", sa.Integer, nullable=False, server_default="0"),
        sa.Column("used", sa.Boolean, nullable=False, server_default=sa.false()),
    )
    op.create_index("ix_admin_login_codes_email", "admin_login_codes", ["email"])


def downgrade() -> None:
    op.drop_table("admin_login_codes")
    op.drop_table("admin_users")
    op.drop_table("waitlist_leads")
    op.drop_table("responses")
    op.execute("DROP SEQUENCE IF EXISTS pass_no_seq")
