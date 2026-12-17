"""The dashboard's Excel download: the same numbers as the page, with real Excel charts that can be edited and copied into slides.

Sheets: Overview, Charts (one per question), Compare, All numbers, Text answers, Responses (readable), Responses (codes).
"""

import io
from datetime import date

from openpyxl import Workbook
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.chart import BarChart, LineChart, Reference
from openpyxl.chart.label import DataLabelList
from openpyxl.formatting.rule import ColorScaleRule
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

BOLD, HEAD, BIG, SOFT = Font(bold=True), PatternFill("solid", fgColor="EDEDED"), Font(bold=True, size=16), Font(color="5C5C5C")
INK = "2B2B2B"


def _add(ws: Worksheet, row: list) -> int:
    """Append a row. Anything a player typed stays text: never a formula, never a control character Excel refuses."""
    ws.append([ILLEGAL_CHARACTERS_RE.sub(" ", x) if isinstance(x, str) else x for x in row])
    for c in ws[ws.max_row]:
        if c.data_type == "f":
            c.data_type = "s"
    return ws.max_row


def _head(ws: Worksheet, row: list) -> int:
    n = _add(ws, row)
    for c in ws[n]:
        c.font, c.fill, c.alignment = BOLD, HEAD, Alignment(wrap_text=True, vertical="center")
    return n


def _widths(ws: Worksheet, *w: int) -> None:
    for i, x in enumerate(w, 1):
        ws.column_dimensions[get_column_letter(i)].width = x


def _bars(ws: Worksheet, title: str, first: int, last: int, col: int, anchor: str, fmt: str = "0%") -> float:
    """Horizontal bars for rows first..last, named by column A. Returns its height in cm."""
    ch = BarChart()
    ch.type, ch.style, ch.title, ch.legend, ch.gapWidth = "bar", 10, title, None, 45
    ch.add_data(Reference(ws, min_col=col, min_row=first, max_row=last))
    ch.set_categories(Reference(ws, min_col=1, min_row=first, max_row=last))
    ch.series[0].graphicalProperties.solidFill = INK
    ch.dataLabels = DataLabelList()
    ch.dataLabels.showVal, ch.dataLabels.numFmt = True, fmt
    for other in ("showSerName", "showCatName", "showLegendKey", "showPercent"):
        setattr(ch.dataLabels, other, False)
    ch.x_axis.scaling.orientation, ch.x_axis.delete, ch.y_axis.delete = "maxMin", False, True
    ch.y_axis.majorGridlines, ch.y_axis.scaling.min = None, 0
    ch.title.overlay = False
    ch.width, ch.height = 19, max(5.5, 2.2 + (last - first + 1) * 0.75)
    ws.add_chart(ch, anchor)
    return ch.height


def _overview(ws: Worksheet, rep: dict, about: list[tuple[str, str]]) -> None:
    ws.title = "Overview"
    k, women = rep["kpis"], rep["segment"] == "women_core"
    ws["A1"], ws["A1"].font = "Movement Twin · research report", BIG
    for a, b in about:
        n = _add(ws, [a, b])
        ws.cell(n, 1).font = SOFT
    ws.append([])
    _head(ws, ["Key numbers", "Value"])
    for label, v, fmt in [
        ("Link opens", k["opens"], "#,##0"), ("Twins built" if women else "Ally passes earned", k["built"], "#,##0"), ("Completion (of link opens)", k["completion"], "0%"),
        ("Bonus round finished", k["bonus"], "#,##0"), ("Bonus round (of those who finished)", k["bonus_rate"], "0%"),
        ("Median minutes to finish", k["median_seconds"] / 60 if k["median_seconds"] else None, "0.0"), ("Came through a friend’s link", k["referral_rate"], "0%"), ("Waitlist sign-ups", k["leads"], "#,##0"),
    ]:
        ws.cell(_add(ws, [label, v if v is not None else "–"]), 2).number_format = fmt
    ws.append([])
    first = _head(ws, ["Where players drop off", "Players", "Of link opens", "Of the step before"]) + 1
    top, prev = rep["funnel"][0]["n"], None
    for s in rep["funnel"]:
        n = _add(ws, [s["label"], s["n"], s["n"] / top if top else None, s["n"] / prev if prev else None])
        ws.cell(n, 3).number_format = ws.cell(n, 4).number_format = "0%"
        prev = s["n"]
    _bars(ws, "Where players drop off", first, ws.max_row, 2, "F2", "#,##0")
    ws.append([])
    first = _head(ws, ["Finished per day", "Players"]) + 1
    for d in rep["daily"]:
        ws.cell(_add(ws, [date.fromisoformat(d["day"]), d["n"]]), 1).number_format = "d mmm yyyy"
    line = LineChart()
    line.title, line.legend, line.width, line.height, line.style = "Finished per day", None, 19, 8, 10
    line.add_data(Reference(ws, min_col=2, min_row=first, max_row=ws.max_row))
    line.set_categories(Reference(ws, min_col=1, min_row=first, max_row=ws.max_row))
    line.series[0].graphicalProperties.line.solidFill, line.series[0].smooth = INK, False
    line.title.overlay = False
    line.x_axis.number_format, line.x_axis.delete, line.y_axis.delete = "d mmm", False, False
    ws.add_chart(line, "F24")
    ws.append([])
    _head(ws, ["Data quality (everyone who finished)", "Players"])
    for key, label in [("attention_failed", "Failed the attention check"), ("speeders", "Too fast to have read it"), ("quick_tap", "Rushed the flag vote"),
                       ("contradictions", "Contradicting answers"), ("possible_duplicates", "Possible duplicate device"), ("replays_excluded", "Replays kept out of the data")]:
        _add(ws, [label, rep["quality"][key]])
    for row in ws.iter_rows(min_row=2, min_col=1, max_col=1):
        row[0].alignment = Alignment(horizontal="left")
    _widths(ws, 40, 24, 14, 18)


def _charts(ws: Worksheet, rep: dict) -> None:
    ws["A1"], ws["A1"].font = "One chart per question", BIG
    ws["A2"], ws["A2"].font = "Share = of the people who answered that question. Where several answers were allowed, shares add up to more than 100%.", SOFT
    _widths(ws, 46, 10, 10)
    used, at = 2, 4
    for d in rep["dist"].values():
        if not d["n"]:
            continue
        for _ in range(at - 1 - used):
            ws.append([])
        opts = d["options"] if d["ordered"] else sorted(d["options"], key=lambda o: -o["count"])
        first = _head(ws, [d["title"], "Players", "Share"]) + 1
        for o in opts:
            ws.cell(_add(ws, [o["label"], o["count"], o["count"] / d["n"]]), 3).number_format = "0%"
        last = ws.max_row
        ws.cell(_add(ws, [f"{d['n']} answered"]), 1).font = SOFT
        tall = _bars(ws, d["title"][:90], first, last, 3, f"E{first - 1}")
        used = ws.max_row
        at = max(used + 3, first + int(tall / 0.53) + 3)


def _compare(ws: Worksheet, rep: dict) -> None:
    ws["A1"], ws["A1"].font = "Two questions at a time", BIG
    ws["A2"], ws["A2"].font = "Each row: the share of that group who picked the answer in the column.", SOFT
    ws.column_dimensions["A"].width = 40
    for x in rep["xt"].values():
        if not x["rows"]:
            continue
        ws.append([])
        ws.cell(_add(ws, [f"{x['row_title']}  ×  {x['col_title']}"]), 1).font = BOLD
        first = _head(ws, ["", *[c["label"] for c in x["cols"]], "Players"]) + 1
        for r in x["rows"]:
            n = _add(ws, [r["label"], *[r["cells"].get(c["value"], 0) / r["n"] for c in x["cols"]], r["n"]])
            for i in range(2, len(x["cols"]) + 2):
                ws.cell(n, i).number_format = "0%"
        area = f"B{first}:{get_column_letter(len(x['cols']) + 1)}{ws.max_row}"
        ws.conditional_formatting.add(area, ColorScaleRule(start_type="num", start_value=0, start_color="FFFFFF", end_type="max", end_color="9A9A9A"))
    for i in range(2, max(ws.max_column, 2) + 1):
        ws.column_dimensions[get_column_letter(i)].width = 17


def _sheet(ws: Worksheet, header: list, rows, width: int = 18) -> None:
    _head(ws, header)
    for r in rows:
        _add(ws, r)
    ws.freeze_panes, ws.auto_filter.ref = "B2", ws.dimensions
    _widths(ws, *[width] * len(header))


def workbook(rep: dict, about: list[tuple[str, str]], readable: tuple[list, list], codes: tuple[list, list]) -> bytes:
    wb = Workbook()
    _overview(wb.active, rep, about)
    _charts(wb.create_sheet("Charts"), rep)
    _compare(wb.create_sheet("Compare"), rep)
    ws = wb.create_sheet("All numbers")
    _sheet(ws, ["Question", "Answer", "Players", "% of those who answered", "% of all players", "Answered", "All players"],
           ([d["title"], o["label"], o["count"], o["count"] / d["n"] if d["n"] else None, o["count"] / d["base"] if d["base"] else None, d["n"], d["base"]]
            for d in rep["dist"].values() for o in d["options"]))
    for row in ws.iter_rows(min_row=2, min_col=4, max_col=5):
        for c in row:
            c.number_format = "0.0%"
    _widths(ws, 50, 42, 10, 14, 14, 11, 11)
    if rep["segment"] == "women_core":
        names = {t["id"]: t["label"] for t in rep["text"]["themes"]}
        asked = {"q32_honest": "What no brand gets right", "q28_love": "Favourite brand and why"}
        ws = wb.create_sheet("Text answers")
        _sheet(ws, ["Question", "Answer, as typed", "Themes"], ([asked[t["k"]], t["t"], ", ".join(names[x] for x in t["th"] if x in names)] for t in rep["text"]["answers"]))
        _widths(ws, 28, 90, 40)
    _sheet(wb.create_sheet("Responses"), *readable)
    _sheet(wb.create_sheet("Responses (codes)"), *codes)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
