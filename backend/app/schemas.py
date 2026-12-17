from typing import Any, Literal

from pydantic import BaseModel, Field


class StartIn(BaseModel):
    device_token: str = Field(min_length=16, max_length=64)
    lang: Literal["en", "hi"] = "en"
    ref: str | None = Field(default=None, max_length=32)
    utm: dict[str, str] = Field(default_factory=dict)


class StartOut(BaseModel):
    session_id: str
    share_code: str
    attempt_number: int
    attributed: bool  # ref/utm captured -> hide "how did you find this"


class ProgressIn(BaseModel):
    answers: dict[str, Any] = Field(default_factory=dict)
    path: list[str] = Field(default_factory=list, max_length=80)
    screen_ms: dict[str, int] = Field(default_factory=dict)
    current_screen: str | None = Field(default=None, max_length=12)


class CompleteIn(ProgressIn):
    stage: Literal[1, 2] = 1


class CompleteOut(BaseModel):
    persona: str | None
    pass_no: int | None
    share_code: str
    errors: list[str] = []


class LeadIn(BaseModel):
    contact_type: Literal["email", "whatsapp"]
    contact_value: str = Field(min_length=5, max_length=160)
    consent_marketing: bool = False
    session_id: str  # used only to copy persona/segment; NOT stored on the lead


class OpenIn(BaseModel):
    device_token: str = Field(min_length=16, max_length=64)
    ref: str | None = Field(default=None, max_length=32)
    utm: dict[str, str] = Field(default_factory=dict)
