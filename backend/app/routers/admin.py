"""Dashboard API. Aggregation runs in Python over filtered rows: fine to ~100k responses.
Move the hot paths to SQL (jsonb_array_elements) if you go beyond that.

/report is the whole dashboard in one call; /crosstab powers "Compare any two questions";
/rows is the raw-data table; exports are CSV and Excel.
"""

import csv
import io
import statistics
from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta, timezone
from typing import Callable, Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response as RawResponse
from fastapi.responses import StreamingResponse
from sqlalchemy import Select, String, cast, func, or_, select
from sqlalchemy.orm import Session

from .. import excel
from .. import survey as sv
from .. import textthemes as tt
from ..auth import current_admin, require_admin_role
from ..config import get_settings
from ..db import get_db
from ..models import AdminUser, LinkOpen, Response, WaitlistLead

router = APIRouter(prefix="/admin/api", tags=["admin"], dependencies=[Depends(current_admin)])
IST = timezone(timedelta(hours=5, minutes=30))

Quality = Literal["clean", "all", "flagged"]
Segment = Literal["women_core", "male_side_quest"]


class Filters:
    def __init__(
        self,
        segment: Segment = "women_core",
        start: date | None = Query(None, alias="from"),
        end: date | None = Query(None, alias="to"),
        age: list[str] = Query(default=[]),
        tier: list[int] = Query(default=[]),
        persona: list[str] = Query(default=[]),
        quality: Quality = "clean",
    ):
        self.segment, self.start, self.end = segment, start, end
        self.age, self.tier, self.persona, self.quality = age, tier, persona, quality

    def dates(self, q: Select, col=Response.started_at) -> Select:
        if self.start:
            q = q.where(col >= datetime.combine(self.start, time.min, IST))
        if self.end:
            q = q.where(col < datetime.combine(self.end + timedelta(days=1), time.min, IST))
        return q

    def base(self, completed_only: bool = True) -> Select:
        q = self.dates(select(Response).where(Response.is_sandbox_replay.is_(False)))
        if completed_only:
            q = q.where(Response.stage1_completed_at.is_not(None), Response.segment == self.segment)
        if self.age:
            q = q.where(Response.age_band.in_(self.age))
        if self.tier:
            q = q.where(Response.city_tier.in_(self.tier))
        if self.persona and self.segment == "women_core":
            q = q.where(Response.persona.in_(self.persona))
        if completed_only and self.quality == "clean":
            q = q.where(Response.attention_passed.is_not(False), Response.is_speeder.is_(False))
        elif completed_only and self.quality == "flagged":
            q = q.where((Response.attention_passed.is_(False)) | Response.is_speeder)
        return q


def _rows(db: Session, f: Filters, completed_only=True) -> list[Response]:
    return list(db.scalars(f.base(completed_only)))


def _ist_day(dt: datetime) -> date:
    return dt.astimezone(IST).date()


# ---------- labels and values ----------

TIER_LABELS = {"1": "Tier 1", "2": "Tier 2", "3": "Tier 3"}
FLAGS_KEY = "q16_flags"


def _persona_labels() -> dict[str, str]:
    return {p["id"]: p["name"] for p in sv.survey()["personas"]}


def _flag_items() -> list[tuple[str, str]]:
    f = sv.field_index().get(FLAGS_KEY) or {}
    return [(it["value"], it.get("short") or it["label"]) for it in f.get("items", [])]


def _flags(r: Response, kind: str) -> list[str]:
    v = (r.answers or {}).get(FLAGS_KEY)
    if not isinstance(v, dict):
        return []
    x = v.get(kind)
    return [x for x in (x if isinstance(x, list) else [x]) if isinstance(x, str)]

# Answers that are not survey fields but can be compared like one.
PSEUDO: dict[str, dict] = {
    "persona": {"title": "Persona", "get": lambda r: [r.persona] if r.persona else [], "options": lambda: list(_persona_labels().items())},
    "city_tier": {"title": "City tier", "get": lambda r: [str(r.city_tier)] if r.city_tier else [], "options": lambda: list(TIER_LABELS.items())},
    "channel": {"title": "Where they came from", "get": lambda r: [sv.channel_of(r.ref_code, r.utm)], "options": lambda: list(sv.CHANNELS.items())},
    # S13 single-screen flag vote: two must-haves (green) + an optional care-least (red)
    "flags_green": {"title": "Non-negotiables (green flags)", "get": lambda r: _flags(r, "green"), "options": _flag_items},
    "flags_red": {"title": "Cares least about (red flag)", "get": lambda r: _flags(r, "red"),
                  "answered": lambda r: bool(_flags(r, "green")), "options": _flag_items},
}


# Answers with a natural order (age, how often, price) keep it in charts; everything else is sorted by size.
ORDERED = {"q2_age", "q3b_tier", "q5_freq", "q11_outside", "q18_size", "q20_spend", "q21_bra", "q22_leggings", "q23_coord", "m3_budget", "m7_mens_line", "city_tier", "av_skin"}


def _options(key: str) -> list[tuple[str, str]]:
    if key in PSEUDO:
        return list(PSEUDO[key]["options"]())
    f = sv.field_index()[key]
    return [(o["value"], o["label"]) for o in f.get("options", [])]


def _getter(key: str) -> tuple[Callable[[Response], list], Callable[[Response], bool]]:
    if key in PSEUDO:
        get = PSEUDO[key]["get"]
        return get, PSEUDO[key].get("answered", lambda r: bool(get(r)))

    def get(r: Response) -> list:
        v = r.answers.get(key)
        if isinstance(v, list):
            return v
        return [v] if v not in (None, "") and not isinstance(v, dict) else []

    return get, lambda r: bool(get(r))


# One follow-up question, worded the same for everybody, with different answers for each of these.
BODY = {"q12c_periods": "period days", "q12c_pregnancy": "pregnancy or nursing", "q12c_heat": "hot flashes", "q12c_joints": "joint pain", "q12c_skin": "sensitive skin"}


def _title(key: str) -> str:
    if key in PSEUDO:
        return PSEUDO[key]["title"]
    return sv.field_index()[key]["title"] + (f" ({BODY[key]})" if key in BODY else "")


def _crosstab(rows: list[Response], row: str, col: str) -> dict:
    """Each cell = share of the row's respondents (who answered both) that picked the column answer."""
    rget, _ = _getter(row)
    cget, canswered = _getter(col)
    n: Counter = Counter()
    cells: dict[str, Counter] = defaultdict(Counter)
    for r in rows:
        if not canswered(r):
            continue
        picks = cget(r)
        for a in set(rget(r)):
            n[a] += 1
            cells[a].update(set(picks))
    return {
        "row": row, "col": col, "row_title": _title(row), "col_title": _title(col),
        "cols": [{"value": v, "label": l} for v, l in _options(col)],
        "rows": [{"value": v, "label": l, "n": n.get(v, 0), "cells": dict(cells.get(v, {}))} for v, l in _options(row) if n.get(v)],
        "n": sum(1 for r in rows if canswered(r) and rget(r)),
    }


def _dist(key: str, rows: list[Response]) -> dict:
    """Counts per answer. n = people who answered; base = everyone in the filtered set (the "% of all players" view)."""
    get, answered = _getter(key)
    out: dict = {"key": key, "title": _title(key), "base": len(rows), "ordered": key in ORDERED}
    if key not in PSEUDO:
        f = sv.field_index()[key]
        out.update(type=f["type"], multi=bool(f.get("multi")), screen=f["screen"])
    c: Counter = Counter()
    n = 0
    for r in rows:
        if answered(r):
            n += 1
            c.update(set(get(r)))
    out.update(n=n, options=[{"value": v, "label": l, "count": c.get(v, 0)} for v, l in _options(key)])
    return out


# ---------- endpoints ----------

@router.get("/meta")
def meta(user: AdminUser = Depends(current_admin)):
    s = sv.survey()
    return {
        "version": s["version"], "personas": [{"id": p["id"], "name": p["name"]} for p in s["personas"]],
        "speeder_seconds": {seg: sv.speeder_threshold(seg) for seg in ("women_core", "male_side_quest")},
        "screens": [{"id": x["id"], "title": x["title"], "segment": x.get("segment", "women_core"), "stage": x.get("stage", 1)} for x in s["screens"]],
        "fields": sv.field_index(), "channels": sv.CHANNELS, "me": {"email": user.email, "role": user.role},
    }


@router.get("/access")
def access(db: Session = Depends(get_db)):
    """Who can open the dashboard. The list itself is set on the server (ADMIN_EMAILS), not from this page."""
    s = get_settings()
    people = [u for u in db.scalars(select(AdminUser).where(AdminUser.active.is_(True)).order_by(AdminUser.created_at)) if s.admin_email_allowed(u.email)]
    return {"people": [{"email": u.email, "role": u.role} for u in people], "dashboard_url": s.public_base_url.rstrip("/") + "/admin/"}


def _funnel(db: Session, f: Filters, opens: int) -> list[dict]:
    started = list(db.scalars(f.dates(select(Response).where(Response.is_sandbox_replay.is_(False)))))
    seg = [r for r in started if r.segment == f.segment]
    reached = lambda sid: sum(1 for r in seg if sid in (r.path or []))  # noqa: E731
    done1 = sum(1 for r in seg if r.stage1_completed_at)
    steps = [("Opened the link", opens), ("Started playing", len(started))]
    if f.segment == "women_core":
        steps += [("S01 · chose her own quest", len(seg)), ("S02 · twin made", reached("S03")), ("S05 · movement done", reached("S09")),
                  ("S12 · pet peeves smashed", reached("S12b")), ("S13 · flags voted", reached("S13RH")), ("S16 · prices done", reached("S17a")),
                  ("S19 · Player Card", done1), ("S21 · Bonus round", sum(1 for r in seg if r.stage2_completed_at))]
    else:
        steps += [("S01 · chose the ally quest", len(seg)), ("M1 · who he shops for", reached("M2")), ("M4 · gifting done", reached("M5")),
                  ("Founding Ally Pass", done1)]
    return [{"label": l, "n": n} for l, n in steps]


@router.get("/report")
def report(f: Filters = Depends(), db: Session = Depends(get_db)):
    rows = _rows(db, f)
    unfiltered_done = [r for r in _rows(db, Filters(segment=f.segment, start=f.start, end=f.end, age=[], tier=[], persona=[], quality="all"))]
    oq = f.dates(select(func.count()).select_from(LinkOpen), col=LinkOpen.created_at)
    opens = db.scalar(oq) or 0
    secs = [r.stage1_seconds for r in rows if r.stage1_seconds]
    stage2 = sum(1 for r in rows if r.stage2_completed_at)

    # Built per day: the last 21 days up to the end of the range (or today).
    end = f.end or datetime.now(IST).date()
    days = [end - timedelta(days=i) for i in range(20, -1, -1)]
    per_day = Counter(_ist_day(r.stage1_completed_at) for r in rows)

    # Cities: what was typed vs what the city-fix made of it.
    cities: Counter = Counter()
    for r in rows:
        if r.city:
            clean, status = sv.clean_city(r.city)
            cities[(r.city.strip(), clean, status)] += 1
    city_rows = [{"typed": t, "clean": c, "status": s, "tier": sv.tier_for_city(t), "n": n} for (t, c, s), n in cities.most_common(60)]

    idx = sv.field_index()
    keys = [k for k, x in idx.items() if x["segment"] in (f.segment, "all") and x["type"] not in ("text", "city", "flags") and k != "q1_mode"]
    extra = ["persona", "city_tier", "channel"] + (["flags_green", "flags_red"] if f.segment == "women_core" else [])
    dist = {k: _dist(k, rows) for k in keys + extra}

    combos = {
        "women_core": [("vibe_cov", "q12_vibe", "q13_coverage"), ("act_venue", "q7_activities", "q8_venue"), ("age_vibe", "q2_age", "q12_vibe"),
                       ("peeve_tier", "city_tier", "q15_peeves"), ("persona_flags", "persona", "flags_green"), ("payer_spend", "q17a_payer", "q20_spend"),
                       ("persona_ad", "persona", "q29_adhook")],
        "male_side_quest": [("budget_friction", "m3_budget", "m2_gift_friction"), ("who_features", "m1_women", "m4_features"),
                            ("tier_budget", "city_tier", "m3_budget")],
    }[f.segment]
    xt = {name: _crosstab(rows, a, b) for name, a, b in combos}

    texts = []
    for r in rows:
        for k in ("q28_love", "q32_honest"):
            v = r.answers.get(k)
            if isinstance(v, str) and v.strip():
                texts.append({"k": k, "t": v.strip()[:400], "th": tt.themes_of(v)})
    texts = texts[-3000:]
    word_lists = {scope: tt.words([x["t"] for x in texts if scope == "all" or x["k"] == scope]) for scope in ("all", "q32_honest", "q28_love")}
    word_theme = {w: (tt.themes_of(w) or [None])[0] for lst in word_lists.values() for w, _ in lst}

    # Referrals: every player's card shares /play/?ref=<their share_code>. A ref that matches no player is a campaign code.
    refs = Counter(r.ref_code for r in rows if r.ref_code)
    owners = {o.share_code: o for o in db.scalars(select(Response).where(Response.share_code.in_(list(refs))))} if refs else {}
    personas = _persona_labels()
    referrers = [{"code": c, "friends": n, "kind": "player" if c in owners else "campaign",
                  "pass_no": owners[c].pass_no if c in owners else None,
                  "persona": personas.get(owners[c].persona) if c in owners and owners[c].persona else None} for c, n in refs.most_common(25)]

    leads = db.scalar(select(func.count()).select_from(WaitlistLead).where(WaitlistLead.segment == f.segment)) or 0
    return {
        "referrals": {"friends": sum(refs.values()), "codes": len(refs), "player_codes": sum(1 for c in refs if c in owners), "top": referrers},
        "segment": f.segment, "base": len(rows),
        "kpis": {
            "opens": opens, "built": len(rows), "built_all": len(unfiltered_done),
            "completion": (len(unfiltered_done) / opens) if opens else None,
            "bonus": stage2, "bonus_rate": (stage2 / len(rows)) if rows else None,
            "median_seconds": statistics.median(secs) if secs else None,
            "referral_rate": (sum(1 for r in rows if r.ref_code) / len(rows)) if rows else None, "leads": leads,
        },
        "quality": {
            "attention_failed": sum(1 for r in unfiltered_done if r.attention_passed is False),
            "speeders": sum(1 for r in unfiltered_done if r.is_speeder),
            "straightliners": sum(1 for r in unfiltered_done if r.is_straightliner),
            "contradictions": sum(1 for r in unfiltered_done if r.contradictions),
            "quick_tap": sum(1 for r in unfiltered_done if r.s13_quick_tap),
            "possible_duplicates": sum(1 for r in unfiltered_done if r.possible_duplicate),
            "replays_excluded": db.scalar(select(func.count()).select_from(Response).where(Response.is_sandbox_replay.is_(True))) or 0,
        },
        "funnel": _funnel(db, f, opens),
        "daily": [{"day": d.isoformat(), "n": per_day.get(d, 0)} for d in days],
        "cities": city_rows,
        "dist": dist,
        "xt": xt,
        "text": {"answers": texts, "words": word_lists, "word_theme": word_theme,
                 "themes": [{"id": t["id"], "label": t["label"]} for t in tt.THEMES]},
    }


@router.get("/crosstab")
def crosstab(row: str, col: str, f: Filters = Depends(), db: Session = Depends(get_db)):
    idx = sv.field_index()
    for k in (row, col):
        if k not in PSEUDO and (k not in idx or idx[k]["type"] in ("text", "city", "flags")):
            raise HTTPException(400, f"Can't compare {k}")
    return _crosstab(_rows(db, f), row, col)


def _mask(kind: str, v: str) -> str:
    if kind == "email" and "@" in v:
        user, dom = v.split("@", 1)
        return f"{user[:2]}{'•' * max(1, len(user) - 2)}@{dom}"
    return v[:5] + "•" * max(0, len(v) - 7) + v[-2:]


@router.get("/rows")
def rows_view(
    f: Filters = Depends(), status: Literal["completed", "started"] = "completed", q: str = "",
    limit: int = Query(50, le=500), offset: int = 0, db: Session = Depends(get_db),
):
    """The raw-data table: one row per play, newest first."""
    query = f.base(completed_only=status == "completed")
    if status == "started":
        query = query.where(or_(Response.segment == f.segment, Response.segment.is_(None)))
    if q.strip():
        like = f"%{q.strip()}%"
        query = query.where(or_(cast(Response.id, String).ilike(like), Response.city.ilike(like), Response.persona.ilike(like),
                                Response.ref_code.ilike(like), cast(Response.answers, String).ilike(like)))
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    out = []
    for r in db.scalars(query.order_by(Response.started_at.desc()).limit(limit).offset(offset)):
        clean, cstat = sv.clean_city(r.city)
        out.append({
            "response_id": str(r.id), "created_at": r.started_at, "updated_at": r.updated_at, "completed_at": r.stage1_completed_at,
            "last_save_point": r.current_screen, "segment": r.segment, "utm_source": (r.utm or {}).get("utm_source"),
            "channel": sv.channel_of(r.ref_code, r.utm), "ref_code": r.ref_code, "city_raw": r.city, "city_clean": clean, "city_status": cstat,
            "city_tier": r.city_tier, "persona": r.persona, "age": r.age_band, "seconds": r.stage1_seconds, "bonus": bool(r.stage2_completed_at),
            "pass_no": r.pass_no, "attention_passed": r.attention_passed, "speeder": r.is_speeder, "straightliner": r.is_straightliner,
            "contradictions": r.contradictions, "possible_duplicate": r.possible_duplicate, "quick_tap": r.s13_quick_tap, "answers": r.answers,
        })
    return {"total": total, "rows": out}


# ---------- exports ----------

def _export_layout(f: Filters) -> tuple[list[str], list[str], dict]:
    idx = sv.field_index()
    keys = [k for k, x in idx.items() if x["segment"] in (f.segment, "all")]
    header = ["response_id", "survey_version", "started_at", "stage1_completed_at", "stage1_seconds", "bonus_completed_at", "persona", "age",
              "city_raw", "city_clean", "city_tier", "channel", "ref_code", "utm_source", "attention_passed", "is_speeder", "is_straightliner",
              "contradictions", "possible_duplicate", "s13_quick_tap", "path"]
    for k in keys:
        header += [f"{k}.green", f"{k}.red"] if idx[k]["type"] == "flags" else [k]
    return header, keys, idx


def _export_rows(db: Session, f: Filters):
    header, keys, idx = _export_layout(f)
    for r in _rows(db, f):
        row = [str(r.id), r.survey_version, r.started_at.astimezone(IST).replace(tzinfo=None), r.stage1_completed_at.astimezone(IST).replace(tzinfo=None),
               r.stage1_seconds, r.stage2_completed_at.astimezone(IST).replace(tzinfo=None) if r.stage2_completed_at else None, r.persona, r.age_band,
               r.city, sv.clean_city(r.city)[0], r.city_tier, sv.channel_of(r.ref_code, r.utm), r.ref_code, (r.utm or {}).get("utm_source"),
               r.attention_passed, r.is_speeder, r.is_straightliner, "|".join(r.contradictions or []), r.possible_duplicate, r.s13_quick_tap,
               ">".join(r.path or [])]
        for k in keys:
            v = r.answers.get(k)
            if idx[k]["type"] == "flags":
                row += ["|".join(_flags(r, "green")), "|".join(_flags(r, "red"))]
            else:
                row.append("|".join(v) if isinstance(v, list) else v)
        yield row


def _csv(header: list[str], rows) -> StreamingResponse:
    buf = io.StringIO()
    buf.write("﻿")  # Excel-friendly UTF-8 (₹ etc.)
    w = csv.writer(buf)
    w.writerow(header)
    for r in rows:
        # A typed answer that starts like a formula must stay text when the file is opened in Excel.
        w.writerow(["" if x is None else x.isoformat(sep=" ") if isinstance(x, datetime) else f"'{x}" if isinstance(x, str) and x[:1] in ("=", "+", "-", "@") else x for x in r])
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv; charset=utf-8")


@router.get("/export.csv")
def export_csv(f: Filters = Depends(), db: Session = Depends(get_db)):
    resp = _csv(_export_layout(f)[0], _export_rows(db, f))
    resp.headers["Content-Disposition"] = f'attachment; filename="movement-twin-{f.segment}-{date.today()}.csv"'
    return resp


def _readable(db: Session, f: Filters) -> tuple[list[str], list[list]]:
    """Every finished play with the questions and answers spelled out, for reading rather than for scripts."""
    _, keys, idx = _export_layout(f)
    names = {k: dict(_options(k)) for k in keys if idx[k]["type"] not in ("text", "city", "flags")}
    people, flags = _persona_labels(), dict(_flag_items())
    header = ["Pass no.", "Finished at", "Minutes", "Persona", "City", "City tier", "Came from"]
    for k in keys:
        header += ["Must-haves (green flags)", "Cares least about (red flag)"] if idx[k]["type"] == "flags" else [_title(k)]
    out = []
    for r in _rows(db, f):
        row = [r.pass_no, r.stage1_completed_at.astimezone(IST).replace(tzinfo=None), round(r.stage1_seconds / 60, 1) if r.stage1_seconds else None,
               people.get(r.persona, r.persona), sv.clean_city(r.city)[0], r.city_tier, sv.CHANNELS.get(sv.channel_of(r.ref_code, r.utm))]
        for k in keys:
            v = r.answers.get(k)
            if idx[k]["type"] == "flags":
                row += [", ".join(flags.get(x, x) for x in _flags(r, kind)) for kind in ("green", "red")]
            else:
                row.append(", ".join(names.get(k, {}).get(x, x) for x in (v if isinstance(v, list) else [v] if v else [])))
        out.append(row)
    return header, out


@router.get("/export.xlsx")
def export_xlsx(f: Filters = Depends(), db: Session = Depends(get_db)):
    """The current view as a workbook with charts (see excel.py)."""
    picked = [f"age {', '.join(f.age)}" if f.age else "", f"tier {', '.join(map(str, f.tier))}" if f.tier else "",
              f"persona {', '.join(_persona_labels().get(p, p) for p in f.persona)}" if f.persona else ""]
    about = [("Quest", "Women" if f.segment == "women_core" else "Male allies"), ("Dates", f"{f.start or 'start'} to {f.end or 'today'}"),
             ("Data", {"clean": "Clean (passed the attention check, not too fast)", "all": "Everyone who finished", "flagged": "Flagged only"}[f.quality]),
             ("Filters", "; ".join(filter(None, picked)) or "none"), ("Downloaded", datetime.now(IST).strftime("%d %b %Y, %H:%M"))]
    book = excel.workbook(report(f, db), about, _readable(db, f), (_export_layout(f)[0], list(_export_rows(db, f))))
    return RawResponse(book, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                       headers={"Content-Disposition": f'attachment; filename="movement-twin-{f.segment}-{date.today()}.xlsx"'})


@router.get("/leads")
def leads(_: AdminUser = Depends(require_admin_role), db: Session = Depends(get_db)):
    """Waitlist sign-ups, contacts masked on screen. The CSV has them in full."""
    rows = db.scalars(select(WaitlistLead).order_by(WaitlistLead.id.desc()).limit(1000))
    return [{"id": r.id, "type": r.contact_type, "contact": _mask(r.contact_type, r.contact_value), "consent": r.consent_marketing,
             "segment": r.segment, "persona": r.persona, "mens_line": r.notify_mens_line, "at": r.created_at} for r in rows]


@router.get("/leads.csv")
def leads_csv(_: AdminUser = Depends(require_admin_role), db: Session = Depends(get_db)):
    rows = db.scalars(select(WaitlistLead).order_by(WaitlistLead.id))
    resp = _csv(["type", "contact", "consent_marketing", "segment", "persona", "notify_mens_line", "created_at"],
                ([r.contact_type, r.contact_value, r.consent_marketing, r.segment, r.persona, r.notify_mens_line, r.created_at.astimezone(IST).replace(tzinfo=None)] for r in rows))
    resp.headers["Content-Disposition"] = f'attachment; filename="waitlist-leads-{date.today()}.csv"'
    return resp
