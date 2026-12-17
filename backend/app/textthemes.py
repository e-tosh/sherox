"""Groups free-text answers (Q28, Q32) into themes by keyword, and counts words for the word cloud.

Deliberately simple and explainable: a theme matches when the answer contains one of its words
(whole word or word start). One answer can sit in several themes. Edit the lists below to tune it.
"""

from __future__ import annotations

import re
from collections import Counter

THEMES: list[dict] = [
    {"id": "fit", "label": "Sizing & fit", "words": ["size", "sizes", "sizing", "fit", "fits", "fitting", "plus", "xl", "xxl", "petite", "tall", "short", "length", "inseam", "curvy", "body", "bodies", "hips", "thigh", "waist"]},
    {"id": "heat", "label": "Heat, sweat & fabric", "words": ["heat", "hot", "sweat", "sweaty", "humid", "humidity", "breathable", "breathe", "summer", "monsoon", "fabric", "cotton", "material", "dry", "cool"]},
    {"id": "sheer", "label": "Sheer / squat-proof", "words": ["see-through", "see through", "seethrough", "sheer", "transparent", "squat", "opaque"]},
    {"id": "coverage", "label": "Coverage & modesty", "words": ["modest", "modesty", "coverage", "cover", "covered", "hijab", "dupatta", "long top", "full sleeve", "sleeves", "loose"]},
    {"id": "support", "label": "Support & comfort", "words": ["support", "bra", "bras", "wire", "underwire", "strap", "straps", "comfort", "comfortable", "waistband", "roll", "chafing", "chafe", "itchy", "soft"]},
    {"id": "price", "label": "Price & value", "words": ["price", "prices", "pricey", "cheap", "cheaper", "afford", "affordable", "expensive", "cost", "budget", "value", "discount", "sale", "₹", "rs"]},
    {"id": "proof", "label": "Proof before buying", "words": ["review", "reviews", "return", "returns", "exchange", "exchanges", "trial", "try", "cod", "photos", "real women", "quality"]},
    {"id": "style", "label": "Colours & style", "words": ["colour", "colours", "color", "colors", "print", "prints", "style", "stylish", "design", "designs", "cute", "pretty", "fashion", "trendy", "pastel"]},
    {"id": "pockets", "label": "Pockets & practical", "words": ["pocket", "pockets", "phone", "keys", "practical", "zip"]},
    {"id": "life", "label": "Life gets in the way", "words": ["time", "busy", "kids", "family", "work", "office", "shift", "period", "periods", "pregnant", "pregnancy", "tired", "energy", "safety", "safe"]},
    {"id": "community", "label": "Community & confidence", "words": ["community", "group", "friends", "friend", "trainer", "coach", "beginner", "beginners", "confidence", "confident", "women-only", "motivation", "class", "classes"]},
]

STOP = set(
    """a about after again all also am an and any are as at be because been before being both but by can could did do does doing
    don dont don't down during each even every few for from further get gets got had has have having he her here hers herself him
    his how i i'm if in into is it it's its itself just like make makes me more most much my myself need needs no nor not now of
    off on once one only or other our ours out over own really same she should so some such than that the their theirs them then
    there these they this those through to too under until up us very want wants was we were what when where which while who why
    will with would you your yours also things thing want would like lot lots much many good great better best please wish should
    something someone always never every ever still well way go going use using used wear wearing wore one ones get bit dont im
    without actually enough that's doesn't don't can't won't isn't keep keeps stay stays just make""".split()
)

_word = re.compile(r"[a-zऀ-ॿ][a-zऀ-ॿ'-]{2,}")


def _patterns() -> list[tuple[str, re.Pattern]]:
    out = []
    for t in THEMES:
        alts = "|".join(re.escape(w) for w in sorted(t["words"], key=len, reverse=True))
        out.append((t["id"], re.compile(rf"(?<![a-z])(?:{alts})", re.I)))
    return out


_PATTERNS = _patterns()


def themes_of(text: str) -> list[str]:
    return [tid for tid, p in _PATTERNS if p.search(text)]


def words(texts: list[str], top: int = 45) -> list[tuple[str, int]]:
    c: Counter = Counter()
    for t in texts:
        c.update({w for w in _word.findall(t.lower()) if w not in STOP})  # count each word once per answer
    return c.most_common(top)
