# Movement Twin admin dashboard: QA report ("Meera", research lead)

Tested 2026-12-12 against the local stack (http://localhost:5180/servey-play/admin/) using a minted local admin session. I tested 1440x900, 1280x800, 1366x768 and 390x844 (phone), plus print emulation and `page.pdf`. I checked numbers against `/report`, `/rows`, `/crosstab`, the CSV and XLSX exports, and read-only DB queries (`SessionLocal`).

The local DB had 3 responses at the start and about 40 by the end, as other testers added plays during the session. Numbers in the evidence lines are snapshots from the moment of each check. To exercise charts at realistic scale (large counts, Tier 2 majority, long city names, Devanagari and emoji text), I intercepted `/report` in the browser and served a changed copy of the real JSON. Nothing was written to the DB. Those findings say "(synthetic)".

Scripts are in `scratchpad/tools/meera_lib.js` and `m1.js` to `m11.js`, plus `scratchpad/meera/recon.py` and `db.py`. Screenshots are under `scratchpad/qa_reports/meera/`.

The reconciliation sweep ran 108 filter combinations: Quest x When x tier x age x persona x data quality. In every combination, KPI "built", `base`, `dist.*.base`, `/rows` total, CSV row count and XLSX Responses row count all matched. Opening the sample XLSX files in code turned up no mismatches. The bugs below are in how numbers are labelled, scoped and displayed, not in the row filter itself.

---

### [P0] Donut centre labels show the wrong answer ("81% say yes" when 81% said No; "73% Tier 1" when it is Tier 2)
- Panel / control: Reach › City tier; Brand and community › Community app
- Steps: Open the dashboard. On real data, Q31 was 0 Yes / 2 Maybe. Synthetic run: Tier 2 = 73%; app "No" = 81%.
- Expected vs actual: The centre should name the answer whose share it shows. Actual: `donut()` always prints the share of the **largest** slice, but the caller hard-codes the caption ("Tier 1", "say yes"). On real data the Community app ring reads **"100% say yes" while Yes = 0%**. In the synthetic run, City tier read "73% Tier 1" (Tier 1 was 8.1%) and Community app read "81% say yes" (Yes was 4.1%). These rings are likely to end up in a deck screenshot.
- Evidence: `qa_reports/meera/c1440_c09.png` (real data, 100% say yes with Yes 0%); `syn_tier.png`, `syn_app.png` (synthetic).
- Cause: `frontend/src/admin/charts.ts:138-140` (`top` = max slice, `o.center ?? top.label`); callers `dashboard.ts:228` (`center: 'Tier 1'`) and `dashboard.ts:291` (`center: 'say yes'`).
- Fix: Let callers pass the value to feature (`centerValue: '1'` / `'yes'`) and compute that option's share. Or drop the fixed caption and always print `top.label`.

### [P0] Changing a filter and then clicking %/Count (or switching tab) before the report loads freezes the page and shows stale data under the new filter
- Panel / control: Filter bar, %/Count, base toggle, Dashboard/Raw tabs
- Steps: Set Age = 25–30, then click "Count" within about 1 s, before `/report` returns. I added 2.5 s of latency to make it repeatable. Alternative: change Data, then click "Raw data" while loading.
- Expected vs actual: The new filter's data should render. Actual: the in-flight report is thrown away (`id !== drawing`), and the toggle redraw renders the **old all-ages report while the Age dropdown says 25–30**. `body.busy` is never cleared, so `main` stays at `opacity .55; pointer-events:none`. Filters, toggles, compare, tables and raw-data search are all dead until a full page reload. Clicking the controls afterwards does nothing.
- Evidence: `race_stuck.png` (Age 25–30 selected, KPIs and intro still "3 clean women" from All ages, greyed out). The script log shows `busy: true`, `pointer-events: none` after 4 s; the same on the Raw tab (`race_raw.png`).
- Cause: `frontend/src/admin/main.ts:170-183`. The stale branch at line 173 returns before `classList.remove('busy')` (line 181). The toggles at lines 117-118 call `draw(false)`, which renders `report` even though a reload is pending.
- Fix: Track `pendingReload`. In `draw(false)`, if a reload is pending, just re-await it. Always remove `busy` in a `finally`, or only for the latest id. Store the filter key with `report` and force a reload when it differs from the current `qs()`.

### [P1] Completion KPI ignores every filter except date (and mixes quality bases)
- Panel / control: KPI "Completion", with tier, age, persona and Data filters
- Steps: Women, Clean → Completion 26% (Twins built 6). Set City tier = 3 → Twins built **0**, Completion still **26%**. Age 55+ → built 1, Completion 26%. Flagged → built 4, Completion 26%.
- Expected vs actual: A completion rate next to a filtered "Twins built" should move with it, or be clearly labelled as global. Actual: the numerator is `built_all` (all filters off, all quality), so "0 built, 26% completion" sits side by side. Even unfiltered, Twins built (clean) 3 and Completion 4/29 = 14% use different bases (`print_c0.png`). The explanation is only in a hover tooltip, which doesn't exist on touch.
- Evidence: API sweep (`/report?segment=women_core&tier=3`: built 0, built_all 10, opens 39, completion 0.256).
- Cause: `backend/app/routers/admin.py:220,276`; `frontend/src/admin/dashboard.ts:240`.
- Fix: Use `len(rows)/opens`, or show "n/a with demographic filters", since opens can't be split by tier or age. Label the KPI "all finished (any quality)" on the card itself.

### [P1] Funnel "Started playing" counts both quests, which inflates the first drop-off of each quest funnel
- Panel / control: Reach › Where players drop off (both quests)
- Steps: Women: Started 21 → "S01 · chose her own quest" 11 (−48%). Male: Started 21 → "M0 · chose the ally quest" 7 (−67%). DB: 11 women, 7 male, 3 no quest yet.
- Expected vs actual: The step-2 drop should be quest drop-off. Actual: "Started playing" is every non-replay play of either quest, so other-quest players look like drop-off. In the women view, 7 men count as "lost". The XLSX Summary "Drop-off" block copies the same numbers.
- Evidence: `recon` output; `c1440_c01.png`, `print_c1.png`.
- Cause: `admin.py:202-206` (`len(started)` over all segments).
- Fix: Label the row "Started (any quest)" and compute the next step's % from "chose a quest" for both quests combined, or show the split explicitly (women / men / undecided).

### [P1] Funnel "S19 · Player Card" disagrees with KPI "Twins built" on the same screen
- Panel / control: KPI row vs funnel
- Steps: Default view (Clean).
- Expected vs actual: Same concept, same number, or an explicit note. Actual: KPI Twins built **3** vs funnel S19 Player Card **4** (later 6 vs 10). The funnel ignores the Data quality setting; the KPI respects it. The small "date filter only" subtitle doesn't explain the gap.
- Evidence: `print_c0.png` (KPI 3), `print_c1.png` (S19 = 4).
- Cause: `admin.py:205` vs `admin.py:219`.
- Fix: Apply quality to the funnel's last steps, or add a "flagged" annotation to the S19 row (e.g. "10 (6 clean)").

### [P1] XLSX/CSV export is open to formula injection from player-typed text
- Panel / control: Excel and CSV downloads (dashboard and Raw data)
- Steps: Any player types `=HYPERLINK("http://evil","click")` (or `+`, `-`, `@` prefixes) in Q28/Q32/city/utm. The answer goes into the export.
- Expected vs actual: Text cells should be stored as text. Actual: `openpyxl` turns any string that starts with "=" into a **formula** (verified: `ws.append(['=HYPERLINK(...)'])` → `data_type 'f'`). The CSV writer doesn't escape these either. Progress saves accept arbitrary values for known keys (`public.py:39-43`), so choice fields can carry payloads too. An analyst who opens the workbook runs it.
- Evidence: openpyxl check in session log; `syn_latest.png` shows such text flows to the dashboard as typed (HTML is escaped there, which is good).
- Cause: `admin.py:356-369` (values passed through), `admin.py:372-380`, `admin.py:449-450`.
- Fix: For every str cell starting with `= + - @ \t \r`, prefix a `'`. For XLSX, set `cell.data_type = 's'` explicitly. Validate choice answers against options on save.

### [P1] Area chart tooltip shows the wrong day
- Panel / control: Reach › Twins built per day (hover)
- Steps: Hover near the left of the chart, then move right, then back left.
- Expected vs actual: The tooltip should follow the hovered day. Actual: the first hover shows nothing. Later hovers show the **previous** position's text: pointing at 25 Nov showed "12 Dec: 3 twins built", and pointing at 12 Dec showed "25 Nov: 0".
- Evidence: m3 log (`area L after { text: '12 Dec: 3 twins built' }` while hovering at 20% of the width); `tip_area.png`.
- Cause: `charts.ts:34-39` sets `tip.textContent` only on `pointerover` (once on enter), while `charts.ts:257` updates `svg.dataset.tip` on `pointermove`.
- Fix: In the global `pointermove`, refresh `tip.textContent = t.dataset.tip` from `closest('[data-tip]')`, or have the area chart write into the tooltip directly.

### [P1] Session expiry on Raw data / Compare leaves blank panels instead of returning to sign-in
- Panel / control: Raw data search/pager; "Compare any two questions"; Access panel
- Steps: Load Raw data, then the session cookie goes away (expiry or sign-out in another tab), then type in Search. Same on the dashboard: change a Compare dropdown.
- Expected vs actual: Return to sign-in with "Your session expired". Actual: the table area goes **blank**. `AuthError` has an empty message, so `empty(e.message)` renders an empty `<p>`. The header still says "3 rows" and the user stays signed in visually. Compare shows `<p class="empty"></p>`. Exports open a raw JSON page `{"detail":"Sign in required"}`. When the dashboard itself does bounce to login, it gives no reason.
- Evidence: m5 log (`B raw after expiry: host ''`, `D compare after expiry: <p class="empty"></p>`, export 401 JSON); `raw_expired.png`.
- Cause: `raw.ts:70` (catch), `dashboard.ts:120`, `main.ts:142`, `main.ts:177/201` (login() takes no message).
- Fix: Route every `api()` 401 through one handler that calls `login('Your session expired — sign in again')`. Make export buttons `fetch` → blob, and handle 401 the same way.

### [P1] PDF/print has no filter context
- Panel / control: "PDF" button (print stylesheet)
- Steps: Set filters → PDF.
- Expected vs actual: A shared PDF must say what it shows: quest, date range, tier, age, persona, data quality, generated-at (IST). Actual: the print CSS hides `.filters` and `.dl`. The only context is "Signed in as … 3 clean women in this view." There are no dates, no filter list and no timestamp, and the signed-in email is printed. A Tier 3 + 18–24 PDF looks the same as an all-data one.
- Evidence: `print_c0.png`, `print.pdf`.
- Cause: `admin.css:284`; `main.ts:159-162`.
- Fix: Add a print-only header block listing the active filters, n, and the generation time in IST.

### [P2] Key findings change with the "% of all players" toggle, despite the note saying they don't
- Panel / control: Key findings + base toggle
- Steps: Toggle "% of all players".
- Expected vs actual: The note says shares follow "% of those who answered". Actual: lines built with `shareOf()` switch base. "For women not moving now, the biggest barrier is low energy (100%)" becomes **(67%)**: it divides by all women, including active ones who were never asked Q9. The pet-peeve line still says "of women who answered" while using the other base. Other lines (leggings, meet-ups) stay on the answered base, so the box mixes the two.
- Evidence: m3 log (findings answered vs all).
- Cause: `dashboard.ts:27` (`shareOf` uses `denom`), note `dashboard.ts:96`.
- Fix: Use `o.count / d.n` in findings.

### [P2] Daily chart ignores the When filter and uses a different date basis
- Panel / control: Twins built per day + When
- Steps: When = 7 days.
- Expected vs actual: The chart should cover the selected window. Actual: it is always "Last 21 days", so 14 days of zeros sit before the 7-day window and look like "no activity", not "filtered out". Rows are also filtered by `started_at` but bucketed by `stage1_completed_at`. A player who starts at 23:50 IST on the last day before the window and finishes after midnight is dropped from both. Code-verified; not reproduced with live data.
- Evidence: m6 log (7-day request `from=2026-12-06`; panel still "Last 21 days", axis 22 Nov–12 Dec).
- Cause: `admin.py:226-229`, `dashboard.ts:225`.
- Fix: Build `days` from `max(from, end-20)` to `end`, title it with the real range, and filter by completion time for "built" metrics.

### [P2] Funnel can exceed 100% and shows "−0% from previous step"
- Panel / control: Where players drop off
- Steps: Opens are de-duped per device per day, but every play counts as "Started". Synthetic run with started > opens.
- Expected vs actual: Actual: "Started playing 122%", "+22% from previous step", and the bar is capped at 100%. On real data, steps with no change read "**−0%** from previous step".
- Evidence: `syn_funnel.png`; `c1440_c01.png`, `p_funnel.png` (−0%).
- Cause: `admin.py:206` (different units); `charts.ts:265-272`.
- Fix: Count distinct devices for "Started", or note the unit. Print "no drop" when the drop is 0.

### [P2] "Data quality" panel's "Replays kept out" is global and ignores quest and date
- Panel / control: Data quality
- Steps: Women view, Male view, or `from=2027-01-01`.
- Expected vs actual: The subtitle says "Across everyone who finished in this date range". Actual: "Replays kept out of the data = 2" in every view, including a 2027 range with 0 plays. The DB has 1 women replay and 1 male replay.
- Evidence: API (`replays_excluded: 2` for male + 2027 range).
- Cause: `admin.py:287`.
- Fix: Apply `f.dates()` and `segment ==` to that count.

### [P2] Male "Waitlist" KPI and XLSX "Waitlist sign-ups" ignore all filters and overstate "want the men's line news"
- Panel / control: Male KPI "Waitlist"; XLSX Summary
- Steps: Male, When = any, or API `from=2027-01-01`.
- Expected vs actual: Actual: Waitlist = 2 for a 2027 window with 0 plays. It counts every lead in the segment: any date, replays included (lead #3 came from a replay session), and regardless of `notify_mens_line`. The caption claims they "want the men's line news".
- Evidence: API result above; DB leads 3 and 4.
- Cause: `admin.py:270`, `dashboard.ts:241`.
- Fix: Filter by `created_at` range and `notify_mens_line` for that KPI, or relabel it "all male-quest sign-ups (all time)".

### [P2] "Via referral" counts campaign/creator codes as "from a friend's link"
- Panel / control: KPI Via referral
- Expected vs actual: The referrals panel itself separates player codes from campaign codes, but the KPI counts any `ref_code`. Code-verified; local data has no refs.
- Cause: `admin.py:279`, `dashboard.ts:243`.
- Fix: Count only refs whose code matches a player `share_code` (`owners`), or rename the KPI to "Via a ref code".

### [P2] Raw data and leads timestamps use the viewer's browser timezone, unlabelled
- Panel / control: Raw data created_at/updated_at, waitlist created_at
- Steps: Browser in America/New_York.
- Expected vs actual: IST, like the exports and date filters. Actual: "12 Dec, 06:12" for a play at 16:42 IST, with no zone shown. The XLSX for the same row says 16:42.
- Evidence: m6 log (NY rows), `raw_1440.png` (IST browser).
- Cause: `raw.ts:15` (`toLocaleString` without `timeZone`).
- Fix: `timeZone: 'Asia/Kolkata'` and an "IST" header suffix.

### [P2] Raw-data search: persona names don't match; "%"/"_" and JSON keys match everything
- Panel / control: Raw data › Search
- Steps: Search "Everyday" (visible in the persona column as "The Everyday Athleisure Pro") → **0 rows**. Search "%" or "q2_age" → all rows.
- Expected vs actual: The placeholder promises persona search; the column shows display names, but only ids are searched. LIKE wildcards aren't escaped, and the JSON text cast includes keys.
- Cause: `admin.py:324-327`.
- Fix: Map persona and option labels to ids before querying, escape `%_\`, and search `jsonb` values only.

### [P2] Exports are code-only and ambiguous for a researcher
- Panel / control: CSV / XLSX
- Expected vs actual: Actual: Responses columns hold raw codes (`athleisure_pro`, `18_24`, `self`, `s2`), with no labels sheet or codebook. In the XLSX "Questions" sheet the question column is the on-screen prompt with no Q-number: "First, make her look like you" appears for both skin **and** hair, "Whoa, a quick glitch!" is the attention check, and "Honest reality check" is Q20 spend. CSV row order isn't deterministic (no ORDER BY; it differs from Raw data's newest-first). Booleans export as `True/False`. Timestamps carry microseconds. The filename date is the server's local date, not IST.
- Evidence: `meera/dl/w.csv`, `meera/dl/w.xlsx` (inspected in code).
- Cause: `admin.py:345-369`, `429-437`, `386`.
- Fix: Add a "Codebook" sheet (key, Q#, title, value→label), a Q# column in Questions, `order_by(started_at)`, and IST dates.

### [P2] Compare tool: four identical "Q12c · What would help most on those days?" options; list order jumps around
- Panel / control: Compare any two questions
- Expected vs actual: Each option must be distinguishable. Actual: periods, pregnancy, heat and joints all have the same label. The order is Q11/Q12/Q13/Q14/Q17/Q15/Q12b/Q12c/Q11/…, and "Q20 · Honest reality check" doesn't say spend.
- Evidence: m9 log (women options).
- Cause: `dashboard.ts:104`.
- Fix: Use the dashboard panel titles (e.g. "Q12c · Help on period days"), sorted by Q number.

### [P2] Phone (390 px): page scrolls sideways; access panel and tab labels clip
- Panel / control: Whole page at 390x844
- Steps: Open on a phone.
- Expected vs actual: No horizontal scroll. Actual: document width is **865 px**. The "Pet peeves by city tier" table (13 columns) isn't inside a scroll wrapper. The opened Access panel overflows its card: the Admin badges and Copy button are cut off. The "Raw data" tab wraps and clips in the 52 px bar, and "Everyone who started" is truncated. Tooltips never appear on tap, so all hover-only explanations (Completion basis, city status) are unreachable. Charts are otherwise readable as one column, and the filters wrap well.
- Evidence: `p390_top.png`, `access_phone.png`, `p_raw.png`, m8 log (`sw: 865`, culprit `TABLE.tbl` in Pet peeves by city tier; tap tip false).
- Cause: `charts.ts:173-175` (xtTable not wrapped); `admin.css:71,77` (`.access` 1fr track and `.link-row code` without `min-width:0`); `admin.css:44-50,273-275`.
- Fix: Wrap tables in `overflow-x:auto`, use `grid-template-columns:minmax(0,1fr)`, `.link-row code{min-width:0}`, `white-space:nowrap` on tabs, and show tooltips on tap and focus.

### [P2] Print: wide table overflows A4; collapsed tables vanish
- Panel / control: PDF
- Expected vs actual: Actual: "Pet peeves by city tier" overflows its box in print emulation. Tables that are collapsed by default (Twins per day, Latest answers) are dropped from the PDF, and the print CSS hides every `summary`, so their data isn't recoverable.
- Evidence: m7 log (`over: ['Pet peeves by city tier']`), `print_c1.png`.
- Cause: `admin.css:286-292`.
- Fix: In print, force `details{display:block}` content, add `.tbl{font-size:9px}`, and allow table breaks.

### [P2] Dot plot has no scale, and tier colours depend on which tiers have data
- Panel / control: Pet peeves by city tier
- Expected vs actual: Actual: dots sit relative to the max share with no ticks, so 50% plots at the far right and reads as 100%. Colours follow row order (`SLOT[i]`), so "Tier 2" is blue when Tier 1 has no data and orange otherwise.
- Evidence: `c1440_c05.png`/`c06.png`.
- Cause: `charts.ts:214-227`.
- Fix: Use a fixed 0–100% (or 0–max with labelled ticks) axis and fixed colours per tier value.

### [P2] Large numbers clip on the daily chart's y-axis
- Panel / control: Twins built per day (synthetic large counts)
- Expected vs actual: Actual: the top tick "24688" renders as "4688" (cut by the 26 px left pad), with no thousands separator, unlike the rest of the UI (en-IN).
- Evidence: `syn_daily.png`.
- Cause: `charts.ts:231,242`.
- Fix: Format with `fmtN`, compact form (`24.7k`), and size the pad to the label width.

### [P2] "Latest answers" is not actually newest first
- Panel / control: Text answers › Latest answers ("Newest first")
- Expected vs actual: Actual: the order is whatever order the DB returns, since `_rows` has no ORDER BY. Above 3,000 answers, `texts[-3000:]` also keeps an arbitrary subset. Code-verified; local data has too few answers to show it.
- Cause: `admin.py:72-73, 252-258`.
- Fix: `order_by(Response.stage1_completed_at)` in `_rows`.

### [P3] Viewers (analyst role) can list every admin email
- `/access` has no role check (`admin.py:193`), and the Access panel shows the list to everyone. Unverified in the UI: every local user is an admin.

### [P3] Leads table ignores Quest and date filters; no paging
- Raw data › waitlist_leads shows male leads in the Women view and every date. The API is capped at 1,000 with no pager or notice (`admin.py:462-467`). Short emails reveal the whole local part ("ab@x.com" → "ab•@x.com", `admin.py:311`).
- The leads CSV writes `+917506424609` unquoted. Excel will likely drop the "+" or show it in scientific notation (unverified: not opened in Excel).

### [P3] Count mode leaves some numbers as %
- Donut centres (`charts.ts:140`) and Key findings stay in % under "Count". Acceptable, but the toggle claims to be global.

### [P3] Findings wording
- "0% say 'not see-through' is a must-have — the strongest fabric need" appeared with 0% must-haves (`dashboard.ts:60-61`; first load screenshot `d1440_top.png`).
- "(1 answers)" (`dashboard.ts:93`).
- Ties resolve silently. Persona "50% top persona" with two personas at 50% doesn't name either.

### [P3] Long, wordy labels
- Co-ord ring centre "Yes, love a matching set" spills over the ring (`c1440_c05.png`; `.donut-c small` max-width 70px).
- A long unbroken typed answer runs out of the "Latest answers" card (`syn_latest.png`; add `overflow-wrap:anywhere`).
- City table "Tier 2" wraps in the 1/3-width card (`syn_cities.png`).

### [P3] Other polish
- "View as table" is open by default on almost every panel. The page is about 14,800 px tall at 1440 with 3 responses. The open/closed state also resets on every toggle redraw (`charts.ts:52`).
- Empty cross-tabs ("What she does × where") still show an empty table with headers.
- "Data quality" heading is shown twice (section h2 and panel h3, `dashboard.ts:314`).
- Intro reads "6  women in this view." (double space, and it doesn't say "flagged") when Data ≠ Clean (`main.ts:162`).
- Raw "last_save_point" column shows a derived END/S19, not the stored save point (e.g. stored `LEAD` shows END; a male finisher would show "S19") (`raw.ts:58`).
- API: `/rows?offset=-5` → **500** (`admin.py:318`, add `ge=0`). `from > to` is accepted silently. Validation 422 `detail` is an array, which would render as "[object Object]".
- Access panel: the brief expected add/remove/role controls, but there are none. The list is fixed server-side (ADMIN_EMAILS) and the panel says so. That is by design, so I made no access changes.
- Login: the email regex rejects IDN addresses (e.g. `नाम@example.com`). Fine for the team, noted only.

---

## What works well
- **Totals reconcile.** Across 108 filter combinations, KPI built = base = per-question base = `/rows` total = CSV rows = XLSX Responses rows. `n ≤ base` holds everywhere, and the daily chart sum equals built.
- **IST is handled correctly** for the "When" presets (`from` is the IST calendar day even from a Honolulu browser), the backend date bounds, and export timestamps.
- **Leads are masked** on screen and the full-contact CSV is admin-only (`require_admin_role`). Contacts are never joined to answers.
- **Encoding is clean.** CSV ships with a UTF-8 BOM and `charset=utf-8`; ₹, Devanagari and emoji render correctly on the page. Player text is HTML-escaped (a `<b>` tag in an answer showed as literal text).
- **Login validation is solid.** Clear inline error, button disabled until the email is valid, auto-submit on 6 digits, and no disclosure of who has access.
- **Every chart has an n-line** and most have a data table. Multi-select questions are labelled "shares add to more than 100%". Small samples are flagged in findings.
- **Sign out works** even with a dead cookie (logout doesn't need auth), and the cookie is cleared.
- **Desktop layouts hold up.** 1440, 1366 and 1280 have no horizontal overflow, and the sticky filter bar works well.
