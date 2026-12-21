"""Survey engine: one source of truth (shared/survey.v1.json) for routing, validation, personas and quality flags.

The client runs the same logic for UX, but the server recomputes everything on submit so the
research dataset never depends on what a browser claims.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Any

from .config import get_settings

PAYOFF_KINDS = {"payoff", "allyPass"}


@lru_cache
def survey() -> dict:
    return json.loads(get_settings().survey_file.read_text(encoding="utf-8"))


@lru_cache
def screens() -> dict[str, dict]:
    return {s["id"]: s for s in survey()["screens"]}


@lru_cache
def _cities() -> dict:
    return json.loads(get_settings().cities_file.read_text(encoding="utf-8"))


@lru_cache
def city_tiers() -> dict[str, int]:
    data = _cities()
    out = {c.lower(): 2 for c in data["tier2"]}
    out.update({c.lower(): 1 for c in data["tier1"]})
    return out


@lru_cache
def _canonical() -> dict[str, str]:
    data = _cities()
    names = {c.lower(): c for c in data["tier2"] + data["tier1"]}
    names.update({k.lower(): v for k, v in data.get("aliases", {}).items()})
    return names


def clean_city(raw: str | None) -> tuple[str | None, str]:
    """Typed city -> (name used for tiering, status).

    status: "listed" (typed exactly as on our list), "fixed" (old name / misspelling / area mapped to a city),
    "unknown" (not on any list: counted as Tier 3, worth a human look), "empty".
    """
    if not raw or not raw.strip():
        return None, "empty"
    typed = re.sub(r"\s+", " ", raw).strip()
    key = re.sub(r"[.,]+$", "", typed.lower())
    hit = _canonical().get(key)
    if hit:
        return hit, "listed" if hit == typed else "fixed"
    return typed.title() if typed.islower() or typed.isupper() else typed, "unknown"


def tier_for_city(city: str | None) -> int | None:
    clean, status = clean_city(city)
    if status == "empty":
        return None
    return city_tiers().get(clean.lower(), 3)


# ---------- where a player came from ----------

CHANNELS = {
    "whatsapp": "WhatsApp", "instagram": "Instagram", "referral": "Friend referral", "creator": "Creators",
    "qr": "Gym / studio QR", "other": "Other campaign", "direct": "Direct",
}
_CHANNEL_WORDS = [
    ("whatsapp", ("whatsapp", "wa", "wapp")), ("instagram", ("instagram", "ig", "insta", "meta", "facebook", "fb")),
    ("creator", ("creator", "influencer", "collab", "ugc")), ("qr", ("qr", "gym", "studio", "poster", "flyer")),
]


def channel_of(ref_code: str | None, utm: dict | None) -> str:
    """Tracked link (utm_source / utm_medium) first, then a friend's ref code, else direct."""
    utm = utm or {}
    words = " ".join(str(utm.get(k, "")) for k in ("utm_source", "utm_medium", "utm_campaign")).lower()
    tokens = set(re.split(r"[^a-z0-9]+", words))
    for ch, keys in _CHANNEL_WORDS:
        if tokens & set(keys):
            return ch
    if ref_code:
        return "referral"
    return "other" if words.strip() else "direct"


# ---------- rules ----------

def eval_rule(rule: dict, a: dict[str, Any]) -> bool:
    if "all" in rule:
        return all(eval_rule(r, a) for r in rule["all"])
    if "any" in rule:
        return any(eval_rule(r, a) for r in rule["any"])
    v = a.get(rule["field"])
    if "eq" in rule:
        return v == rule["eq"]
    if "ne" in rule:
        return v != rule["ne"]
    if "in" in rule:
        return v in rule["in"]
    if "includesAny" in rule:
        return isinstance(v, list) and any(x in v for x in rule["includesAny"])
    raise ValueError(f"Unknown rule {rule}")


def next_screen(screen: dict, a: dict) -> str | None:
    nxt = screen.get("next")
    if nxt is None or isinstance(nxt, str):
        return nxt
    for branch in nxt:
        if "if" not in branch or eval_rule(branch["if"], a):
            return branch["to"]
    return None


def variant_for(screen: dict, a: dict) -> dict | None:
    """S12c-style screens show one variant card picked by priority."""
    spec = screen.get("variantFrom")
    if not spec:
        return None
    chosen = a.get(spec["field"]) or []
    for key in spec["priority"]:
        if key in chosen:
            return screen["variants"][key]
    return None


def resolved_fields(screen: dict, a: dict) -> list[dict]:
    out = []
    for f in screen.get("fields", []):
        if f["key"] == "$variant":
            v = variant_for(screen, a)
            if v:
                out.append({**f, "key": v["key"], "options": v["options"]})
        else:
            out.append(f)
    return out


def walk(a: dict, until_stage: int = 2) -> list[str]:
    """The screens a respondent with these answers must have passed through, in order."""
    path, sid, guard = [], "S00", 0
    while sid and guard < 100:
        guard += 1
        s = screens()[sid]
        if s.get("stage", 1) > until_stage:
            break
        path.append(sid)
        sid = next_screen(s, a)
    return path


# ---------- validation ----------

@dataclass
class Validation:
    clean: dict = field(default_factory=dict)
    errors: list[str] = field(default_factory=list)


def _valid_flags(f: dict, v: Any) -> tuple[bool, Any]:
    """S13 single-screen flag vote: exactly `green` must-haves + up to `red` least-important (not one of the greens)."""
    items = {i["value"] for i in f["items"]}
    if not isinstance(v, dict) or set(v) - {"green", "red"}:
        return False, None
    green, red = v.get("green"), v.get("red")
    if not isinstance(green, list) or len(green) != f.get("green", 2) or len(set(green)) != len(green) or not set(green) <= items:
        return False, None
    if red is not None and (red not in items or red in green):
        return False, None
    return True, {"green": green, "red": red}


def _valid_value(f: dict, v: Any, attributed: bool) -> tuple[bool, Any]:
    t = f["type"]
    if t == "flags":
        return _valid_flags(f, v)
    if t in ("text",):
        if not isinstance(v, str):
            return False, None
        return True, v.strip()[: f.get("maxLength", 400)]
    if t == "city":
        return (isinstance(v, str) and 0 < len(v.strip()) <= 80), (v.strip() if isinstance(v, str) else None)
    if t == "rating":
        items = {i["value"] for i in f["items"]}
        scale = {s["value"] for s in f["scale"]}
        ok = isinstance(v, dict) and set(v) == items and all(x in scale for x in v.values())
        return ok, v
    allowed = {o["value"] for o in f.get("options", [])}
    if f.get("multi"):
        if not isinstance(v, list) or not v or len(set(v)) != len(v) or not set(v) <= allowed:
            return False, None
        if f.get("max") and len(v) > f["max"]:
            return False, None
        exclusive = {o["value"] for o in f["options"] if o.get("exclusive")}
        if exclusive & set(v) and len(v) > 1:
            return False, None
        return True, v
    return (v in allowed), v


def validate(a: dict, stage: int, attributed: bool) -> Validation:
    """Keep only answers on the respondent's real path; report missing/invalid required ones."""
    res = Validation()
    for sid in walk(a, stage):
        s = screens()[sid]
        for f in resolved_fields(s, a):
            if f.get("hideIfAttributed") and attributed:
                continue
            key = f["key"]
            if key not in a or a[key] in (None, "", []):
                if f.get("required") and s.get("stage", 1) <= stage:
                    res.errors.append(f"{sid}.{key}: required")
                continue
            ok, val = _valid_value(f, a[key], attributed)
            if ok:
                res.clean[key] = val
                # "Other (text input)": keep the typed detail only while "other" is the chosen answer
                for o in f.get("options", []):
                    ok_key = o.get("other")
                    picked = val == o["value"] or (isinstance(val, list) and o["value"] in val)
                    if ok_key and picked and isinstance(a.get(ok_key), str) and a[ok_key].strip():
                        res.clean[ok_key] = a[ok_key].strip()[:120]
            else:
                res.errors.append(f"{sid}.{key}: invalid")
    # avatar + attention live on path too, already handled. Carry segment marker.
    return res


# ---------- persona + quality ----------

def assign_persona(a: dict) -> str:
    for p in survey()["personas"]:
        if eval_rule(p["rule"], a):
            return p["id"]
    return survey()["defaultPersona"]


def segment_of(a: dict) -> str | None:
    m = a.get("q1_mode")
    return {"self": "women_core", "ally": "male_side_quest"}.get(m)


def speeder_threshold(segment: str | None, length: str | None = None) -> int:
    """Seconds below which stage 1 is "too fast to have read it". Each quest, and the short path, has its own length."""
    t = survey()["quality"]["speederStage1Seconds"]
    if isinstance(t, int):
        return t
    if (segment or "women_core") == "women_core" and length == "short" and "women_short" in t:
        return t["women_short"]
    return t.get(segment or "women_core", t["women_core"])


def quick_tap(screen_ms: dict | None) -> bool | None:
    """S13 flag vote finished faster than anyone could read six cards."""
    spec = survey()["quality"].get("quickTap")
    if not spec or not screen_ms or spec["screen"] not in screen_ms:
        return None
    return screen_ms[spec["screen"]] < spec["ms"]


def active_seconds(screen_ms: dict | None, path: list | None = None) -> int | None:
    """Time actually spent on stage-1 screens (sum of per-screen dwell), so slow networks don't count."""
    if not screen_ms:
        return None
    stage1 = {sid for sid, s in screens().items() if s.get("stage", 1) == 1}
    return int(sum(v for k, v in screen_ms.items() if k in stage1) / 1000)


def quality_flags(a: dict, stage1_seconds: int | None) -> dict:
    q = survey()["quality"]
    attn = None
    for s in survey()["screens"]:
        if s.get("check") == "attention":
            f = s["fields"][0]
            if f["key"] in a:
                attn = a[f["key"]] == f["correct"]
    ratings = a.get(q["straightlineField"]) if q.get("straightlineField") else None
    return {
        "attention_passed": attn,
        "is_speeder": stage1_seconds is not None and stage1_seconds < speeder_threshold(segment_of(a), a.get("q0_length")),
        "is_straightliner": isinstance(ratings, dict) and len(ratings) > 1 and len(set(ratings.values())) == 1,
        "contradictions": [c["id"] for c in q["contradictions"] if eval_rule(c, a)],
    }


def field_index() -> dict[str, dict]:
    """Every answer key -> its field definition (+ screen id), for the dashboard."""
    out: dict[str, dict] = {}
    for s in survey()["screens"]:
        for f in s.get("fields", []):
            if f["key"] == "$variant":
                for v in s["variants"].values():
                    out[v["key"]] = {**f, "key": v["key"], "options": v["options"], "screen": s["id"], "title": s["title"], "segment": s.get("segment", "women_core")}
            elif f["key"] in out:
                out[f["key"]]["segment"] = "all"  # asked in both quests (age, city)
            else:
                seg = s.get("segment", "women_core" if s["id"] not in ("S00", "S01") else "all")
                out[f["key"]] = {**f, "screen": s["id"], "title": f.get("label") or s["title"], "segment": seg}
                for o in f.get("options", []):
                    if o.get("other"):
                        out[o["other"]] = {"key": o["other"], "type": "text", "screen": s["id"], "segment": seg,
                                           "title": f"{f.get('label') or s['title']} (Other, typed)"}
    return out
