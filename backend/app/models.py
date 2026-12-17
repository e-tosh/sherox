import uuid
from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


class Response(Base):
    """One play-through. Only rows with attempt_number == 1 and not sandbox enter the research dataset."""

    __tablename__ = "responses"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    survey_version: Mapped[str] = mapped_column(String(20))
    device_hash: Mapped[str] = mapped_column(String(64), index=True)
    soft_fingerprint: Mapped[str] = mapped_column(String(64), index=True)
    attempt_number: Mapped[int] = mapped_column(Integer, default=1)
    is_sandbox_replay: Mapped[bool] = mapped_column(Boolean, default=False, index=True)

    segment: Mapped[str | None] = mapped_column(String(32), index=True)  # women_core | male_side_quest
    lang: Mapped[str] = mapped_column(String(8), default="en")
    share_code: Mapped[str] = mapped_column(String(12), unique=True, index=True)
    ref_code: Mapped[str | None] = mapped_column(String(32), index=True)  # who referred them
    utm: Mapped[dict] = mapped_column(JSONB, default=dict)
    user_agent: Mapped[str | None] = mapped_column(Text)

    answers: Mapped[dict] = mapped_column(JSONB, default=dict)
    path: Mapped[list] = mapped_column(JSONB, default=list)  # screens actually seen, in order
    screen_ms: Mapped[dict] = mapped_column(JSONB, default=dict)  # dwell time per screen
    current_screen: Mapped[str | None] = mapped_column(String(12), index=True)

    persona: Mapped[str | None] = mapped_column(String(32), index=True)
    age_band: Mapped[str | None] = mapped_column(String(8), index=True)
    city: Mapped[str | None] = mapped_column(String(80))
    city_tier: Mapped[int | None] = mapped_column(Integer, index=True)
    pass_no: Mapped[int | None] = mapped_column(Integer, unique=True)

    # Silent hygiene flags
    attention_passed: Mapped[bool | None] = mapped_column(Boolean)
    is_speeder: Mapped[bool] = mapped_column(Boolean, default=False)
    is_straightliner: Mapped[bool] = mapped_column(Boolean, default=False)
    s13_quick_tap: Mapped[bool | None] = mapped_column(Boolean)  # S13 flag vote finished in < 2.5 s
    contradictions: Mapped[list] = mapped_column(JSONB, default=list)
    possible_duplicate: Mapped[bool] = mapped_column(Boolean, default=False)
    stage1_seconds: Mapped[int | None] = mapped_column(Integer)

    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    stage1_completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), index=True)
    stage2_completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class WaitlistLead(Base):
    """Contact details. Deliberately NOT linked to a response row, so answers stay anonymous."""

    __tablename__ = "waitlist_leads"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    contact_type: Mapped[str] = mapped_column(String(10))  # email | whatsapp
    contact_value: Mapped[str] = mapped_column(String(160), index=True)
    consent_marketing: Mapped[bool] = mapped_column(Boolean, default=False)
    segment: Mapped[str | None] = mapped_column(String(32))
    persona: Mapped[str | None] = mapped_column(String(32))
    notify_mens_line: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AdminUser(Base):
    __tablename__ = "admin_users"

    email: Mapped[str] = mapped_column(String(160), primary_key=True)
    role: Mapped[str] = mapped_column(String(16), default="analyst")  # analyst | admin (admin can see leads)
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AdminLoginCode(Base):
    __tablename__ = "admin_login_codes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(ForeignKey("admin_users.email", ondelete="CASCADE"), index=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    used: Mapped[bool] = mapped_column(Boolean, default=False)


class LinkOpen(Base):
    """One row per device per day that opened /play. The top of the funnel ("link opens").

    No answers, no IP: just the day, a salted device hash and where the link came from.
    """

    __tablename__ = "link_opens"
    __table_args__ = (UniqueConstraint("day", "device_hash", name="uq_link_open_day_device"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    device_hash: Mapped[str] = mapped_column(String(64))
    source: Mapped[str] = mapped_column(String(24), index=True)  # whatsapp | instagram | referral | creator | qr | direct | other
    ref_code: Mapped[str | None] = mapped_column(String(32))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
