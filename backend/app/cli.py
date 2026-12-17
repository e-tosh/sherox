"""Ops commands.

  python -m app.cli add-admin someone@company.in --role admin
  python -m app.cli remove-admin someone@company.in
  python -m app.cli seed-demo 300        # fake responses for dashboard testing (dev only)
  python -m app.cli purge-demo           # remove them again (+ ?utm_source=qa… test runs)
"""

import argparse
import random
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import text

from . import survey as sv
from .config import get_settings
from .db import SessionLocal
from .models import AdminUser, Response


def add_admin(email: str, role: str) -> None:
    s = get_settings()
    if not s.admin_email_allowed(email):
        raise SystemExit(f"Refused: {email} is not in ADMIN_EMAILS in backend/.env. Add it there first.")
    with SessionLocal() as db:
        u = db.get(AdminUser, email.lower()) or AdminUser(email=email.lower())
        u.role, u.active = role, True
        db.add(u)
        db.commit()
    print(f"OK: {email} is an active {role}")


def remove_admin(email: str) -> None:
    with SessionLocal() as db:
        u = db.get(AdminUser, email.lower())
        if u:
            u.active = False
            db.commit()
    print(f"OK: {email} deactivated")


def _weights(key: str, n: int) -> list[float]:
    """Uneven but stable answer popularity per question, so demo charts have a realistic shape."""
    r = random.Random(key)
    return [r.random() ** 1.6 + 0.08 for _ in range(n)]


def _random_answers(rng: random.Random) -> dict:
    """Walk the real survey graph picking valid options, so demo data respects routing."""
    a: dict = {"av_skin": f"s{rng.randint(1, 6)}", "av_hair": rng.choice(["ponytail", "bun", "braid", "open", "bob", "hijab"])}
    cities = ["Mumbai", "Pune", "Delhi", "Bengaluru", "Indore", "Jaipur", "Surat", "Lucknow", "Nashik", "Kolhapur", "Udaipur", "Anand",
              "bombay", "banglore", "gurgaon", "calcutta", "Hyderabad", "trivandrum", "Gaya", "Hubli", "Navi Mumbai", "Nagpur", "Chennai", "Thane"]
    sid = "S00"
    while sid:
        s = sv.screens()[sid]
        if s.get("stage", 1) > 2 or s.get("kind") == "end":
            break
        for f in sv.resolved_fields(s, a):
            k, t = f["key"], f["type"]
            if k == "q1_mode":
                a[k] = "self" if rng.random() < 0.85 else "ally"
            elif t == "city":
                a[k] = rng.choices(cities, _weights("city", len(cities)))[0]
            elif t == "text":
                a[k] = rng.choice(DEMO_TEXT) if rng.random() < 0.7 else ""
            elif t == "flags":
                items = [it["value"] for it in f["items"]]
                green: list = []
                while len(green) < f.get("green", 2):
                    v = rng.choices(items, _weights(k, len(items)))[0]
                    if v not in green:
                        green.append(v)
                rest = [x for x in items if x not in green]
                a[k] = {"green": green, "red": rng.choice(rest) if rng.random() < 0.7 else None}
            elif k == "attn_check":
                a[k] = "mango" if rng.random() < 0.93 else rng.choice(["chai", "samosa"])
            elif f.get("multi"):
                opts = [o["value"] for o in f["options"] if not o.get("exclusive")]
                w = _weights(k, len(opts))
                picks: list = []
                for _ in range(rng.randint(1, min(f.get("max", 3), len(opts)))):
                    v = rng.choices(opts, w)[0]
                    if v not in picks:
                        picks.append(v)
                a[k] = picks
            elif f.get("options"):
                opts = [o["value"] for o in f["options"]]
                a[k] = rng.choices(opts, _weights(k, len(opts)))[0]
            for o in f.get("options", []):  # "Other (text input)"
                if o.get("other") and (a.get(k) == o["value"] or (isinstance(a.get(k), list) and o["value"] in a[k])):
                    a[o["other"]] = rng.choice(["Swimming pool", "Cycling", "Terrace", "Office stairs"])
        sid = sv.next_screen(s, a)
    return {k: v for k, v in a.items() if v != ""}


DEMO_TEXT = [
    "Leggings that don't go see-through in squats", "Sizes that fit Indian hips and thighs", "Sports bras without underwire that actually support",
    "Tops long enough for the gym AND the metro", "Fabric for 40° Delhi summers, breathable please", "Pockets big enough for my phone and keys",
    "Modest options for women who wear a hijab", "Cheaper prices for good quality", "Real reviews with photos on real women",
    "Easy exchanges when the size is wrong", "Colours that don't fade after a month of washing", "A women-only community for beginners",
    "Waistbands that stay up when I run", "Fabric that survives Nagpur summers without sweat patches", "Plus sizes that are actually stylish",
    "Breathable fabric for monsoon humidity", "Clothes for beginners, not just fitness influencers", "Time is my biggest problem, kids and office",
]


def seed_demo(n: int) -> None:
    if get_settings().is_prod:
        raise SystemExit("Refusing to seed demo data in prod")
    rng = random.Random(7)
    now = datetime.now(timezone.utc)
    sources = [({"utm_source": "whatsapp"}, 0.3), ({"utm_source": "instagram"}, 0.22), ({"utm_source": "creator", "utm_medium": "collab"}, 0.1),
               ({"utm_source": "gym_qr"}, 0.08), ({}, 0.3)]
    with SessionLocal() as db:
        top = db.scalar(text("select count(*) from responses where device_hash like 'demo%'")) or 0
        for j in range(n):
            i = top + j
            a = _random_answers(rng)
            started = now - timedelta(days=rng.random() ** 1.3 * 20, minutes=rng.random() * 600)
            utm = rng.choices([u for u, _ in sources], [w for _, w in sources])[0]
            ref = rng.choice(["KAVYA21", "RIYAFIT", "PUNE10"]) if (not utm and rng.random() < 0.5) else None
            dev = f"demo{i:060d}"
            # Everyone who plays opened the link; ~35% more opened it and never started.
            for _ in range(1 if rng.random() > 0.35 else 2):
                db.execute(text("insert into link_opens(day, device_hash, source, ref_code, created_at) values (:d, :h, :s, :r, :c) on conflict do nothing"),
                           {"d": started.date(), "h": dev if _ == 0 else dev[:-1] + "x", "s": sv.channel_of(ref, utm), "r": ref, "c": started})
            finished = rng.random() < 0.72
            secs = int(rng.gauss(170, 45)) if rng.random() > 0.06 else rng.randint(10, 40)
            full = sv.walk(a, 2)
            path = sv.walk(a, 1)
            if not finished:
                path = path[: rng.randint(1, max(1, len(path) - 2))]
            r = Response(
                id=uuid.uuid4(), survey_version=sv.survey()["version"], device_hash=dev, soft_fingerprint=dev,
                share_code=f"D{i:07d}", ref_code=ref, utm=utm, answers={}, path=path, screen_ms={}, contradictions=[],
                started_at=started, current_screen=path[-1],
            )
            stage1 = {k: v for k, v in a.items() if k in sv.validate(a, 1, bool(ref or utm)).clean or k.startswith("av_")}
            if finished:
                r.answers = stage1
                r.stage1_completed_at = started + timedelta(seconds=max(secs, 10))
                r.stage1_seconds = max(secs, 10)
                r.segment = sv.segment_of(a)
                r.persona = sv.assign_persona(a) if r.segment == "women_core" else None
                r.age_band, r.city = a.get("q2_age"), a.get("q3_city")
                r.city_tier = sv.tier_for_city(r.city)
                fl = sv.quality_flags(a, r.stage1_seconds)
                r.s13_quick_tap = rng.random() < 0.04 if r.segment == "women_core" else None
                r.attention_passed, r.is_speeder = fl["attention_passed"], fl["is_speeder"]
                r.is_straightliner, r.contradictions = fl["is_straightliner"], fl["contradictions"]
                r.pass_no = db.scalar(text("select nextval('pass_no_seq')"))
                if r.segment == "women_core" and rng.random() < 0.55:
                    r.stage2_completed_at = r.stage1_completed_at + timedelta(seconds=rng.randint(30, 120))
                    r.answers = {**stage1, **{k: v for k, v in a.items() if k in sv.field_index() and sv.screens()[sv.field_index()[k]["screen"]].get("stage", 1) == 2}}
                    r.path = full
            else:
                r.answers = dict(list(stage1.items())[:6])
                r.segment = sv.segment_of(a)
            db.add(r)
        db.commit()
    print(f"Seeded {n} demo responses")


def purge_demo() -> None:
    """Delete seed-demo rows and QA play-throughs (?utm_source=qa…), then re-sync the pass counter."""
    if get_settings().is_prod:
        raise SystemExit("Refusing to purge in prod")
    with SessionLocal() as db:
        ids = "select id from responses where device_hash like 'demo%' or utm->>'utm_source' like 'qa%'"
        leads = db.execute(text(f"delete from waitlist_leads where session_id in ({ids})")).rowcount if _has_col(db, "waitlist_leads", "session_id") else 0
        n = db.execute(text(f"delete from responses where id in ({ids})")).rowcount
        db.execute(text("delete from link_opens where device_hash like 'demo%'"))
        top = db.scalar(text("select max(pass_no) from responses"))
        db.execute(text("select setval('pass_no_seq', :v, :called)"), {"v": top or 1001, "called": bool(top)})
        db.commit()
    print(f"Removed {n} demo/QA responses ({leads} leads). Next pass number: {(top or 1000) + 1}")


def _has_col(db, table: str, col: str) -> bool:
    return bool(db.scalar(text("select 1 from information_schema.columns where table_name=:t and column_name=:c"), {"t": table, "c": col}))


def main() -> None:
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("add-admin"); a.add_argument("email"); a.add_argument("--role", choices=["analyst", "admin"], default="analyst")
    r = sub.add_parser("remove-admin"); r.add_argument("email")
    d = sub.add_parser("seed-demo"); d.add_argument("n", type=int, nargs="?", default=300)
    sub.add_parser("purge-demo")
    args = p.parse_args()
    if args.cmd == "add-admin":
        add_admin(args.email, args.role)
    elif args.cmd == "remove-admin":
        remove_admin(args.email)
    elif args.cmd == "purge-demo":
        purge_demo()
    else:
        seed_demo(args.n)


if __name__ == "__main__":
    main()
