# Movement Twin — survey-methodology & data-integrity audit (Dr. Rao)

Date: 12 Dec 2026 · Local build only (http://localhost:5180/servey-play/, `utm_source=qa_rao`) · No repo files edited, DB read-only (SessionLocal), plays went through the public game/API only.

**Question asked:** can the client trust the data this produces?
**Short answer:** the answers that *do* reach the server are stored exactly as clicked. But (a) some complete, careful respondents never reach the dataset at all, (b) the speeder flag can be wrong for anyone with a weak connection, and (c) several questionnaire and dashboard choices bias the headline numbers. Fix the P0/P1 items before any paid distribution or client readout.

## How I tested

| Run | Device / IP | Plan | Session | Result |
|---|---|---|---|---|
| speeder | fresh | rushed every screen, all-"Must have" on Q16 | `7fecbd56` | stage1 40 s → `is_speeder`, `is_straightliner` true; answers exact |
| careful | fresh, own IP | branch A, multi-selects in a known non-display order, S12b = periods+joints, typed "bangalore", bonus with text | `de589d3e` | answers, multi-select order and text identical to clicks; 122 s; Clean |
| attnfail | fresh | branch B, want_start, tapped **Chai**, never bought + ₹3,000+, typed "Gaya" | `8c2f892d` | `attention_passed=false`, contradiction `never_bought_high_spend`, Day-One Spark, Tier 3 |
| offstart / offlong | fresh | offline from S00 until S12 / S17, then online | `2885d1b5` / `c3bb8eb4` | stage1_seconds 69 s / **17 s** against 125 s / 115 s on screen → offlong wrongly flagged as a speeder |
| offpay / offpay2 | fresh | offline from S18b until S20 / until LEAD, bonus played | `9b89ad25` / `ff225fd8` | offpay completed. **offpay2: stage 1 never recorded (3× HTTP 409)** |
| (first careful/attnfail attempts) | shared 127.0.0.1 | same plans | none | **HTTP 429 on every /sessions call**: played to the end and saw the card, **zero rows stored** |
| api_probe | one device token, 2 sessions | public API only | `d14e973e`, `9b2d206d` | both `attempt_number=1`, neither a replay; a progress PUT after completion rewrote stage-1 answers |

Backend tests: `17 passed` (`.venv/Scripts/python -m pytest -q`).

---

## P0: data lost or conclusions unusable

### [P0] A respondent whose stage-1 submit fails and who then plays the Bonus Stage is permanently lost from the dataset
- **Area:** client sync / completion (offline tolerance)
- **Evidence / steps:** run `offpay2`. I played normally online, went offline at S18b, tapped "Reveal my twin" (the card still shows locally), played S20 and S21 offline, and came back online at LEAD. The server answered `POST /sessions/ff225fd8…/complete` with **409 "Finish stage 1 first"** three times. Stored row: `stage1_completed_at=None, stage2_completed_at=None, persona=None, pass_no=None, current_screen=END`. All 35 answers sit in the row, but the row is excluded from every chart, KPI and export because it counts as "not finished". The player saw a persona and a finished game. The control run `offpay` (back online before the bonus) completed fine.
- **Why it matters:** silent, non-random data loss. It hits exactly the engaged respondents who play the bonus while on a patchy mobile connection, which skews toward lower-tier cities and commuters. Completion and the drop-off funnel are understated. The README promise that "a weak connection loses nothing" is false.
- **Cause:** `frontend/src/play/state.ts:129` (`this.s.pendingComplete = stage` overwrites a pending 1 with 2). `state.ts:116` then retries only stage 2. `state.ts:140` drops the pending state on 409/422. Server side: `backend/app/routers/public.py:162-164` rejects stage 2 without stage 1.
- **Fix:** keep a queue of pending stages and always send 1 before 2. Better still, let `complete(stage=2)` run the stage-1 completion first when it is missing, because the payload carries every answer. Never discard a pending completion on 409; resend stage 1.

### [P0] When session creation fails (rate limit or no network), the whole play stays on the phone. Same-IP crowds hit the limit at 20 starts per 10 minutes
- **Area:** session start / rate limiting
- **Evidence / steps:** my first `careful` and `attnfail` runs shared 127.0.0.1 with other QA agents. Every `POST /api/v1/sessions` returned **429** (about 80 retries logged). Both runs played to the END screen, the careful run including the bonus. The "careful" player even saw "The Covered-Up Chic Queen". Local state: `sessionId=null`, `pendingComplete=2` (careful) / `1` (attnfail). **Nothing was stored.** For the careful run, coming back later would hit the P0 above (409 on stage 2), so the play is lost even then.
- **Why it matters:** `start_limit = RateLimiter(limit=20, window_s=600)` is per IP. The README itself says Indian mobile IPs are shared (CGNAT), and colleges, offices and gyms share Wi-Fi. A WhatsApp-group launch or a gym-QR poster can easily produce more than 20 starts per 10 minutes from one IP. Those players are dropped silently and the operator gets no signal. The loss falls on clustered audiences (a single campus or gym), so it biases the sample. Production magnitude is **unverified**; the mechanism is verified locally.
- **Cause:** `backend/app/routers/public.py:19` and `:83`, plus `frontend/src/play/state.ts:70-77` (a failed start is swallowed; the game carries on as if saved).
- **Fix:** raise or remove the per-IP start limit (rate-limit on device token plus a global ceiling, or use nginx `limit_req` with burst). Log and alert on 429s. In the client, keep retrying the start in the background, and show a gentle "saving…" state on the card until the server confirms.

---

## P1: serious bias or bug

### [P1] Speeder flag is wrong for anyone whose first screens were offline: time is measured from when the server first heard from the phone
- **Area:** quality flags / timing
- **Evidence:** run `offlong` was offline S00→S16b and online from S17. The sum of the stored `screen_ms` for stage 1 is **114.5 s**, the bot's wall clock to S19 was 115 s, but `stage1_seconds=17` and `is_speeder=true`. The row is therefore dropped from the default **Clean** view. `offstart` (offline to S11) recorded 69 s against 125 s. The reverse also happens: `offpay` counted 136 s because the completion was delayed.
- **Why it matters:** "Clean" removes good respondents for having a poor connection, which again skews toward Tier 2/3 and mobile-data users. The flag is supposed to measure reading speed, not network quality.
- **Cause:** `backend/app/routers/public.py:149` (`stage1_seconds = now - r.started_at`, where `started_at` is the server insert time). The client's own `startedAt` and per-screen `screen_ms` are ignored.
- **Fix:** compute duration from the client's `screen_ms` (sum over stage-1 screens), capped and sanity-checked against the server-side span. Flag "timing unreliable" when the two disagree instead of calling the respondent a speeder.

### [P1] No answer-order randomisation anywhere except the attention check
- **Area:** questionnaire rendering
- **Evidence:** the recorded DOM option order is identical in all 7 runs for every substantive question, for example Q15 always `Hard to find size/fit, Waistband…, Bottoms ride up, See-through…, …, None of these`. Only `attn_check` varied (`Mango,Samosa,Umbrella,Chai` vs `Samosa,Umbrella,Mango,Chai`). Q16 fabric items are always in the same order.
- **Why it matters:** primacy effects are strongest exactly where this survey is most exposed: long chip lists on mobile with a cap. Examples are Q15 "up to 3" peeves (13 options), Q26 "up to 2", M4/M5 "up to 2", Q7, Q24, Q27 brands and Q9. "Top pet peeve" and "top barrier" headline findings will partly reflect position. The anchored options ("None of these", "Other", "I mix everything", "Not my thing") are already last in the file, which is good. They need to stay last after shuffling.
- **Cause:** `frontend/src/play/ui/fields.ts:26-31` (`ordered()` only shuffles when `f.shuffle`). Only `survey.v1.json:303` sets `shuffle`. Also `Math.random()-0.5` sort is a biased shuffle.
- **Fix:** add `"shuffle": true` to nominal lists (not ordinal scales such as age, spend, frequency or recency). Keep `exclusive`/`other` options pinned last. Use Fisher-Yates. Store the displayed order per respondent so order effects can be checked.

### [P1] S12c asks only one follow-up even when several conditions are ticked, so the joints/heat follow-ups come from a biased sub-sample
- **Area:** branching / sensitive block
- **Evidence:** in 5 runs I ticked S12b = periods + joints. Each time only `q12c_periods` was asked and stored. The dashboard shows `q12c_joints n=0`, `q12c_periods n=5`. By the priority `pregnancy > periods > heat > joints` (`survey.v1.json:241`), anyone who menstruates is never asked the joints or heat follow-up.
- **Why it matters:** the "Real bodies → each Q12c follow-up" panels present joint and heat needs as if they came from everyone with those issues. In fact they come mostly from people without periods (older or post-menopausal women). That is a systematically different population, so product conclusions from those panels are biased.
- **Cause:** `backend/app/survey.py:128-137` (`variant_for` returns the first match), mirrored in `frontend/src/play/survey/engine.ts:38-47`.
- **Fix:** ask a short follow-up per ticked condition (or a randomly chosen one, with the choice stored). Report each follow-up with "asked of n who ticked X".

### [P1] Never-buyers are forced to invent a spend and a shopping channel; the contradiction check catches only one combination
- **Area:** questionnaire / price data
- **Evidence:** run `attnfail` stored `q25_recency="never"` together with `q20_spend="3000p"` and `q24_channels=["local"]`. Both questions are `required` and neither has a "never bought / don't buy" option (`survey.v1.json:314-317`, `339-342`). Q20 is asked before Q25, so the route cannot skip it. Only `never` + `3000p` is flagged (`survey.v1.json:529`). `never` + `u500` passes silently.
- **Why it matters:** Q20 is the anchor for the whole price story ("price yes by usual spend"). Fabricated spends from non-buyers dilute it.
- **Cause / fix:** `survey.v1.json` S16a and S17. Ask Q25 (recency) first. If "never", skip Q20 and Q24, or add "I haven't bought any" to both. Treat any spend + never as a contradiction.

### [P1] The price questions are framed to inflate willingness to pay
- **Area:** question wording (S16b)
- **Evidence:** `survey.v1.json:322-332`. The subtitle "For great quality, made for Indian fits & weather" primes a premium product. Prices are shown as ranges ("₹1,500–2,500"), so a "yes" is ambiguous about which end. All three items share one screen in a fixed order, so the co-ord is always judged after two cheaper items. "Only if reviews are great" is a soft yes that the dashboard reports alongside yes.
- **Why it matters:** WTP is a headline finding ("Squat-proof leggings at ₹1,500–2,500: X% yes"). The leading framing and wide ranges make it an upper bound, not an estimate. The README's own guardrail ("Price distortion") is only half met: the spend-before-WTP order is good, the framing is not.
- **Fix:** neutral wording, a single price point per item (split-sample or Van Westendorp/Gabor-Granger if the budget allows), randomised item order, and a 4–5 point purchase-likelihood scale instead of yes/if-reviews/no.

### [P1] Under-18s can take part and leave marketing contacts; no screen-out or parental consent
- **Area:** sampling / compliance
- **Evidence:** both quests offer "Under 18" (`survey.v1.json:58`, `:420`). Nothing on the route branches on it, `public.py:174-202` accepts a lead regardless of age, and the dashboard has no exclusion.
- **Why it matters:** minors' preferences mixed into an adult purchase-intent sample distort price and channel data. Processing children's data without verifiable parental consent is a compliance risk under India's DPDP Act. This is a legal reading, **not verified by counsel**.
- **Fix:** screen out under-18s after S03 (thank-you screen, no lead capture, store only the screen-out count), or obtain consent. Exclude them from all charts.

---

## P2: should fix

### [P2] "Completion" KPI uses the wrong base
- **Area:** dashboard KPIs
- **Evidence:** `/admin/api/report?quality=all`: women `completion = 13/44 = 29.5%`, male allies `4/44 = 9.1%`. **Both use the same 44 link opens.** Opens are one row per device per IST day across both quests, while the numerator is first-play completions of one quest. A person who opens the link on 3 days counts 3 times.
- **Why it matters:** the completion rate per quest is understated and not comparable across quests or over time.
- **Cause:** `backend/app/routers/admin.py:221-222`, `:276`.
- **Fix:** base it on distinct devices that opened (date-filtered), and show completion per quest as completions ÷ players who chose that quest at S01. Label which one is shown.

### [P2] The funnel counts sessions, not people, and mixes quests
- **Evidence:** one device (`2d2e72`, another QA agent) holds 6 separate started sessions (S01…S11), each `attempt_number=1`, and each counts in "Started playing". Both quests' funnels show the same "Started playing" (40), then drop to 26 (women) or 8 (men), which looks like a huge loss at S01.
- **Cause:** `admin.py:201-214`.
- **Fix:** dedupe starts by `device_hash`. Begin each quest's funnel at "chose this quest", or show the split explicitly.

### [P2] Replay protection only looks at finished plays at session start; two sessions on one device both count
- **Evidence:** api_probe. Two `POST /sessions` calls with the same device token, both completed: both `attempt_number=1`, `is_sandbox_replay=false`, pass numbers 1013 and 1014. Both enter Clean.
- **Cause:** `public.py:88-90, 103-104` (decided at start, never rechecked at completion).
- **Fix:** at `complete(stage=1)`, mark the play as a replay when another finished first play exists for the same `device_hash` (keep the earliest).

### [P2] After completion, the progress endpoint still overwrites stage-1 answers, without validation
- **Evidence:** api_probe. After stage-1 completion with `q12_vibe=athleisure, q5_active=yes`, a `PUT /progress` with `current_screen` set changed the stored row to `q12_vibe=covered, q5_active=no` (the q6–q8 answers remain). Persona (`athleisure_pro`) and flags were not recomputed. A 5,000-character `q28_love` (limit 200) was stored and appears in the dashboard's text answers. The game UI blocks Back after the card, so this needs a crafted request or a client bug.
- **Why it matters:** stored answers can disagree with the persona and flags computed from them, and unvalidated text reaches the client dashboard.
- **Cause:** `public.py:121-128` and `:39-51` (raw merge of any known key).
- **Fix:** after `stage1_completed_at`, accept only stage-2 keys in progress, validate and trim them on save, and freeze stage-1 keys.

### [P2] Key-findings sentences use the wrong denominator and can name non-answers as the "top" answer
- **Evidence (code-verified):** `frontend/src/admin/dashboard.ts:27`. `shareOf` uses `denom(d)`, which follows the "% of all players" toggle. The sentences still say "of women who answered", and the Q9 sentence says "For women not moving now…" while dividing by *all* women. `dashboard.ts:26` `top()` picks the highest count with no exclusions, so the findings can read "Top pet peeve: **None of these**", "biggest barrier is **other**" or "What stops men gifting activewear most: **Yes, I have**". M2 mixes "Yes, I have" with barriers (`survey.v1.json:431-434`). Several findings (fabric, leggings, vibe, meet-ups, persona) have no small-sample warning.
- **Fix:** always compute findings on answered n. Exclude exclusive/"other"/"yes, I have" options from `top()`. Add `small()` to every finding.

### [P2] Text-theme coding has large false positives on a fitness survey
- **Evidence:** `textthemes.themes_of`:
  - "I love my workout leggings" → **Life gets in the way**. The live careful-run answer "BlissClub, I love their workout range, so comfy" is coded this way in the dashboard.
  - "Fitness is my life" → Sizing & fit
  - "Nike because of the classic look" → Community
  - "Software engineer, no time" → Support & comfort
  - "Decathlon for the code discount" → Proof
  - "Puma - their hotel gym range" → Heat
  - "Trying new things" → Proof
  - "no complaints about sizes" → Sizing & fit (negation ignored)
  - Missed: "comfy" is not in Support & comfort.
- **Why it matters:** the "biggest theme" finding and theme shares will over-report "Life gets in the way" and "Sizing & fit". Q28 (what she loves) and Q32 (pain points) are also pooled into one theme ranking.
- **Cause:** `backend/app/textthemes.py:44` matches word *prefixes* (`(?<![a-z])` with no trailing boundary). Also `work`, `fit`, `class`, `soft`, `cod`, `hot` and `try` in the lists.
- **Fix:** add a trailing `\b` (with explicit plural/stem forms), remove ambiguous stems, rank themes separately for Q28 and Q32, and hand-code a 100-answer sample to measure precision before showing theme shares to the client.

### [P2] Unknown cities, including foreign ones and "City, State", count as Tier 3
- **Evidence:** `clean_city`/`tier_for_city` give "Mumbai, India", "Hyderabad, Telangana", "Chennai 600001", "B'lore", "Bangalore Urban" and "Gurgoan" all **Tier 3**, and "Dubai" and "London" also Tier 3. The attnfail run's "Gaya" is Tier 3 (plausibly correct).
- **Why it matters:** "Pet peeves by city tier" and the tier filter mix metro respondents and NRIs into Tier 3.
- **Cause / fix:** `backend/app/survey.py:51-71`. Return `None`/"unknown" as its own bucket, strip `, state/country` and PIN codes before lookup, and exclude unknowns from tier charts until reviewed.

### [P2] Speeder rule ignores the per-screen timings it already stores; timings are not exported
- **Evidence:** the speeder run's S16b (three price decisions) took 2.07 s and S13 (six ratings) 3.85 s. Only the 45 s total counts, which is about 1.9 s per screen over ~24 screens, so a human tapping at 2 s per screen passes. `screen_ms` is not in the CSV or Excel export header (`admin.py:348-350`), so analysts cannot apply their own rule.
- **Fix:** add per-screen minimums for text-heavy screens (S13, S16b, S17) and a relative rule (under 1/3 of the median), and export `screen_ms` columns.

### [P2] Persona is mostly a relabel of Q12, partly overrides it, and is then cross-tabbed against its own inputs
- **Evidence:** the careful run picked Q12 "Studio-to-Café Set" + Q13 "More coverage" → persona **Covered-Up Chic Queen** (`survey.v1.json:514`). Four of the five persona rules key on Q12, and `studio_cafe` uses `q14_coord=yes`. Yet the dashboard's standard combo is `persona × q14_coord` (`admin.py:246`), and the female-ally text promises "your exact vibe".
- **Why it matters:** "persona × co-ord" will always show Studio-to-Café loving co-ords; that is circular, not a finding. Persona sizes are not a segmentation.
- **Fix:** present personas as a marketing device. Drop or footnote crosstabs against rule inputs. If segmentation is the goal, derive it from clustering.

### [P2] Dead contradiction rule
- `inactive_most_days` (`q5_active=no` and `q6_freq=most_days`, `survey.v1.json:530`) can never fire: q5 = no routes to S06B, and any Q6 answer is dropped by `validate`. It gives false assurance. Replace it with checks that can fire, for example Q5 = yes while Q4 is "want_start", or Q11 "never" while Q30/Q8 say gym or outdoors.

### [P2] Questionnaire wording and options
- **S01:** "I'm playing for myself" vs "I'm a man" conflates gender with purpose. There is no option for women shopping for others, non-binary people, or men playing for themselves, so the women's dataset contains anyone who did not pick "I'm a man". Add an explicit gender question with "prefer not to say".
- **Age:** bins "46–55" and "55+" overlap at 55 (`survey.v1.json:61`, `:422`). Use 46–54 / 55+.
- **Q14:** "Not my thing" and "No" are redundant and split the negative vote (dashboard: covered_chic 4× "not_my_thing"). "In your ideal coverage" is a conditional premise.
- **Q11:** "A few times a week / Rarely / Never" has no "daily" option and nothing between a few times a week and rarely (for example weekly). The scale is unbalanced.
- **Q16:** the 3-point scale has no negative pole and all items are desirable, so "Must have" on everything is a rational answer. The straight-liner flag is therefore a weak quality signal here (the speeder run was flagged by design; genuine respondents will be too).
- **S09 (Q12):** forced choice among 4 activewear looks, with no "none of these / I don't wear activewear". It is asked of inactive branch-B women too.
- **Q12b:** "None of these / prefer not to say" merges "no issue" with "refused". Split them.
- **S12c** is `required` even though the block is optional and sensitive. The pregnancy and heat variants have no "none / prefer not to say".
- **Double-barrelled options:** "Too hot / traps sweat", "Chafing / itchy tags", "Pills / fades", "Waistband rolls / digs", "Gyms too far / expensive", M1 "Girlfriend / friend", Q24 "Myntra / Ajio", "Amazon / Nykaa".
- **No "Other/none" option:** Q24, Q26 (up to 2), M4, M6 ("don't know / none").
- **M2:** a single choice mixes behaviour ("Yes, I have") with barriers, so gifters report no barrier and non-gifters only one.
- **M5:** says "women in your family" while M1 includes friends.
- **Leading copy:** "Pop the activewear problems that **drive you crazy**" and the S00 pitch ("shape what we make") invite acquiescence and over-reporting of pain points and intent.

### [P2] Contact leads can be re-joined to answers
- **Evidence (schema-verified; join not executed):** `waitlist_leads` stores `created_at`, `segment` and `persona` (`models.py:55-67`; `public.py:191-199`). The lead is posted seconds after the respondent's `stage1/stage2_completed_at`. At launch volumes, timestamp plus persona identifies the response.
- **Why it matters:** the respondents were told their answers are anonymous and contacts are stored separately.
- **Fix:** round `created_at` to the day (or drop it), and drop persona from the lead unless it is needed.

### [P2] A 422 on completion is swallowed silently (unverified trigger)
- `state.ts:140`. If the server rejects stage 1 (any client/server validation drift), the player still sees the card, the row never completes, and nobody is alerted. I could not trigger a 422 through the UI. Log it server-side and keep the payload for review.

---

## P3: nits

- **[P3] `replays_excluded` ignores the date and segment filters** (`admin.py:287`).
- **[P3] "Latest answers"** in the text section are in no defined order, and the 3,000 cap keeps arbitrary rows (`admin.py:219, 252-258`; no `ORDER BY`).
- **[P3] Flagged view** = attention fail OR speeder only. Straight-liners, contradictions and possible duplicates stay in Clean and cannot be filtered in or out. This matches the docs, but the analyst should be able to see it.
- **[P3] `possible_duplicate`** fired on my speeder run purely because every local headless run shares IP+UA. In production, iOS Safari UAs are near-identical per OS version, and campus/office NAT IPs are shared, so expect many false positives. It is fine as a flag, but do not present it as a duplicate count.
- **[P3] Q33** ("How did you find this?") is asked only of untracked players, but its "% of all players" base includes tracked players who never saw it.
- **[P3] Stored city** is the raw typed text ("bangalore"). Tier uses the cleaned value. This is fine, but exports should show both (they do), and the share card prints the raw typed city.

## Important logic with no tests

The 17 tests cover routing, validation, persona priority, the quality flags function, city tiers and channels. **Untested:**
1. Every endpoint in `public.py`:
   - session start: attempt number, replay, `possible_duplicate`, rate-limit behaviour
   - progress merge, especially after completion
   - `stage1_seconds`
   - stage-2-before-stage-1 handling
   - lead dedupe
2. The client sync and completion queue (`state.ts`): offline, 409/422/429 paths. These are where both P0s live.
3. All dashboard aggregation in `admin.py`:
   - `Filters.base` (Clean, Flagged, all; NULL attention for men)
   - `_dist` n/base
   - `_crosstab` row-percent math
   - `_funnel`
   - the completion KPI
   - the Excel "Questions" percentages
   - CSV column alignment for rating and multi-select fields
4. `dashboard.ts` findings (denominators, `top()` exclusions).
5. `textthemes.themes_of` (no precision tests at all).
6. Contradiction rules being reachable on some valid path (would have caught the dead rule).
7. The exhaustiveness of `S12c` follow-ups.
8. Option-shuffle invariants (exclusive options stay last).

## What is solid

- **Answer fidelity.** For every play that reached the server, the stored answers were identical to what was clicked: all keys, option codes and free text. Multi-select order is the click order (for example `["pilates","yoga","run_walk"]`, `["loose","zero_dig"]`), and there are no stray keys. I diffed local state against the DB for all 4 completed UI runs: 0 differences.
- **Route rebuilt on the server.** Off-route answers are dropped. Branch A/B, the S06A "Not right now" reroute, S12c skipping and the male quest all walked correctly. Persona, attention, contradiction, straight-line and speeder flags matched the rules for the online runs:
  - speeder 40 s → flagged
  - attention "Chai" → `attention_passed=false`
  - never + ₹3,000+ → contradiction
  - want_start + inactive → Day-One Spark
- **Per-screen dwell (`screen_ms`) and the path are recorded and plausible.** Online runs: the stage-1 `screen_ms` sum matched `stage1_seconds` within 1 s.
- **Clean view.** It correctly excludes attention fails and speeders and keeps male allies (NULL attention). "% of answered" uses answered n, and conditional questions (Q6, Q9, Q12c) carry the right n.
- **Exclusive options and caps.** "None of these", "I mix everything" and "Not my thing" are enforced in both the UI and the server, and multi-select caps (`max`) are enforced on both sides.
- **Anonymity, attempt-1 rule, Q33 hiding.** Answers carry no contact details. Replays from "Play again" are tagged. The Q33 hide-if-attributed logic is consistent between client and server.
- **City cleaning.** It handles the common Indian variants well (Bombay, Calcutta, Banglore, Gurgaon, Vizag, Secunderabad, Greater Noida).
