"""Endpoints the game calls. No login; a session id (UUID4) is the respondent's handle."""

import re
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func, select, text
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from .. import survey as sv
from ..db import get_db
from ..models import LinkOpen, Response, WaitlistLead
from ..schemas import CompleteIn, CompleteOut, LeadIn, OpenIn, ProgressIn, StartIn, StartOut
from ..security import RateLimiter, client_ip, hmac_hex, short_code

router = APIRouter(prefix="/api/v1", tags=["game"])
# Generous per-IP: Indian mobile CGNAT and shared Wi-Fi put many phones behind one IP. Per-device dedupe happens in the data.
start_limit = RateLimiter(limit=300, window_s=600)
write_limit = RateLimiter(limit=3000, window_s=600)
lead_limit = RateLimiter(limit=60, window_s=600)
open_limit = RateLimiter(limit=600, window_s=600)
IST = timezone(timedelta(hours=5, minutes=30))

MAX_ANSWERS_BYTES = 20_000


def _load(db: Session, session_id: str, lock: bool = False) -> Response:
    try:
        sid = uuid.UUID(session_id)
    except ValueError:
        raise HTTPException(404, "Unknown session")
    r = db.get(Response, sid, with_for_update=lock or None)
    if not r:
        raise HTTPException(404, "Unknown session")
    return r


def _stage2_keys() -> set[str]:
    return {k for k, f in sv.field_index().items() if sv.screens()[f["screen"]].get("stage", 1) == 2}


def _merge_progress(r: Response, body: ProgressIn) -> None:
    if len(str(body.answers)) > MAX_ANSWERS_BYTES:
        raise HTTPException(413, "Answers too large")
    known = set(sv.field_index()) | {"av_skin", "av_hair"}
    if r.stage1_completed_at:
        known &= _stage2_keys()  # stage-1 answers are frozen once the twin is revealed
    if r.stage2_completed_at:
        known = set()
    r.answers = {**(r.answers or {}), **{k: v for k, v in body.answers.items() if k in known}}
    valid_ids = sv.screens().keys()
    if body.path:
        r.path = [p for p in body.path if p in valid_ids]
    if body.screen_ms:
        r.screen_ms = {**(r.screen_ms or {}), **{k: max(0, min(v, 3_600_000)) for k, v in body.screen_ms.items() if k in valid_ids}}
    if body.current_screen in valid_ids:
        r.current_screen = body.current_screen
    r.segment = sv.segment_of(r.answers) or r.segment


@router.get("/survey")
def get_survey():
    return sv.survey()


def _ref(raw: str | None) -> str | None:
    return re.sub(r"[^A-Z0-9]", "", (raw or "").upper())[:12] or None


def _utm(raw: dict) -> dict:
    return {k[:20]: str(v)[:80] for k, v in list(raw.items())[:6]}


@router.post("/open", status_code=204)
def link_open(body: OpenIn, request: Request, db: Session = Depends(get_db)):
    """Counts a link open: one per device per IST day. Feeds "Link opens" and the top of the funnel."""
    open_limit.check(client_ip(request))
    ref, utm = _ref(body.ref), _utm(body.utm)
    stmt = pg_insert(LinkOpen).values(
        day=datetime.now(IST).date(), device_hash=hmac_hex("dev:" + body.device_token),
        source=sv.channel_of(ref, utm), ref_code=ref,
    ).on_conflict_do_nothing(constraint="uq_link_open_day_device")
    db.execute(stmt)
    db.commit()


@router.post("/sessions", response_model=StartOut)
def start(body: StartIn, request: Request, db: Session = Depends(get_db)):
    ip = client_ip(request)
    start_limit.check(ip)
    device_hash = hmac_hex("dev:" + body.device_token)
    ua = request.headers.get("user-agent", "")[:400]
    fingerprint = hmac_hex(f"fp:{ip}|{ua}")

    prior_done = db.scalar(
        select(func.count()).select_from(Response).where(Response.device_hash == device_hash, Response.stage1_completed_at.is_not(None))
    ) or 0
    # Same IP+UA but different token: shared phones / cleared storage. Flag only — Indian mobile CGNAT makes IPs unreliable.
    fp_seen = db.scalar(
        select(func.count()).select_from(Response).where(
            Response.soft_fingerprint == fingerprint, Response.device_hash != device_hash, Response.stage1_completed_at.is_not(None)
        )
    ) or 0

    ref, utm = _ref(body.ref), _utm(body.utm)
    r = Response(
        survey_version=sv.survey()["version"],
        device_hash=device_hash,
        soft_fingerprint=fingerprint,
        attempt_number=prior_done + 1,
        is_sandbox_replay=prior_done > 0,
        possible_duplicate=fp_seen > 0,
        lang=body.lang,
        share_code=short_code(),
        ref_code=ref,
        utm=utm,
        user_agent=ua,
        answers={},
        path=[],
        screen_ms={},
        contradictions=[],
    )
    db.add(r)
    db.commit()
    return StartOut(session_id=str(r.id), share_code=r.share_code, attempt_number=r.attempt_number, attributed=bool(ref or utm))


@router.put("/sessions/{session_id}/progress", status_code=204)
def progress(session_id: str, body: ProgressIn, request: Request, db: Session = Depends(get_db)):
    write_limit.check(client_ip(request))
    r = _load(db, session_id)
    if r.stage2_completed_at:
        return
    _merge_progress(r, body)
    db.commit()


def _finish_stage1(db: Session, r: Response, a: dict, now: datetime) -> None:
    r.stage1_completed_at = now
    server_s = int((now - r.started_at).total_seconds())
    active = sv.active_seconds(r.screen_ms)
    # Time actually spent on screens (so a slow or offline phone isn't flagged as a speeder); server clock as a ceiling.
    r.stage1_seconds = min(server_s, active) if active is not None else server_s
    r.segment = sv.segment_of(a)
    r.persona = sv.assign_persona(a) if r.segment == "women_core" else None
    r.age_band = a.get("q2_age")
    r.city = a.get("q3_city")
    r.city_tier = sv.tier_for_city(r.city)
    flags = sv.quality_flags(a, r.stage1_seconds)
    r.attention_passed = flags["attention_passed"]
    r.is_speeder = flags["is_speeder"]
    r.is_straightliner = flags["is_straightliner"]
    r.contradictions = flags["contradictions"]
    r.s13_quick_tap = sv.quick_tap(r.screen_ms)
    if not r.is_sandbox_replay:
        r.pass_no = db.scalar(text("select nextval('pass_no_seq')"))


@router.post("/sessions/{session_id}/complete", response_model=CompleteOut)
def complete(session_id: str, body: CompleteIn, request: Request, db: Session = Depends(get_db)):
    write_limit.check(client_ip(request))
    r = _load(db, session_id, lock=True)  # row lock: one finisher at a time: no double pass numbers
    if (body.stage == 1 and r.stage1_completed_at) or (body.stage == 2 and r.stage2_completed_at):
        return CompleteOut(persona=r.persona, pass_no=r.pass_no, share_code=r.share_code)  # retry / double tap: same answer
    _merge_progress(r, body)
    attributed = bool(r.ref_code or r.utm)
    now = datetime.now(timezone.utc)
    if not r.stage1_completed_at:
        # Stage 2 can arrive first if the phone was offline at the reveal: back-fill stage 1 from the same answers.
        result = sv.validate(r.answers, 1, attributed)
        if result.errors:
            db.commit()  # keep the partial progress
            raise HTTPException(422, {"errors": result.errors})
        a = result.clean
        a.update({k: r.answers[k] for k in ("av_skin", "av_hair") if k in r.answers})
        r.answers = {**a, **{k: v for k, v in r.answers.items() if k in _stage2_keys()}}
        _finish_stage1(db, r, a, now)
    if body.stage == 2:
        result = sv.validate(r.answers, 2, attributed)
        r.answers = {**r.answers, **{k: v for k, v in result.clean.items() if k in _stage2_keys()}}
        r.stage2_completed_at = now
    db.commit()
    _live_cache.clear()
    return CompleteOut(persona=r.persona, pass_no=r.pass_no, share_code=r.share_code)


# ---------- landing page: live counter + anonymised ticker ----------

_live_cache: dict = {}
LIVE_TTL_S = 25
FOUNDING_SPOTS = 100
LIVE_SWITCH_AT = 50


@router.get("/live")
def live(db: Session = Depends(get_db)):
    """Completed stage-1 first attempts + the last 10 smashes (city, peeve, minutes ago). Never persona names or answers."""
    hit = _live_cache.get("v")
    if hit and hit[0] > datetime.now(timezone.utc):
        return hit[1]
    done = (Response.stage1_completed_at.is_not(None)) & (Response.is_sandbox_replay.is_(False)) & (Response.attempt_number == 1)
    count = db.scalar(select(func.count()).select_from(Response).where(done)) or 0
    smashed = db.scalar(text(
        "select coalesce(sum(jsonb_array_length(answers->'q15_peeves')),0) from responses "
        "where stage1_completed_at is not null and not is_sandbox_replay and jsonb_typeof(answers->'q15_peeves')='array' "
        "and not (answers->'q15_peeves') ? 'none'")) or 0
    labels = {o["value"]: o.get("short") or o["label"] for o in sv.field_index()["q15_peeves"]["options"]}
    rows = db.execute(
        select(Response.city, Response.answers["q15_peeves"], Response.stage1_completed_at)
        .where(done, Response.segment == "women_core").order_by(Response.stage1_completed_at.desc()).limit(10)
    ).all()
    now = datetime.now(timezone.utc)
    events = []
    for city, peeves, at in rows:
        name, status = sv.clean_city(city)
        if status in ("empty", "unknown") or not isinstance(peeves, list) or not peeves or peeves[0] not in labels or peeves[0] == "none":
            continue  # only cities on our list (never echo free text), only real smashes
        events.append({"city": name, "peeve": labels[peeves[0]], "minutes_ago": max(0, int((now - at).total_seconds() // 60))})
    out = {
        "count": count,
        "phase": "live" if count >= LIVE_SWITCH_AT else "founding",
        "spots_left": max(0, FOUNDING_SPOTS - count),
        "peeves_smashed": int(smashed),
        "events": events,
    }
    _live_cache["v"] = (now + timedelta(seconds=LIVE_TTL_S), out)
    return out


@router.get("/live/city")
def live_city(city: str, peeve: str, request: Request, db: Session = Depends(get_db)):
    """S12 "city stat" toast: how many women in her city smashed the same peeve. Under 3 → 0 (never single anyone out)."""
    open_limit.check(client_ip(request))
    name, status = sv.clean_city(city[:80])
    labels = {o["value"] for o in sv.field_index()["q15_peeves"]["options"]}
    if status in ("empty", "unknown") or peeve not in labels or peeve == "none":
        return {"city": None, "count": 0}
    key = ("city", name, peeve)
    hit = _live_cache.get(key)
    now = datetime.now(timezone.utc)
    if hit and hit[0] > now:
        return hit[1]
    n = db.scalar(
        select(func.count()).select_from(Response).where(
            Response.stage1_completed_at.is_not(None), Response.is_sandbox_replay.is_(False),
            func.lower(Response.city) == name.lower(), Response.answers["q15_peeves"].contains([peeve]),
        )
    ) or 0
    out = {"city": name, "count": n if n >= 3 else 0}
    if len(_live_cache) > 500:
        _live_cache.clear()
    _live_cache[key] = (now + timedelta(seconds=120), out)
    return out


EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[a-z]{2,}$", re.I)
PHONE_RE = re.compile(r"^(\+?91)?[6-9]\d{9}$")


@router.post("/leads", status_code=201)
def lead(body: LeadIn, request: Request, db: Session = Depends(get_db)):
    lead_limit.check(client_ip(request))
    r = _load(db, body.session_id)
    value = body.contact_value.strip()
    if body.contact_type == "email":
        value = value.lower()
        if not EMAIL_RE.match(value):
            raise HTTPException(422, "Please enter a valid email")
    else:
        value = re.sub(r"[\s\-()]", "", value)
        if not PHONE_RE.match(value):
            raise HTTPException(422, "Please enter a valid Indian mobile number")
        value = "+91" + value[-10:]
    exists = db.scalar(select(WaitlistLead.id).where(WaitlistLead.contact_value == value))
    if exists:
        return {"ok": True}
    db.add(
        WaitlistLead(
            contact_type=body.contact_type,
            contact_value=value,
            consent_marketing=body.consent_marketing,
            segment=r.segment,
            persona=r.persona,
            notify_mens_line=(r.answers or {}).get("m7_mens_line") == "yes",
        )
    )
    db.commit()
    return {"ok": True}
