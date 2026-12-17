# QA report: "Arjun" (male ally quest, friend via referral, lifecycle)

Tester persona: Arjun, 31, phone viewport 390x844 (DPR 2, touch, Android Chrome UA). Local build at `http://localhost:5180/servey-play/`.
Date: 2026-12-12. Every run used `utm_source=qa_arjun` / `qa_arjun_friend` / `qa_arjun_mid`.

Evidence folder: `C:/Users/Arrakis/AppData/Local/Temp/claude/s/725613606749/scratchpad/qa_reports/arjun/`
(screenshots `a*` = ally run, `l*` = lead form, `e*` = end/replay, `r*` = lifecycle, `f*` = friend run, `d*` = double-tap repro;
logs `ally_run.log`, `life_run.log`, `friend_run.log` (run rate-limited by the other testers), `friend_run2.log`, `dbl_ally.log`).
Scripts: `.../scratchpad/tools/arjun_lib.js`, `arjun_ally.js`, `arjun_life.js`, `arjun_friend.js`, `arjun_dbl.js`, `arjun_db.py` (read-only DB check).

Test rows I created (to purge later): responses with `utm_source in (qa_arjun, qa_arjun_friend)`: 20b07b1c (ally, share UYLHF7PN), 501b57ca, f3f78d54 (orphan), 7664b706, 775157f2 (orphan), e3275d4d (friend, ref UYLHF7PN). Waitlist lead id 4 (`+919000012345`). Several `link_opens` rows (ref UYLHF7PN / ZZZZTEST).

Note on the environment: about 8 QA agents share 127.0.0.1, so the per-IP limits (`/sessions` 20 per 10 min, `/open` 30 per 10 min) were hit constantly. I did NOT get around them. They match what a busy college Wi-Fi or mobile carrier NAT (CGNAT) would see in production, so I report what the player experiences when it happens.

---

### [P0] When session creation is rate-limited, a whole play is silently lost, along with its referral, pass number and lead
- **Area:** state.ts `ensureSession`/`sync`, public.py `start_limit`, every screen
- **Steps:** Open the friend link `?ref=UYLHF7PN&utm_source=qa_arjun_friend` while other people on the same IP have used up the `/sessions` limit (20 per 10 min). Play the whole women quest and finish at LEAD.
- **Expected:** The play is recorded once the limit clears, or the player is told something is wrong. The referral is credited to Arjun.
- **Actual:** 90 `POST /sessions` calls all got 429 (`friend_run.log`). The game carried on as if nothing was wrong. At the payoff there was no pass number and the share link had no `?ref=` (because `shareCode` is null). At LEAD, "Claim my code" waited several seconds with no feedback and then gave up. When the tab closed, nothing was on the server: no response row, no link open (the `/open` call also got 429), and no referral credit for UYLHF7PN. The answers stay only in localStorage and are sent only if the same person reopens the game on the same browser. If she reopens from her history without `?ref=`, the referral is gone (`REF` is read from the current URL, state.ts:80).
- **Evidence:** `friend_run.log` (`<- 429 POST api/v1/sessions {"detail":"Too many requests, slow down a little"}` x90, plus `<- 429 POST api/v1/open`). DB check after that run: no row with utm `qa_arjun_friend` from it. f23.png and f24.png: the payoff was skipped (see the P1 below).
- **Likely cause:** `start_limit = RateLimiter(limit=20, window_s=600)` (public.py:19) is keyed by IP. Indian mobile CGNAT and campus Wi-Fi put hundreds of users behind one IP, and the code says so itself (public.py:91). The client also retries 429 three times (api.ts:20 excludes 429 from "don't retry"), which adds load at exactly the wrong moment. `REF`/`UTM` are never saved in the run state.
- **Fix:** Raise the start limit a lot, or key it on device token plus IP. Do not retry 429 straight away; back off for longer. Save `ref` and `utm` into `RunState` on first load so a later sync still credits the referral. Show a quiet "saving…" or "offline" indicator. On the payoff and LEAD, keep retrying in the background instead of losing the code.

### [P1] A second tap while the stage-1 "complete" call is in flight skips the payoff or Founding Ally Pass entirely
- **Area:** app.ts `render()`, `payoff()`, `allyPass()`; screens M7 to MPASS and S18b to S19
- **Steps (ally, deterministic):** Delay `/complete` (I added 4 s with request interception, the same as a slow 3G round trip). On M7, tap "Yes, definitely", then 0.9 s later tap "Maybe".
- **Expected:** One tap moves to the Founding Ally Pass and the old sheet stops responding. There is a loading state.
- **Actual:** After the first tap, `history` is already `MPASS`, but the M7 sheet stays on screen and stays tappable with no loading state (d_ally_during_complete.png). The second tap changes the answer and auto-advances `next()` from MPASS, so the player lands on LEAD (`final screen: ['M6','M7','MPASS','LEAD']`) without ever seeing the pass or the "Pass the controller on WhatsApp" button. The same thing happened for real in the women quest: under 429 back-off, a second tap on "Reveal my Movement Twin" went from S19 straight to S20, so the persona card and share buttons were never shown (friend_run.log steps 23-24, f23.png).
- **Evidence:** `dbl_ally.log`, `d_ally_during_complete.png`, `d_ally_final.png`, `friend_run.log`.
- **Likely cause:** app.ts:538-539 `await payoff()` / `await allyPass()` waits on `store.complete(1)` (network) before replacing the sheet, while `store.go()` has already pushed the new id. Nothing blocks input in the meantime.
- **Fix:** Render the payoff/pass shell straight away using the local persona (already computed in `store.complete`), and fill in the pass number when the call returns. Alternatively, put the old sheet into a `pointer-events:none` + spinner state as soon as `next()` runs. Ignore `next()` while a render is pending.

### [P1] Player time is measured from session creation, so delayed or offline players are flagged as speeders
- **Area:** public.py `complete` (stage1_seconds / is_speeder)
- **Steps:** Play the ally quest while `/sessions` is getting 429. The session is only created at M7.
- **Expected:** `stage1_seconds` shows how long the player actually took (about 60 s or more).
- **Actual:** Row 7664b706: `stage1_seconds = 7`, `is_speeder = True`, although the player spent more than 30 s on the screens (client `screenMs` totals far higher). Any player whose session is created late (offline start, flaky network, 429) is wrongly flagged as low quality.
- **Evidence:** DB row 7664b706 (read-only query, `arjun_db.py`), `dbl_ally.log`.
- **Likely cause:** public.py:149 `r.stage1_seconds = int((now - r.started_at).total_seconds())`, where `started_at` is the server insert time.
- **Fix:** Send the client `startedAt` (already in `RunState`) or the sum of `screen_ms`. Use the larger of the server elapsed time and the client sum, capped.

### [P1] Duplicate orphan sessions: two `responses` rows created for the same device 170 ms apart
- **Area:** state.ts `ensureSession` (no in-flight guard), `visibilitychange` sync on reload
- **Steps:** Start a play while `/sessions` is failing or slow, then reload, or have a round trip over 600 ms on the first tap.
- **Expected:** One row per play.
- **Actual:** Same device hash, two rows: f3f78d54 at 16:52:22.175 (empty, `current_screen` null) and 7664b706 at 16:52:22.348. Again: 775157f2 at 16:53:41.160 (empty, ref UYLHF7PN) and e3275d4d at 16:53:41.323. The empty rows count toward "Started playing" in the admin funnel (admin.py:202) and use up share codes. There were 4 such empty rows across all testers in the last 3 h.
- **Evidence:** DB listing (`arjun_db.py` output in this session). Back-to-back `-> POST api/v1/sessions` lines with no response in between in `friend_run.log`.
- **Likely cause:** `ensureSession()` (state.ts:110) only checks `this.s.sessionId`. The intro button calls it (app.ts:396), `go()` calls it again 600 ms later through `sync()`, and on unload the `visibilitychange` handler (state.ts:193) fires another keepalive `POST /sessions` whose response never arrives.
- **Fix:** Keep a single in-flight promise (`this.starting ??= api.start(...)`). Alternatively, generate the session UUID on the client and make `POST /sessions` idempotent on it.

### [P1] Android back / browser back leaves the game instead of going to the previous question
- **Area:** whole SPA (no History API integration)
- **Steps:** Arrive from a WhatsApp link, answer up to M4, then press the phone's back button.
- **Expected:** Go back to M3, like the in-app back arrow.
- **Actual:** The page navigates away (`after browser BACK url= about:blank`). Coming back resumes correctly on M4, so no data is lost, but on Android the back gesture is the most common way to go back and it closes the game (back to WhatsApp). Mid-survey drop-off risk.
- **Evidence:** `life_run.log`, r4_browser_back.png.
- **Likely cause:** app.ts `next()`/`back()` change only `store.s.history` and never call `history.pushState`, and there is no `popstate` listener.
- **Fix:** Call `history.pushState({id}, '')` in `store.go()`. On `popstate`, call `back()`, or re-push when the back is blocked (payoff/allyPass/stage-1-locked screens).

### [P2] Duplicate `/complete` calls on every finish (2-3 per player)
- **Area:** state.ts `complete()` + `scheduleSync()`
- **Actual:** The friend run sent `POST /complete` twice with the same payload. The double-tap run sent it 3 times, and the 3rd changed `m7_mens_line` from `yes` to `maybe` after the stage was already complete (the server accepted it, so the stored answer is not the one shown when the pass was earned).
- **Evidence:** `friend_run2.log` (two `/complete` 200s), `dbl_ally.log` (three).
- **Cause:** `go(nid)` schedules `sync()` 600 ms later. `sync()` sees `pendingComplete` and calls `complete()` again while the payoff's own `complete()` is still running. A `progress` PUT after completion is also merged, because the client always sends `current_screen` (public.py:125 only skips when it is missing), so answers can change after completion.
- **Fix:** Add an in-flight guard on `complete()`. On the server, freeze `answers` once `stage1_completed_at` is set, apart from stage-2 keys.

### [P2] The `/open` link-open beacon fires on every page load and fails with 429 under shared IPs
- **Area:** main.ts:229, public.py `open_limit` (30 per 10 min per IP)
- **Actual:** `/open` fires once per page load (each reload or reopen sends another POST). The server dedupes per device per day, so the counts are right, and it returns 204 without errors in normal conditions. Under shared-IP load it got 429 (`friend_run.log`, `friend_run2.log`: 4x429 out of 5 attempts), so the friend's open was only recorded after a later reload. Opening a different `?ref=` link on a device that already opened today records nothing new (`ON CONFLICT DO NOTHING`), so the second referrer's link open is lost (ZZZZTEST open in the lifecycle test: no row).
- **Fix:** Set a `sessionStorage` flag so it fires once per tab session. Raise or relax the limit, which matters more because top-of-funnel numbers are under-counted. Consider including `ref` in the unique key.

### [P2] The "Claim my code" button gives no feedback while it waits, and the error message is misleading
- **Area:** app.ts:486-504 (LEAD)
- **Actual:** When no session exists yet, the handler awaits `ensureSession()` (up to about 3 s with retries) before it disables the button. Until then the button stays active with no spinner (f_end.png was taken 2.5 s after the tap: still on LEAD, no message). On a 429 the user eventually sees "We couldn't connect. Check your internet and try again." even though their internet is fine.
- **Fix:** Disable the button and show a spinner before any await. Map 429 to "We're busy, try again in a minute".

### [P2] Duplicate waitlist submission is silently accepted and keeps the first person's segment
- **Area:** public.py:188-190
- **Steps:** Arjun claims with `90000 12345` (ally). The friend, on another device, claims with `+91 90000 12345`.
- **Actual:** The second call returns 201 `{"ok":true}` and the UI goes to END, but no row is added. The lead stays `segment=male_side_quest, persona=None, notify_mens_line=True`, and the second player's consent and persona are dropped. This is fine for privacy, but the status code says "created". There is also no unique constraint on `contact_value` (models.py:62 is only `index=True`), so two concurrent submissions can both pass the `exists` check (unverified race).
- **Fix:** Add a unique index on `contact_value` with `ON CONFLICT DO UPDATE consent_marketing = consent_marketing OR excluded.consent_marketing`, and return 200 for an existing contact.

### [P2] Ally quest shows a female "Movement Twin" and women-only copy throughout
- **Area:** S01 card "I'm a man", M1-M7, MPASS, END, replay intro
- **Actual:** After choosing "I'm a man", the stage still shows a female twin in a ponytail who never reacts to his answers (a02.png, a04.png, a_allypass.png). END says "design activewear that actually works for you" (e0_end.png), and the replay intro says "Make her look like you" and "You've built your twin before" (e1_playagain.png) to a man who built no twin. The Founding Ally Pass is only a text pill, with no card or visual to keep or share, so the payoff is thin next to the women's persona card.
- **Fix:** Use ally-specific END and replay copy (for example "Thanks for helping the women in your life"). Show a neutral or gift-box scene for the ally quest, or label her as "the woman you're shopping for". Give the ally a shareable pass card.

### [P2] Ally share message contradicts itself
- **Area:** app.ts:459
- **Actual:** WhatsApp text: "Hey! I just tried this fun 2-min activewear game — build your Movement Twin here so I **secretly** know your exact vibe for future gifts: …?ref=UYLHF7PN". It is sent directly to her, so it is not secret, and it gives her no reason of her own to play (no mention of the women's quest, pass or card). The link and ref are correct (`ally_state.json`).
- **Fix:** For example: "I just played the Ally side quest for a new women-first activewear brand. Build your Movement Twin (2 min) and get a Founding Co-Creator pass: <link>".

### [P3] Duplicate "Pick up to 2" helper text on M4/M5
- **Area:** M4, M5 (and probably any multi chips screen with `subtitle`)
- **Actual:** The subtitle "Pick up to 2" is followed right away by the field hint "pick up to 2" (a05.png).
- **Fix:** Drop the subtitle from survey.v1.json M4/M5, or hide the auto hint when the subtitle covers it.

### [P3] City field accepts a half-typed prefix without a nudge
- **Area:** M1 city (fields.ts:186-197)
- **Actual:** Typing "Beng" and pressing Continue without tapping the suggestion stores `q3_city="Beng"`, which counts as Tier 3 / "needs a check" (ally row 20b07b1c). Bengaluru was the top suggestion. On M1 the city field is also below the fold under the Continue bar (a02.png), so it is easy to rush.
- **Fix:** On blur or Continue, if exactly one suggestion starts with the input, auto-select it, or highlight the first suggestion as the default.

### [P3] Stale `/play/` path in admin comment
- admin.py:262 comment says cards share `/play/?ref=`; the game is now at `/servey-play/`. Docs only.

---

## Verified OK (with evidence)
- **Referral recorded:** friend session e3275d4d stored `ref_code=UYLHF7PN`, `utm={'utm_source':'qa_arjun_friend'}`, `attributed:true`. The "how did you find us" field is hidden, a `link_opens` row with source `referral` and ref UYLHF7PN was written, and the friend got her own new share code (BPXUWC8A) in her payoff and END links.
- **Share URLs:** `http://localhost:5180/servey-play/?ref=<own code>` on the ally pass, women payoff and END invite, correctly URL-encoded in `wa.me/?text=`. (In prod this uses `location.origin`, which is correct.)
- **Refresh mid-survey:** resumes on the same screen with every answer and the same session id (M2 and M4, including a half-finished multi-select). Close tab and reopen: same. Reload on MPASS: the pass is shown again without a second pass number.
- **In-app back:** earlier answers come back pre-filled (M1 chips and city). Back is correctly hidden on MPASS/payoff. From LEAD, back returns to the pass.
- **Lead validation:** client and server rules match. Rejected: empty, `12345`, `5876543210`, `098765 43210`, `9876543210123`, `bad@`, `arjun@gmail`, `a b@x.com`. Accepted and normalised: `+91 98765-43210` and `90000 12345` (stored `+919000012345`), and an email with mixed case and spaces. Consent is required, and the messages are clear and specific (l1_lead_err.png, l2_noconsent.png).
- **Play again:** resets to the intro with a new session flagged as a replay and a "just for fun" note. Replays are excluded from the dashboard.
- No JS page errors or console errors other than the 429 resource errors during any run.

## What works well
- Offline-first local state is solid: no answer was lost across reload, close/reopen or opening another link mid-run.
- The ally quest is genuinely short (about 21 s of taps for 7 screens). Auto-advance on single chips feels snappy, and the server validated and stored every ally answer cleanly (`segment=male_side_quest`, pass #1002).
- Referral and channel attribution is simple and correct end to end when the network cooperates.
- Lead form UX: segmented WhatsApp/Email toggle, correct mobile keyboards (`inputmode`), and clear inline errors.
- Privacy messaging (lead stored separately, "Private — never shown on your card") is clear and consistent.
