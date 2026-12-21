# Pipeline: from a shared link to the dashboard, the Excel and the PDF

What the code actually *does*. `README.md` covers setup, deploy and the launch checklist. This file follows one player from
the moment they open the link to the moment their answers show up as a chart. It has six parts:

- **Part A:** the link and the open count (top of the funnel)
- **Part B:** one play, screen by screen: session, autosave, the two finish lines
- **Part C:** what the server does when a player finishes (validation, persona, quality flags, city fix)
- **Part D:** referrals and channels: how we know where every player came from
- **Part E:** the dashboard: every number, where it comes from, and the filters
- **Part F:** access, exports and housekeeping

Every URL below sits under the base path `/servey-play` (`BASE_PATH`); API paths are written without it.

Updated 17 Dec 2026 (game redesigned as a dark studio with a 3D twin, a Quick or Detailed choice (`q0_length`) and a faint "She rocks" watermark; dashboard redesigned in colour with section navigation).

Rules that hold everywhere:
- **One source of truth.** `backend/survey/survey.v1.json` holds every screen, question, option, branch, persona rule and
  quality rule. The game draws from it, the server validates against it, and the dashboard labels every chart from it. Change wording
  or options there and nowhere else.
- **The server decides.** The browser's route, persona and pass number are for display only; the server recomputes all of them
  when a player finishes. An answer to a question that was not on the player's route is dropped.
- **Answers are anonymous.** No name or phone is needed to play. Contact details live in a separate table (`waitlist_leads`)
  that is never joined to answers, and they are shown masked on screen.
- **Nobody is thrown out.** Speeders, failed attention checks and the rest are *flagged*, never blocked. The dashboard decides
  what to count (the **Data** filter).
- **Only the first play counts.** A device's second play is saved but marked `is_sandbox_replay` and never enters the charts.
- **No dummy data in production.** `seed-demo` and `purge-demo` refuse to run when `ENV=prod`. Demo rows are always marked
  (device hash starts `demo`, QA plays carry `utm_source=qa`) so `purge-demo` can remove them exactly.

---

## Part A - The link and the open count

| Step | What happens | Code |
|---|---|---|
| 1 | Someone opens `/servey-play/`, maybe with `?ref=CODE` (a friend's card) or `?utm_source=…` (a campaign link) | `frontend/src/play/state.ts` (`REF`, `UTM`) |
| 2 | The page creates a random device token once and keeps it in localStorage | `state.ts` (`deviceToken`) |
| 3 | The page calls `POST /api/v1/open` with the token, ref and utm | `frontend/src/play/main.ts`, `backend/app/routers/public.py` (`link_open`) |
| 4 | The server stores **one row per device per IST day** in `link_opens`: day, salted device hash, channel, ref code. A reload the same day changes nothing (`ON CONFLICT DO NOTHING`) | migration `0002_link_opens.py`, model `LinkOpen` |

No answers, IP or browser details are stored here. Rate limit: 30 calls per IP per 10 minutes.

Opening the page does **not** create a play. A play starts only when the player moves past the first screen (Part B).

## Part B - One play

| # | Moment | Call | What is stored |
|---|---|---|---|
| 1 | First move past S00 | `POST /api/v1/sessions` | a `responses` row: device hash, attempt number, ref code, utm, a fresh 8-character **share code**. A device that already finished once gets `is_sandbox_replay = true` |
| 2 | Every screen | `PUT /sessions/{id}/progress` (debounced) | answers so far, the path of screens seen, time on each screen, the last screen reached (`current_screen`) |
| 3 | "Reveal my twin" (S19, or MPASS for male allies) | `POST /sessions/{id}/complete` stage 1 | Part C runs; the player gets a persona and a pass number |
| 4 | Bonus Stage (S20-S21, women only) | `POST /sessions/{id}/complete` stage 2 | Q27, Q28, Q32, Q33, and `stage2_completed_at` |
| 5 | Optional "claim your early-access code" | `POST /api/v1/leads` | `waitlist_leads` row: contact, marketing consent, segment and persona (copied), **no link back to the answers** |

The game never waits on the network. Answers are saved on the phone first and synced with retries, so a weak connection loses nothing.

Two quests, chosen at S01:
- **Women (`women_core`):** S02 avatar → S03 age and city → movement (S04-S08A, or S06B-S07B if not active) → style, body and fit
  (S09-S15) → attention check (S15b) → price (S16a-S16b) → shopping and community (S17-S18b) → Player Card (S19) → Bonus Stage (S20-S21).
- **Male allies (`male_side_quest`):** M1-M7 → Founding Ally Pass (MPASS).

## Part C - When a player finishes (stage 1)

Code: `backend/app/routers/public.py` (`complete`), `backend/app/survey.py`.

1. **Route rebuilt from the answers** (`walk`). Answers to screens not on that route are dropped.
2. **Every value validated** against the survey file (option exists, multi-select limits, exclusive options, the rating grid
   complete). A required answer missing → `422`, and the partial progress is kept.
3. **Persona** (women only): the first matching rule in `personas`, else `defaultPersona`.
4. **City and tier** (`clean_city`, `tier_for_city`): the typed city is cleaned (old names, misspellings and areas map to a
   city, for example *bombay → Mumbai*, *gurgaon → Gurugram*, *hubli → Hubli-Dharwad*), then the tier is read from
   `backend/survey/cities.json`. A city on no list counts as **Tier 3** and is marked "needs a check" on the dashboard. Add a
   spelling to `aliases` in `cities.json` to fix it for everyone.
5. **Quality flags** (`quality_flags`), all silent:

   | Flag | Rule |
   |---|---|
   | `attention_passed` | S15b answered "Mango" |
   | `is_speeder` | stage 1 faster than `quality.speederStage1Seconds` for that quest (40 s women, 15 s male allies) |
   | `is_straightliner` | the same answer on every Q16 fabric row |
   | `contradictions` | any rule in `quality.contradictions` matched |
   | `possible_duplicate` | same IP + browser as a finished play from a *different* device token (shared phones: flagged, not excluded) |

6. **Pass number** from `pass_no_seq` (starts at 1001), first plays only.

## Part D - Referrals and channels

**How we know a friend brought someone:** every player has a share code. The share button on the Player Card links to
`/servey-play/?ref=<their code>`. When a friend opens that link, the code is saved on the friend's play (`responses.ref_code`) and on their
link open. Because the code also sits on the sharer's own row (`responses.share_code`), the dashboard can say *which* player
brought how many friends, without knowing who anyone is.

A ref code that matches no player's share code is a **campaign code** (for example a creator's own code such as `KAVYA21`). It still
counts as a referral and is listed separately.

**Channel** (`survey.channel_of`), used on link opens and plays alike:

| Order | Looks at | Channel |
|---|---|---|
| 1 | `utm_source` / `utm_medium` / `utm_campaign` contain whatsapp, wa | WhatsApp |
| 2 | … instagram, ig, insta, meta, facebook, fb | Instagram |
| 3 | … creator, influencer, collab, ugc | Creators |
| 4 | … qr, gym, studio, poster, flyer | Gym / studio QR |
| 5 | no utm but a ref code | Friend referral |
| 6 | any other utm | Other campaign |
| 7 | nothing | Direct |

So for clean channel numbers, every link you post must be tagged, for example `…/servey-play/?utm_source=whatsapp&utm_campaign=launch`.
Q33 ("how did you find us") is asked only when the link was not tracked.

## Part E - The dashboard

`/servey-play/admin/` (private). Code: `frontend/src/admin/` (`main.ts` shell and filters, `dashboard.ts` sections, `charts.ts` chart pieces,
`raw.ts` raw data, `dom.ts` small helpers, `sample.ts` made-up data for design preview, never in the production build), `backend/app/routers/admin.py`. The whole page comes from **one call**, `GET /servey-play/admin/api/report`. "Compare any two
questions" calls `/admin/api/crosstab`.

**Filters** (a bar that stays on screen on wide screens; a numbered "On this page" list jumps between sections), applied on the server:

| Filter | Values | Effect |
|---|---|---|
| % / Count | | display only |
| % of those who answered / % of all players | | the share's denominator: people who answered that question, or everyone in the view |
| Quest | Women, Male allies | which segment |
| When | all time, 7, 14, 30 days (IST) | by start date; link opens by open date |
| City tier, Age, Persona | | demographic filters (persona: women only) |
| Data | Clean (default), All finished, Flagged | Clean = first play, not a replay, attention passed, not a speeder |

**Sections** (women; the male quest has its own set: who he is, gifting, home and the men's line):

| Section | What | Source |
|---|---|---|
| KPIs | Link opens · Twins built · Completion (built ÷ link opens, all data) · Bonus Stage (of card holders) · Median time to the card · Via referral | `link_opens`, `responses` |
| Key findings | sentences written from the data: top pet peeve, strongest fabric need, leggings price, top vibe, top barrier, meet-up interest, top persona, top text theme. A share based on fewer than 30 answers says "small sample" | `dashboard.ts` `findings` |
| Reach | drop-off from opened link to the Bonus Stage (date filter only), twins built per day (21 days), channels, city tier, **Who brings friends** | `_funnel`, `referrals` |
| Who she is | personas, age, the town she describes, how often she moves, the twin she built | |
| Movement | what she does and where, what stops her vs what would help (Q9 and Q10) | |
| Style and fit | outfit × coverage (Q12 × Q13), pet peeves, pet peeves by city tier, the other fit answers | |
| Real bodies | Q12b, and each Q12c follow-up | |
| Price | how high the price can go (Q21-Q23) and the other price answers | |
| Shopping and brands | where she buys, what she trusts, brands | |
| Community | meet-ups, the post that stops her scroll, how she found the game | |
| In her words | open answers: word cloud, themes with example quotes, latest answers. Themes are keyword groups in `backend/app/textthemes.py`; edit the lists to tune them | |
| Compare two questions | heatmap of any two questions (or persona, tier, channel). Cell = share of the row's people who picked the column answer | `/crosstab` |
| Data quality | attention fails, speeders, straight-liners, contradictions, possible duplicates, replays kept out; typed cities vs cleaned | `cities` |

Every panel has **View as table** and an **n** line. Every mark has a hover tooltip with the count and the base.
Colour has a fixed job: indigo for plain bars, pink for the top answer, one teal ramp for ordered answers and the heatmap, and indigo / teal / marigold / pink in that order (each with its own mark shape) when groups share a chart. Orange with an icon marks a data-quality warning; red is only for errors. Nothing is told apart by colour alone.

To look at the dashboard without a database: `VITE_OFFLINE=1 npm run dev`, then open `/servey-play/admin/`. It fills with made-up plays under a "SAMPLE DATA" banner and skips sign-in; downloads need the real server.

**Raw data** tab: `survey_responses`, one row per play (finished, or everyone who started), with search, the last screen reached,
channel, utm, ref code, city as typed vs cleaned (shaded cells = fixed by the script or needs a check, see the key above the table), quality flags and every answer as
text. Below it, `waitlist_leads` (admins only) with masked contacts.

## Part F - Access, exports, housekeeping

**Who can sign in:** only the exact addresses in `ADMIN_EMAILS` (`backend/.env`), and only if they are active admin users
(`python -m app.cli add-admin …`, which refuses any address not in `ADMIN_EMAILS`). Sign-in is a 6-digit code by email
(GoDaddy SMTP), valid for 10 minutes, stored only as a hash. Any other address gets the same "if you have access…" message and no
email, so the page reveals neither the domain nor the list. The session is an httpOnly cookie limited to `/servey-play/admin`.

**Exports** (all follow the current filters):

| Button | What | Code |
|---|---|---|
| PDF | the dashboard as printed by the browser (A4, filters and buttons hidden, tables kept) | `admin.css` `@media print` |
| Download Excel | `Overview` (filters, KPIs, drop-off), `Charts` (real Excel charts), `Compare`, `All numbers` (every answer: count and shares), `Text answers`, `Responses` (one row per play, in words), `Responses (codes)` (the same as codes) | `/admin/api/export.xlsx` (`backend/app/excel.py`) |
| CSV | one row per play, UTF-8 with BOM so ₹ shows in Excel | `/admin/api/export.csv` |
| Leads CSV | full contacts, admins only; handle as personal data | `/admin/api/leads.csv` |

**Housekeeping commands** (`backend`, venv active):

```bash
python -m app.cli seed-demo 900   # demo plays + link opens for trying the dashboard (refused in prod)
python -m app.cli purge-demo      # removes demo plays, their link opens and ?utm_source=qa plays; resets the pass counter
alembic upgrade head              # 0001 initial, 0002 link_opens
```

## Every possible outcome, at a glance

| Situation | What happens | Where it shows |
|---|---|---|
| Opens the link, never plays | one `link_opens` row | top of the funnel only |
| Plays partway, leaves | a `responses` row with the last screen reached | funnel step losses; Raw data → "Everyone who started" |
| Finishes stage 1 | persona, pass number, flags | every chart (if Clean) |
| Finishes the Bonus Stage | Q27-Q33 too | Bonus KPI, brands, text answers |
| Plays again on the same phone | saved as a replay | only in the Data-quality "replays kept out" count |
| Fails the attention check / too fast | finished but flagged | left out of Clean; visible under Data → Flagged |
| Types a city we don't know | counted Tier 3 | orange with a warning icon in "Typed cities" and Raw data: add an alias |
| Came from a friend's card | `ref_code` = friend's share code | Via referral KPI, Who brings friends |
| Leaves a contact | `waitlist_leads` row, not linked to answers | Raw data → waitlist (admins), Leads CSV |

## Not built yet

- **Nightly PDF email.** The design shows a scheduled email of the dashboard PDF. It needs a scheduled job on the server
  (a headless browser to print, plus SMTP). Today the PDF is the **PDF** button.
- **Adding or removing people from the dashboard page.** Access is the server list `ADMIN_EMAILS` by choice, so nobody can add
  themselves from the browser.
- **"Other" text boxes.** The design groups text typed into "Other"; the current questionnaire has no "Other, please type" fields, so
  the text section covers Q28 and Q32.
