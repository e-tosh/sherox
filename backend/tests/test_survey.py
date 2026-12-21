import random

from app import survey as sv
from app.cli import _random_answers

BASE = {
    "q1_mode": "self", "q0_length": "full", "av_skin": "s3", "av_hair": "hijab", "q2_age": "25_30", "q3_city": "Pune", "q3b_tier": "t2",
    "q5_freq": "2_4_week", "q7_activities": ["yoga", "run_walk"], "q8_venue": "gym",
    "q12_vibe": "athleisure", "q13_coverage": "mix", "q10b_influence": ["comfort", "weather"], "q17_colours": ["neutrals"],
    "q15_peeves": ["see_through", "hot", "ride_up"], "q12b_body": ["none"],
    "q16_flags": {"green": ["opaque", "heat_sweat"], "red": "soft"}, "attn_check": "mango",
    "q11_outside": "rarely", "q18_size": "sometimes",
    "q20_spend": "1000_1499", "q21_bra": "1000_1499", "q22_leggings": "1500_1999", "q23_coord": "wouldnt",
    "q17a_payer": "self", "q24_channels": ["myntra_ajio"], "q26_trust": ["friend", "size_range"],
    "q27a_wear": ["decathlon", "hrx"], "q27b_aspire": ["nike"], "q30_meetups": ["city_runs"],
}


def test_every_next_points_to_a_real_screen():
    ids = set(sv.screens())
    for s in sv.survey()["screens"]:
        nxt = s.get("next")
        targets = [nxt] if isinstance(nxt, str) else [b["to"] for b in (nxt or [])]
        assert all(t in ids for t in targets), s["id"]


def test_branch_a_path():
    path = sv.walk(BASE, 1)
    assert path[:7] == ["S00", "S01", "S01b", "S02", "S03", "S03b", "S05"]
    assert "S07A" in path and "S06B" not in path and "S12c" not in path
    assert path[-1] == "S19"


def test_rarely_routes_to_branch_b():
    a = {**BASE, "q5_freq": "rarely"}
    path = sv.walk(a, 1)
    assert path.index("S06B") == path.index("S05") + 1 and "S07A" not in path


def test_body_comfort_variant_priority_and_skip():
    s12c = sv.screens()["S12c"]
    assert sv.resolved_fields(s12c, {"q12b_body": ["periods", "pregnancy"]})[0]["key"] == "q12c_pregnancy"
    assert sv.resolved_fields(s12c, {"q12b_body": ["periods", "heat"]})[0]["key"] == "q12c_heat"
    assert sv.resolved_fields(s12c, {"q12b_body": ["skin"]})[0]["key"] == "q12c_skin"
    assert "S12c" not in sv.walk({**BASE, "q12b_body": ["none"]}, 1)
    assert "S12c" not in sv.walk({**BASE, "q12b_body": []}, 1)
    assert "S12c" in sv.walk({**BASE, "q12b_body": ["heat"]}, 1)


def test_valid_answers_pass_and_off_path_answers_are_dropped():
    a = {**BASE, "q9_barrier": "time"}  # branch B answer left over from going back
    v = sv.validate(a, 1, attributed=False)
    assert v.errors == []
    assert "q9_barrier" not in v.clean


def test_invalid_values_rejected():
    v = sv.validate({**BASE, "q15_peeves": ["see_through", "hot", "ride_up", "pills"]}, 1, False)
    assert any("q15_peeves" in e for e in v.errors)
    v = sv.validate({**BASE, "q17_colours": ["mix", "pastels"]}, 1, False)  # exclusive option
    assert any("q17_colours" in e for e in v.errors)
    v = sv.validate({**BASE, "q5_freq": "hacker"}, 1, False)
    assert any("q5_freq" in e for e in v.errors)


def test_flag_vote_rules():
    ok = lambda f: sv.validate({**BASE, "q16_flags": f}, 1, False).errors == []
    assert ok({"green": ["opaque", "soft"], "red": None})
    assert ok({"green": ["opaque", "soft"]})
    assert not ok({"green": ["opaque"], "red": None})                       # needs exactly 2 greens
    assert not ok({"green": ["opaque", "opaque"], "red": None})             # no duplicates
    assert not ok({"green": ["opaque", "soft"], "red": "soft"})             # red can't also be green
    assert not ok({"green": ["opaque", "soft", "flattering"], "red": None})
    assert not ok({"green": ["opaque", "nope"], "red": None})
    assert not ok(["opaque", "soft"])


def test_other_text_kept_only_when_other_is_chosen():
    a = {**BASE, "q8_venue": "other", "q8_venue_other": "  Swimming pool  "}
    assert sv.validate(a, 1, False).clean["q8_venue_other"] == "Swimming pool"
    a = {**BASE, "q8_venue": "gym", "q8_venue_other": "Swimming pool"}
    assert "q8_venue_other" not in sv.validate(a, 1, False).clean


def test_personas_follow_spec_order():
    assert sv.assign_persona({**BASE, "q5_freq": "rarely", "q12_vibe": "studio"}) == "day_one_spark"
    assert sv.assign_persona({**BASE, "q12_vibe": "covered"}) == "covered_chic"
    assert sv.assign_persona({**BASE, "q12_vibe": "athleisure", "q13_coverage": "more"}) == "covered_chic"
    assert sv.assign_persona({**BASE, "q12_vibe": "classic", "q13_coverage": "more"}) == "no_fuss_classic"
    assert sv.assign_persona({**BASE, "q12_vibe": "studio"}) == "studio_cafe"
    assert sv.assign_persona({**BASE, "q12_vibe": "classic", "q11_outside": "few_week", "q13_coverage": "fitted"}) == "studio_cafe"
    assert sv.assign_persona({**BASE, "q12_vibe": "classic", "q11_outside": "few_week"}) == "athleisure_pro"
    assert sv.assign_persona(BASE) == "athleisure_pro"


def test_quality_flags():
    f = sv.quality_flags({**BASE, "attn_check": "chai", "q20_spend": "none_yet"}, 30)
    assert f == {"attention_passed": False, "is_speeder": True, "is_straightliner": False, "contradictions": ["buyer_contradiction"]}
    f = sv.quality_flags({**BASE, "q20_spend": "none_yet", "q27a_wear": ["none"]}, 300)
    assert f["contradictions"] == [] and f["attention_passed"] is True and f["is_speeder"] is False


def test_quick_tap_and_active_time():
    assert sv.quick_tap({"S13": 1800}) is True and sv.quick_tap({"S13": 6000}) is False and sv.quick_tap({}) is None
    assert sv.active_seconds({"S02": 30_000, "S03": 20_500, "S20": 99_000}) == 50  # stage-2 screens don't count


def test_male_quest_path_and_validation():
    a = {"q1_mode": "ally", "m1_women": ["sister"], "q2_age": "25_30", "q3_city": "Surat", "m2_gift_friction": ["size", "exchange"],
         "m3_budget": "1500_2499", "m4_features": ["gift_link"], "m5_household": ["time"], "m6_trust": ["decathlon"], "m7_mens_line": "maybe"}
    assert sv.walk(a, 1)[-1] == "MPASS"
    assert sv.validate(a, 1, False).errors == []
    assert sv.segment_of(a) == "male_side_quest"


def test_hide_source_question_when_attributed():
    a = {**BASE}
    assert sv.validate(a, 2, attributed=True).errors == []


def test_random_walks_always_validate():
    rng = random.Random(1)
    for _ in range(300):
        a = _random_answers(rng)
        assert sv.validate(a, 1, False).errors == [], a


def test_city_tiers():
    assert sv.tier_for_city("mumbai") == 1 and sv.tier_for_city("Kolhapur") == 2 and sv.tier_for_city("Anand") == 3


def test_admin_email_allowlist():
    from app.config import Settings
    s = Settings(admin_emails="ana@team.example, bea@team.example,cai@team.example ,dev@team.example")
    for ok in ["ana@team.example", " Bea@Team.EXAMPLE ", "cai@team.example", "dev@team.example"]:
        assert s.admin_email_allowed(ok), ok
    for bad in ["info@team.example", "eve@team.example", "ana@team.example.evil.com",
                "xana@team.example", "ana@gmail.com", ""]:
        assert not s.admin_email_allowed(bad), bad
    assert not Settings(admin_emails="").admin_email_allowed("ana@team.example")  # empty = nobody


def test_speeder_threshold_per_quest():
    male = {"q1_mode": "ally"}
    assert sv.quality_flags(male, 19)["is_speeder"] is False  # 60-sec ally quest: 19s is plausible
    assert sv.quality_flags(male, 9)["is_speeder"] is True
    assert sv.quality_flags(BASE, 39)["is_speeder"] is True  # women's quest: under 40s
    assert sv.quality_flags(BASE, 90)["is_speeder"] is False


def test_login_email_template():
    from app.emails import describe_device, login_code
    m = login_code(code="482913", email="admin@example.com", minutes=10, dashboard_url="https://x.in/admin/",
                   ip="1.2.3.4", user_agent="Mozilla/5.0 (Windows NT 10.0) AppleWebKit Chrome/120 Safari/537")
    assert m.subject.startswith("482913 ")
    assert "482 913" in m.text and "482 913" in m.html and "Chrome on Windows" in m.html
    assert "https://x.in/admin/" in m.html and "<script" not in m.html
    evil = login_code(code="000000", email="<b>x</b>@a.in", minutes=10, dashboard_url="u", ip="<i>", user_agent=None)
    assert "<b>x</b>" not in evil.html and "&lt;b&gt;" in evil.html  # everything escaped
    assert describe_device("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Version/17.0 Mobile Safari/604.1") == "Safari on iOS"
    assert describe_device(None) == "a browser on an unknown device"


def test_city_fix_and_tier():
    assert sv.clean_city("Bombay") == ("Mumbai", "fixed")
    assert sv.clean_city("Mumbai") == ("Mumbai", "listed")
    assert sv.clean_city("Gaya")[1] == "unknown"
    assert sv.tier_for_city("gurgaon") == 1 and sv.tier_for_city("Gaya") == 3 and sv.tier_for_city("") is None


def test_channel_of():
    assert sv.channel_of(None, {"utm_source": "whatsapp"}) == "whatsapp"
    assert sv.channel_of("ABCD1234", {}) == "referral"
    assert sv.channel_of("ABCD1234", {"utm_source": "ig"}) == "instagram"  # tracked link wins
    assert sv.channel_of(None, {"utm_source": "newsletter"}) == "other"
    assert sv.channel_of(None, {}) == "direct"


def test_short_path_skips_the_detail_screens():
    a = {**BASE, "q0_length": "short"}
    path = sv.walk(a, 1)
    assert path == ["S00", "S01", "S01b", "S02", "S03", "S05", "S09", "S10", "S11", "S12", "S13", "S13RH", "S16", "S18", "S19"]
    short = {k: v for k, v in a.items() if k not in ("q3b_tier", "q7_activities", "q8_venue", "q10b_influence", "q12b_body", "q11_outside", "q18_size", "q17a_payer", "q24_channels", "q26_trust", "q27a_wear", "q27b_aspire")}
    assert sv.validate(short, 1, False).errors == []
    assert sv.speeder_threshold("women_core", "short") < sv.speeder_threshold("women_core", "full")
