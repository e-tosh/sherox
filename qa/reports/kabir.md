# Movement Twin: chaos QA report from "Kabir" (button-masher)

Build under test: http://localhost:5180/servey-play/?utm_source=qa_kabir (local dev, Phaser + HTML overlay, FastAPI + Postgres).
Tools: puppeteer-core scripts in `scratchpad/tools/k*.js` (`klib.js` = helpers). Screenshots are in `scratchpad/qa_reports/kabir/`.
DB rows created: 14 `responses` rows with utm_source=qa_kabir (4 stage-1 complete, 2 stage-2 complete). No leads were submitted to the server.

**Test environment note:** `/sessions` is rate-limited to 20 per 10 minutes per IP, and `/open` to 30. All local QA agents share 127.0.0.1, so many of my runs got **429 on session start** and had to wait several minutes for a session. That limit is itself a finding (see P1-5).

---

### [P0] Double-tapping "Build my twin" chooses "I'm a man" and starts the wrong quest
- **Area:** S00 intro → S01 player mode
- **Steps:** Fresh load at 390x844. Tap "Build my twin" twice at the same spot. Gaps of 60, 150 and 300 ms all reproduce it.
- **Expected:** One tap is handled and S01 waits for a deliberate choice.
- **Actual:** The intro CTA is swapped out synchronously. After the first tap, the element under the finger is the S01 card **"I'm a man – 60-sec Ally & Gifting side quest"**. The second tap picks it and auto-advances. History becomes `["S00","S01","M1"]` with `answers = {q1_mode:"ally"}`, so a woman is silently sent into the men's quest (segment `male_side_quest`). It reproduced 3/3 times.
- **Evidence:** `k1b.js` output; `kabir/k1_intro_after1_60.png` (S01 is already rendered with the men's card under the CTA's position).
- **Likely cause:** `ui/app.ts:290-316`: `render()` replaces the sheet in the same tick as the click, and nothing guards input on the new screen. The same pattern underlies the next 4 issues.
- **Fix:** After every navigation, ignore pointer input on the new sheet for about 350–400 ms (for example `pointer-events:none` until the enter animation ends, or a `navLockUntil` timestamp checked in `next()`, `pick()` and the CTA handlers). Keep a short guard on auto-advance option clicks as well.

### [P0] Slow network + mashing "Reveal my Movement Twin" skips the reveal, the share card and the whole bonus round
- **Area:** S18b → S19 payoff → S20 → S21 → LEAD
- **Steps:** Play to S18b with a session. Emulate 2.5 s latency. Tap "Reveal my Movement Twin", then tap the same spot 3 more times at about 350 ms intervals.
- **Expected:** A loading state on the payoff, and the reveal is always shown.
- **Actual:** `render()` waits on `await payoff()` → `store.complete(1)` (a network call) before it draws anything. The old S18b sheet stays on screen with a live CTA, but `store.current` is already `S19`. Each extra tap runs `next()` on the payoff screen, which has no fields and so always passes `canContinue`. It then hits the S20 "Skip" CTA and the S21 "Skip" CTA. The user lands on **LEAD** and never sees their persona, Founding Pass # or share card, and gives no stage-2 answers. In the DB, session `ac6741e6…` shows `screen_ms.S19 = 709` and `S20 = 386`.
- **Evidence:** `k4_race.js mash` (history `["S18b","S19","S20","S21","LEAD"]`); `kabir/k4_after_reveal_500ms.png`.
- **Likely cause:** `ui/app.ts:168-169, 218-219, 298-301` awaits network inside render without showing anything, and `next()` (`app.ts:35-44`) has no re-entrancy or "render pending" guard.
- **Fix:** Render the payoff right away with the local persona and a shimmer, run `complete(1)` in the background (it already updates `passNo` when it returns), and block `next()` while `renderSeq` has a pending async render.

### [P0] Stage-1 completion is permanently lost if the player was offline at the reveal and finishes the bonus round
- **Area:** state sync / `/complete`
- **Steps:** Play to S18b with a session. `setOfflineMode(true)`. Tap Reveal. The payoff shows after about 3 s with the local persona and no pass #. Continue through S20/S21 to LEAD while still offline, then go back online.
- **Expected:** When the connection returns, stage 1 and then stage 2 are completed on the server.
- **Actual:** `complete(2)` overwrites `pendingComplete` (1 → 2). When back online, `sync()` sends only stage 2. The server returns **409 "Finish stage 1 first"** and the client then **clears `pendingComplete` = 0**, so no retry ever happens. In the DB, session `4315eff8…` has 33 answers and `current_screen=LEAD`, but `stage1_completed_at=NULL`, `persona=NULL` and `pass_no=NULL`. The respondent is missing from completes, quality flags and pass numbering, while they saw a persona and were told they were done.
- **Evidence:** `k2_net.js offline` (console: `HTTP 409 POST …/complete`; `pending 0, pass null` after reconnect); DB query output in the session log.
- **Likely cause:** `frontend/src/play/state.ts:131-152`: `pendingComplete` is a single slot, and in the `catch`, a 409 or 422 is treated as "done" (`state.ts:147-149`). The server is correct to reject at `routers/public.py:162-164`.
- **Fix:** Track stage 1 and stage 2 pending separately (or as a queue). On a stage-2 409, re-send stage 1 first. Never drop a pending complete on 409/422 without recording it. Optionally let `/complete stage=2` also finalise stage 1 when stage-1 answers validate.

### [P0] Wrong-shape saved state causes a permanent white screen (no recovery without clearing site data)
- **Area:** boot / localStorage `mt.run.v1`
- **Steps:** Set `mt.run.v1` to any valid JSON with the wrong shape and reload: `{}`, `[]`, `"x"`, `42`, `{history:[]}`, `{answers:null,...}`, or a history that contains a screen id that no longer exists (`S99`).
- **Expected:** Bad or stale state is discarded (or migrated) and the intro is shown.
- **Actual:** The UI is blank (only the Phaser backdrop shows) and stays that way on every reload. Page errors: `Cannot read properties of undefined (reading 'length')`, `Unknown screen S99`, `Unknown screen undefined`, `Cannot read properties of null (reading 'av_skin')`. Truly corrupt JSON is handled (it falls back to `fresh()`). **Real-world trigger:** any future survey edit that renames or removes a screen id will white-screen every returning player who is mid-survey.
- **Evidence:** `k3_ls.js`; `kabir/k3_bogus_screen.png`, `k3_empty_obj.png`.
- **Likely cause:** `state.ts:31-33, 59` (`read<RunState>` trusts any JSON) and `survey/engine.ts:228-232` (`screen()` throws), with no try/catch around `render()` at `main.ts:34`.
- **Fix:** Validate the shape on load (`history` is a non-empty array of known ids, `answers` is an object) and otherwise call `fresh()`, keeping `sessionId` if it is valid. Store `survey.version` in the run and reset on mismatch. Wrap `render()` in an error boundary that offers "Start over".

### [P1] Button-mashing the CTA answers the attention check wrongly (respondent flagged as low quality)
- **Area:** S15 → S15b (attention check "tap Mango")
- **Steps:** Fill S15 and triple-tap Continue at about 70 ms intervals.
- **Actual:** The extra taps land on S15b's shuffled chips and pick whatever is under the finger (`attn_check = "samosa"`). S15b then auto-advances to S16a, so the player never even reads the instruction, and the server sets `attention_passed=false`.
- **Evidence:** `k1_dbl.js` output `D S15 triple -> S16a … attn= samosa`; `kabir/k1_d_after_s15_triple.png`.
- **Cause / fix:** Same root cause as the first P0. Also consider turning off auto-advance on the attention-check screen.

### [P1] Double-tapping Continue on S12 skips the optional S12b body-comfort question
- **Steps:** Pop 2 bubbles on S12 and double-tap Continue.
- **Actual:** The second tap hits S12b's "Skip" CTA, which sits in the same place. History goes `S12 → S12b → S13` with `q12b_body` unanswered, which also skips the S12c follow-up. The same thing happens with S20 → S21 ("Skip" on both bonus screens).
- **Evidence:** `k1_dbl.js` output `C S12 dbl -> S13`.
- **Fix:** Same input guard after navigation.

### [P1] Double-tapping "No thanks" on the lead screen restarts the game ("Play again")
- **Area:** LEAD → END
- **Actual:** The END screen's "Play again (just for fun)" button sits exactly under "No thanks". The second tap calls `store.restart()`, which wipes the run, `sessionId` and any `pendingComplete`, and drops the player back at S00. They never see the thank-you screen. If a stage-2 complete was still pending (offline), it is lost.
- **Evidence:** `k9_end.js` output `under-after-1st="Play again (just for fun)" -> cur S00`.
- **Likely cause:** `ui/app.ts:270, 282`. **Fix:** Use the same guard, and/or flush or refuse `restart()` while `pendingComplete` is set.

### [P1] Two tabs or a duplicated tab overwrite each other's progress (local and server)
- **Steps:** Tab A plays to S05. Open tab B (same browser). A continues to S10. In B (stale, still showing S05), answer S05.
- **Actual:** B writes its whole in-memory state to `mt.run.v1`. A's local answers drop from 10 to 7 and its history goes back to `S06B`; reloading A shows S06B. On the server, `current_screen` goes back to `S06B` and `path` is replaced by B's shorter path. The answers now mix both branches (S06A and S06B). If one tab is past the reveal, `/progress` still accepts edits to a completed row and recomputes `segment` (`routers/public.py:125-127, 51`; this part is from reading the code, not tested).
- **Evidence:** `k7_tabs.js` output; DB `('S06B', True)`; `kabir/k7_A_after_reload.png`.
- **Fix:** Listen to the `storage` event and reload state, or show "This game is open in another tab", or use a BroadcastChannel tab lock. On the server, reject `/progress` once `stage1_completed_at` is set, except for stage-2 keys, and don't let `path` shrink.

### [P1] Share card: persona name and tagline are drawn at 28% opacity, long city runs off the card, chips cover the footer, superpower missing
- **Area:** `ui/card.ts` story card (1080x1920)
- **Actual (see `kabir/k8_card.jpg`):**
  1. The headline persona name and tagline are almost invisible (faint white on peach). The cause is that `ctx.fillStyle` is still `rgba(255,255,255,0.28)` from the podium ellipse (`card.ts:44`) when the name is drawn at `card.ts:57-60`, because fillStyle is never reset to `#fff`.
  2. A long free-typed city ("Sri Ganganagar near Old Bus Stand…", 80 chars max) overflows both edges of the card. The chip background is capped at 980 px but the text is not.
  3. With a 2-line name, a 2-line tagline and 4 chips, the 4th chip ("Pilates") overlaps "FOUNDING CO-CREATOR PASS #1018", and the **Superpower line is drawn below the canvas (y > 1920) and is missing**.
- **Fix:** Set `ctx.fillStyle='#fff'` before the name. Ellipsize chip text to fit (and ideally only print the canonical city). Lay out chips from the bottom up, or cap them at 3 and clamp `y`.

### [P1] Rate limits are per IP and tight: shared Wi-Fi or CGNAT players silently get no session
- **Area:** `routers/public.py:19-22`, `security.py:17-19`
- **Actual:** `POST /sessions` allows 20 per 10 min per IP and `/open` allows 30. With only a few testers on one IP I repeatedly got `429` on `/sessions` and `/open`. The client then plays on with no session: no Founding Pass #, and the payoff waits through retries with a blank sheet (`kabir/k3_payoff_no_answers.png`). The lead form says "We couldn't connect. Check your internet" even though the internet works (`app.ts:256`). A gym or studio QR campaign, or a college Wi-Fi, will hit this within minutes. The `/open` funnel count is also undercounted.
- **Fix:** Rate-limit on device token plus IP with a much higher per-IP ceiling. Show a specific "busy, retrying" state. Keep retrying `ensureSession` in the background after a 429 using `Retry-After`. Also note that `client_ip` trusts `X-Real-IP` unconditionally (this needs a prod check that nginx overwrites the header; untested).

### [P2] /complete 422 is silently treated as success
- **Area:** `state.ts:147-149`
- **Actual:** From reading the code (not reproduced, because it needs an invalid answer, for example a stale option after a survey edit): a 422 sets `pendingComplete=0` and the user sees the payoff, but the row stays incomplete forever. Combined with the white-screen issue, a survey-version change is a data-loss path.
- **Fix:** Log or report the 422 (with `errors`) and route the user back to the first invalid screen.

### [P2] CTA keeps saying "Skip" after the player types an answer (S20/S21)
- **Steps:** Type 200 chars in "One brand you love most…" on S20.
- **Actual:** The button still says **Skip**, even though the text is saved. Players will think Skip discards it. The label is only computed at render time, and text fields don't re-render (`app.ts:115, 121` + `fields.ts:218`).
- **Evidence:** `kabir/k8_s20_text.png`.
- **Fix:** Update the label inside `updateCta()`.

### [P2] Mashing one rating button straight-lines all six fabric ratings
- **Steps:** On S13, tap "Must have" 10 times in 400 ms.
- **Actual:** All 6 items are rated `must` in under half a second (the focus jumps to the next item immediately), and the server will flag `is_straightliner`. The player didn't see items 2–6.
- **Fix:** Add a short (~250 ms) lock and transition between items (`fields.ts:163-167`).

### [P2] City field accepts anything; aliases are missing from autocomplete; no keyboard selection
- **Actual:** `bombay` and `bangalore` give **no suggestion**, although the server knows both as aliases (`cities.json` aliases are not used by `fields.ts:192`). `Mumbia` gives none either. Matching is prefix-only. Nonsense (`asdfghjkl qwerty`), `<script>alert(1)</script>`, `'; drop table--`, emoji and RTL are all accepted as a city and enable Continue. ArrowDown/Enter doesn't select a suggestion, and Enter does nothing. A spaces-only value is correctly rejected, the 80-char maxlength holds, and the XSS string is rendered inertly (no dialog, stored as text).
- **Evidence:** `k5_inputs.js` output.
- **Fix:** Include aliases in suggestions (showing the canonical name), use fuzzy match for typos, add listbox keyboard navigation, and lightly validate the text (at least 2 letters, no `<>`).

### [P2] Info modal: Escape doesn't close it, it stacks on repeated taps, and focus is not trapped
- **Actual:** A triple-tap on (i) opens **4 stacked modals**. Escape does nothing. Tab moves focus to chips behind the modal.
- **Evidence:** `k5_inputs.js`; `kabir/k5_modals.png`.
- **Cause:** `app.ts:72-85`. **Fix:** Use a singleton guard, an Escape handler, a focus trap, and return focus on close.

### [P2] Landscape phone layout hides the twin and crams the sheet
- **Area:** 844x390
- **Actual:** The game is drawn as a narrow centred frame. The twin is cut off at the chin behind the sheet and only one row of options is visible (`kabir/k6_s11_land.png`, `k6_s13_land.png`). Nothing breaks: the CTA stays reachable and there is no horizontal overflow at 320, 390, 844 or 1440 px widths.
- **Fix:** Use a side-by-side layout (twin left, sheet right) when width > height.

### [P2] Browser / Android Back leaves the game
- **Actual:** The game does not use the History API, so the hardware or browser Back button exits to the previous page (about:blank in the test). Progress survives because Forward restores S03, but players won't know that.
- **Fix:** `pushState` per screen and map `popstate` to the in-game `back()`.

### [P3] No loading feedback while the payoff waits on the network
- **Actual:** On reload at S19, or while retries after a 429 are running, the sheet area is empty for several seconds (`kabir/k3_payoff_no_answers.png`). This is covered by the fix for the "Reveal" P0.

---

## What held up well
- Auto-advance option screens handle repeated taps on the *same* option: 6 taps over 1.5 s on S01 or S04 advanced exactly one screen.
- Multi-select rules are correct. Exclusive options ("I mix everything", "None of these") clear the others and are cleared by a regular pick. Max-3 bubbles and max-2 trust reject extra picks with a shake. Deselecting everything disables Continue again.
- Truly corrupt JSON in `mt.run.v1` falls back to a fresh run. Wrong types inside answers (string instead of array, array instead of object) don't crash.
- Text inputs enforce maxlength (200/80). Spaces-only city keeps Continue disabled. XSS and SQL strings are stored and rendered as inert text (no dialogs, `h()` uses textContent and properties).
- Offline mid-survey: answers stay local, the payoff renders with a local persona after about 3 s, and the lead form shows a clear error offline. The lead submit button is disabled while in flight.
- Resizing between 320 and 1440 px keeps the CTA visible with no horizontal scroll, and the desktop frame looks polished (`kabir/k6_s12_desk.png`).
- No raw stack traces, NaN or `undefined` text was shown to players in any test. The server never returned a 500.
