# QA report: "Priya" (first-time player, cheap Android, women's quest)

Tester persona: Priya, 27. Viewports 360x640 (main run), 390x844 (full second run), 412x915 (screenshot sweep), keyboard-open simulation (360x340), Slow 3G load, and an "API delayed by 6 s" test.
Every run used `utm_source=qa_priya`. Session created: `08bd1eb2-b87b-4c1d-80ed-705520eaedce` (share code 67W9QXMS, pass #1005). One lead row was written: email `priya.qa+test@example.com`. The 390 run never got a session (see issue 1), so it wrote nothing.

Evidence root: `C:/Users/Arrakis/AppData/Local/Temp/claude/s/725613606749/scratchpad/qa_reports/priya/` (below written as `priya/`).
- `360/`, `390/`: numbered screenshots per screen. `*_bottom.png` is the same screen scrolled to the bottom of the sheet.
- `run360.log`, `run390.log`: per-screen metrics, API log and errors.
- `p2/`: payoff card at full size, lead form, end screen.
- `kb/`: keyboard-open simulation.
- `slow/`: Slow 3G load and slow-API reveal test.
- `412/`: 412x915 sweep.
- Scripts: `tools/priya*.js`.

Console and page errors: there were no JS page errors in any run. The only console errors were `Failed to load resource: 429` (from /open and /sessions), covered in issue 1.

---

### [P1] A rate-limited /sessions call means the whole play-through is never saved. The player is told nothing and cannot claim her code.
- **Area:** session start, payoff, lead form.
- **Steps:** Play while the server's per-IP `start_limit` (20 sessions per 10 min) is used up. I hit this in the 390x844 run because other QA agents share 127.0.0.1. In production the same thing happens to many users behind one mobile carrier IP (CGNAT), or in an office or college Wi-Fi.
- **Expected vs actual:**
  - Expected: the session is created, or a clear message appears and the client retries later.
  - Actual: the game plays normally to the end, but no answer reaches the server.
    - `POST /sessions` returned 429 about 95 times in one play-through (`run390.log`). `ensureSession()` runs on every sync, and each call retries 3 times.
    - The payoff shows no pass number.
    - On the lead form, "Claim my code" seems to do nothing for several seconds, then says "We couldn't connect. Check your internet". That message is wrong: her internet is fine. `390/50_end.png` shows the form still sitting there after the tap.
    - `390/state.json` has `sessionId: null` while every answer is filled in.
- **Evidence:** `priya/run390.log` (API list), `priya/390/38_payoff.png` (no pass badge), `priya/390/50_end.png`.
- **Likely cause:**
  - `backend/app/routers/public.py:19` sets `start_limit = RateLimiter(limit=20, window_s=600)`, keyed by `client_ip`. The comment at `public.py:91` already says "Indian mobile CGNAT makes IPs unreliable".
  - `frontend/src/play/state.ts` `sync()` and `ensureSession()` retry forever with no backoff state.
  - `ui/app.ts` `lead()` shows the generic connection error.
- **Fix:**
  - Raise the start limit a lot, or key it by device_token plus IP.
  - Treat a 429 separately: back off, then retry in the background (`Retry-After`).
  - Never show "check your internet" for a 429.
  - Track a "session failed" metric.

### [P1] On a slow network, the "Reveal my Movement Twin" tap gives no feedback, and a second tap skips the payoff screen
- **Area:** S18b to S19 (payoff).
- **Steps:**
  1. Delay API responses (I used 6 s via request interception, which is realistic on 3G).
  2. On "Which post would make you stop scrolling?", tap **Reveal my Movement Twin**.
  3. Nothing happens, so tap again after about 2 s.
- **Expected vs actual:**
  - Expected: the payoff appears at once, or a loading state shows and further taps are ignored.
  - Actual:
    - The old screen stays up with no spinner, and the button is still enabled.
    - The second tap goes straight to **Bonus round: Brands you wear or like**. The payoff screen (persona, share card, pass, WhatsApp share), which is the main reward of the game, is never shown.
    - Saved history is `S18a, S18b, S19, S20`.
- **Evidence:** `priya/slow/reveal_1s.png` (still on S18b 1 s after the tap), `priya/slow/reveal_11s.png` (Bonus round). The test script is `tools/priya_reveal.js`.
- **Likely cause:**
  - `ui/app.ts` `payoff()` runs `await store.complete(1)` before building the screen, and `render()` waits for `payoff()`.
  - Meanwhile `store.go()` has already moved `current` to S19. A second tap on the stale `#cta` calls `next()`, which reads `screen('S19')`; S19 has no required fields, so it moves on to S20.
  - The `renderSeq` guard then throws away the payoff render.
- **Fix:**
  - Show the payoff using the local persona right away and call `complete(1)` without waiting for it. `allyPass()` has the same problem.
  - Disable the CTA or ignore taps while a navigation is in progress.

### [P1] The share card (the viral asset) has an almost invisible persona name, and its text overlaps and is cut off at the bottom
- **Area:** payoff card preview, and the "Story card" PNG download.
- **Steps:** Finish the stage-1 quiz (my persona was "The Everyday Athleisure Pro"), then look at the card.
- **Expected vs actual:**
  - Expected: a clean 9:16 story card with a bold persona name.
  - Actual:
    - The persona name and tagline are drawn in about 28% white on a pink-peach gradient, so they are barely readable.
    - The 4th chip ("Women-only city runs") collides with "FOUNDING CO-CREATOR PASS #1005".
    - The "Superpower:" line is drawn on top of the pass line, and its second line runs off the bottom of the canvas.
- **Evidence:** `priya/p2/card_full.jpg` (full 1080x1920 card), `priya/360/38_payoff_bottom.png`.
- **Likely cause:** `frontend/src/play/ui/card.ts`
  - Line 44 sets `ctx.fillStyle = 'rgba(255,255,255,0.28)'` for the podium. Nothing resets it before the name (lines 57-58) and tagline (59-60) are drawn.
  - The layout uses fixed y values: chips start after the name and tagline wrap, the superpower is placed at `Math.max(y+20,1700)` (line 80), and the pass is fixed at y=1860 (line 84). With a two-line name, a two-line tagline and 4 chips, the space runs out.
  - The card also appears to use a fallback sans font (Arial-like) rather than Baloo 2 or Jakarta. This is unverified; check whether the italic and 800 weights are loaded before drawing.
- **Fix:**
  - Set `ctx.fillStyle = '#fff'` before the name.
  - Measure the total content height and then scale or cap the chips (for example a maximum of 3), or lay the card out bottom-up.
  - `await document.fonts.load('800 92px "Baloo 2 Variable"')` (and the same for the other fonts) before drawing.

### [P1] With the keyboard open, the field she is typing in is hidden (city, lead number, text answers)
- **Area:** S03 city, LEAD, S20 and S21 text answers.
- **Steps:** At 360x640, tap the city input. The Android keyboard opens, which I simulated by shrinking the viewport to 360x340.
- **Expected vs actual:**
  - Expected: the input and the city suggestions stay visible above the keyboard.
  - Actual:
    - The sheet is capped at 62% of the viewport (about 211 px). The footer CTA takes about 75 px, or about 123 px on the lead form, which leaves about 75-90 px for content.
    - The city input sat at y=353-405 in a 340 px viewport, completely off screen, and the "Pune" suggestion was even lower. On the lead form, only the title and one line of copy are visible; the number field, consent box and error message are all hidden.
    - The focus handler's `scrollIntoView` fires 250 ms after focus, before the keyboard resize, and never runs again.
- **Evidence:** `priya/kb/kb_city.png`, `priya/kb/kb_lead.png`. The simulation is a viewport resize; confirm on a real device.
- **Likely cause:**
  - `styles.css` `.sheet { max-height: 62% }` and the sticky `.sheet-foot`.
  - `ui/fields.ts:196` scrolls only once, on focus.
- **Fix:**
  - When `visualViewport` shrinks (keyboard open), let the sheet take the full height or hide the footer, and scroll the focused field into view on `visualViewport.resize`.
  - On the lead form, put the error message next to the input.

### [P1] "Claim my code" leads to "You're done" with no code and no confirmation
- **Area:** LEAD to END.
- **Steps:** Enter a valid email, tick consent, tap **Claim my code**.
- **Expected vs actual:**
  - Expected: "Your code is XXXX" or "We've sent your code to …". At minimum, confirm that it was received.
  - Actual: the END screen says "You're done — thank you! Your answers are in…". It does not mention the code, the WhatsApp/email she entered, or the pass number.
- **Evidence:** `priya/p2/L4_end.png`.
- **Likely cause:** `ui/app.ts` `end()` is the same whether a lead was submitted or not.
- **Fix:** Pass a "lead submitted" flag and show a confirmation. Better still, show the early-access code or the pass # on the END screen.

### [P1] Typing an answer leaves the button saying "Skip"
- **Area:** S21 "Be brutally honest", and S20 if only the text box is filled.
- **Steps:** Type into "What's the ONE thing no activewear brand gets right for you?".
- **Expected vs actual:**
  - Expected: the CTA changes to "Continue".
  - Actual: the CTA still says **Skip**. A player will think her answer is thrown away. In fact it is saved (`q32_honest` is in state).
- **Evidence:** `priya/360/45_honest_done.png`. Also `priya_kb.js` output: "CTA label after typing: Skip".
- **Likely cause:** `ui/app.ts` `updateCta()` only toggles `disabled`. The label is set once in `question()`, and `LIVE_INPUT` fields do not re-render.
- **Fix:** Recompute the label in `updateCta()`.

### [P1] Under-18 players go through the full survey, including period and pregnancy questions and phone capture
- **Area:** S03 age, S12b/S12c, LEAD.
- **Steps:** Pick "Under 18".
- **Expected vs actual:**
  - Expected: a minors path (end politely, or skip the sensitive and contact questions). India's DPDP Act requires verifiable parental consent before processing a child's data.
  - Actual: nothing branches on `u18`. A search of `backend/app` and `frontend/src/play` finds no handling. It is verified from the code and survey JSON; I did not play it end-to-end as a minor.
- **Evidence:** `backend/survey/survey.v1.json:58` (option `u18`), with no rule referring to it.
- **Fix:** Branch on `q2_age == u18` to a short thank-you screen, or at least skip the sensitive screens and LEAD. Enforce the same rule on the server.

### [P2] Phone back button or gesture leaves the game
- **Area:** every screen.
- **Steps:** Press the Android back gesture mid-game (tested with `page.goBack()` on the payoff screen).
- **Expected vs actual:**
  - Expected: go back one question, as the on-screen back arrow does.
  - Actual: the browser leaves the page (it went to `about:blank` in my test). Progress does survive in localStorage, but this is the most common gesture on Android.
- **Evidence:** `priya2.js` output: "after browser back url about:blank".
- **Likely cause:** there is no `history.pushState`/`popstate` anywhere in `frontend/src/play`.
- **Fix:** Push a history entry per screen and handle `popstate` by calling `back()`. Where going back is blocked (after the payoff), show a toast instead.

### [P2] Twin and backdrop jump in size on every screen; the Street & Café scene is zoomed until it is unrecognisable
- **Area:** all screens; worst in Chapter 3.
- **Steps:** Move from S04 to S05, or from S16a to S16b.
- **Expected vs actual:**
  - Expected: a stable stage, or a smooth tween.
  - Actual:
    - The twin's height roughly doubles or halves at once as the sheet height changes. For example, at 360 the sheet top moved 243, then 359, then 429.
    - On tall-sheet screens (S16b price, S17 shop), the café backdrop is scaled so far up that it shows only a beige wall and a dark block.
    - On short-sheet screens (S16a), the "Chai & Co." sign sits under the chapter pill and dots.
    - Upscaled art shows jagged, pixelated edges (the trial-room mirror arch, the track lines).
- **Evidence:** `priya/360/07_identity.png` vs `08_active.png`; `31_price.png`, `33_shop.png`, `30_spend.png`; `26_fabric_done.png` (pixelated arch).
- **Likely cause:** `game/WorldScene.ts:103-113`: `layout()` calls `setScale` and `positionBg` directly, and the background uses `s = Math.max(vw/set.w, feetY/set.feet, …)`.
- **Fix:**
  - Tween the root scale and position over about 300 ms.
  - Clamp the background scale, or anchor it differently when `feetY` is small.
  - Raise the backdrop source resolution.

### [P2] The payoff hides the card and the share actions below the fold; the share buttons wrap badly
- **Area:** S19 payoff at 360x640.
- **Expected vs actual:**
  - Expected: the reveal shows the card and the "Share on WhatsApp" button without scrolling.
  - Actual:
    - The first view shows the name, tagline, superpower and pass badge, then the "Bonus round" CTA. The card preview, WhatsApp share and Story card buttons only appear after scrolling (753 px of content in a 260 px sheet body).
    - "Share on WhatsApp" wraps to two left-aligned lines.
    - "Try other outfits (Free Wardrobe)" wraps, and its icon sits apart from the text.
- **Evidence:** `priya/360/38_payoff.png`, `priya/360/38_payoff_bottom.png`.
- **Fix:** Lead with the card (smaller) plus the share row, and put the text below. Shorten the labels to "WhatsApp" and "Save card", and add `white-space: nowrap`.

### [P2] Once she leaves the payoff, the card and pass are gone for good
- **Area:** S20 / LEAD / END.
- **Details:**
  - Back is hidden on the payoff (by design). After the bonus round there is no way back to the card, and the END screen does not show it. "Play again" resets the state.
  - A player who skips the Story card, and later wants to post it, cannot.
- **Evidence:** `priya/p2/L4_end.png`.
- **Fix:** Add a "View my card" button on LEAD and END, using the persisted `persona`, `passNo` and look.

### [P2] Intro promises "~2 minutes" and "2-minute game", but stage 1 alone is 24 screens
- **Area:** S00.
- **Details:**
  - My scripted player, which reads nothing, took 104 s for the 24 stage-1 screens and 130 s including the bonus round.
  - A real first-time player reading the copy will likely take 3-5 minutes. This estimate is unverified with humans.
  - Chapter 2 alone has 8 screens. Progress is only 4 chapter dots, with no "question x of y", so the middle feels long.
- **Evidence:** `priya/360/state.json` `screenMs`.
- **Fix:** Say "~3 minutes", or cut screens. Add finer progress, such as a fill within each chapter dot.

### [P2] Free-text city accepts anything: "pu" or "x" counts as a valid city
- **Area:** S03.
- **Steps:** Type "x" into the city field.
- **Expected vs actual:**
  - Expected: Continue stays disabled until a suggestion is picked, or a reasonable custom value is entered (for example 3 or more letters).
  - Actual: Continue is enabled at once (`city "x" -> CTA disabled? false`).
  - The city also ends up on the public share card ("📍 x").
- **Likely cause:** `survey/engine.ts` `isAnswered()` only checks for non-empty text.
- **Fix:** Require a suggestion, or at least 3 letters, and normalise case.

### [P2] The Slow 3G first load shows a blank or near-blank screen for a long time
- **Area:** first paint.
- **Details:**
  - On the local **dev** server, Slow 3G took 505 s to the load event (25 MB of unbundled modules). This is not representative of production, and the screen was pure white the whole time (`priya/slow/slow_30s.png`).
  - For production, `frontend/dist` contains Phaser at 1.19 MB (316 KB gzip), plus fonts and art. On Slow 3G (about 50 KB/s) that means roughly 8-12 s with only the pulsing dot, before any text.
  - `main.ts` also waits for `loadManifest()` before rendering any UI. The production numbers are estimates, not measured.
- **Fix:**
  - Put the boot CSS inline in `index.html`, and show the title and "Build my twin" in static HTML.
  - Load Phaser after the first paint, render the DOM intro first, and start the stage when it is ready.

### [P2] Outfit choice cards are hard to tell apart, and none fit in the first view at 360x640
- **Area:** S09 "Tap the outfit closest to what you actually wear".
- **Details:**
  - All four thumbnails show the same pink tee. "Covered-Up Chic" and "Casual Athleisure" differ only by sleeve length; the co-ord is all pink.
  - At 360x640, only the tops of two cards show, and the labels are cut off ("Covered-Up Chi…").
- **Evidence:** `priya/360/13_vibe.png`, `13_vibe_bottom.png`.
- **Fix:** Make the silhouettes distinct (tunic length, joggers vs leggings, matching colour set) and shrink the thumbnails (max about 80 px) so all four fit.

### [P2] Consent: getting the "code" requires opting in to marketing; no privacy policy or brand identity
- **Area:** LEAD, info sheet.
- **Details:**
  - The only checkbox says "Send me my early-access code **and launch updates**", and it is mandatory ("Please tick the box so we can send your code"). Transactional and marketing consent are bundled, which is a problem under DPDP.
  - The info sheet ("About this game") names no brand, no company, and has no privacy-policy link, yet the form asks for a WhatsApp number.
- **Evidence:** `priya/p2/L2_no_consent.png`, `priya/kb/info_modal.png`.
- **Fix:** Split the consent into a required "send my code" and an optional "launch updates" checkbox. Add the brand or company name and a privacy link.

### [P2] The submit button gives no loading state and can be tapped repeatedly while waiting
- **Area:** LEAD.
- **Details:** While `ensureSession()` retries (up to about 3 s plus network time), the button stays enabled with no spinner. `submit.disabled` is only set after a session exists (`ui/app.ts` `lead()`). The 390 run sat with no feedback (`390/50_end.png`).
- **Fix:** Disable the button and show a spinner from the first tap.

### [P3] Duplicate helper copy
- On S15, the subtitle "Pick any" is followed by the chip hint "pick any".
- On S12b, "Optional — pick any." is followed by the hint "pick any".
- On S17, the label "What makes you try a new brand? (up to 2)" has the hint "pick up to 2".
- Source: `fields.ts:85` adds the hint automatically, and `survey.v1.json` repeats it in the subtitle or label. Remove one of each pair.

### [P3] Copy nits
- "What's on your routine?" should be "What's in your routine?" (S07A).
- Age bands "46–55" and "55+" overlap at 55 (S03; `survey.v1.json:58`). Use "56+".
- Mode card "I'm a man" vs "I'm playing for myself" are not parallel options; a man also plays "for himself". Suggest "I'm a woman / playing for me" vs "I'm a guy — ally side quest".
- S12c title "What would help most on those days?" does not fit the heat or joint-stiffness variants.
- Peeve bubble "Pills / fades" is jargon; use "Fabric pills (bobbles) / colour fades".
- The attention check is framed as "Whoa, a quick glitch!" but nothing glitches. That feels odd, and the trick is obvious.

### [P3] Tap targets below 44 px
- Price "Yes" is 41x40 px and "No" is 37x40 px on S16b (`.seg.small .seg-b`, `styles.css`).
- All chips are 42 px tall.
- The top-bar icon buttons are 40x40.
- The consent checkbox is 20x20, though the label row is tappable.
- Fix: set `min-height: 44px` and use a larger padding on `.seg.small`.

### [P3] Small layout nits
- **Intro (360x640):** the third perk, "Get a shareable card + Founding Co-Creator pass" (the reward), is below the fold, and there is no scroll hint (scrollbars are hidden) — `00_intro.png`.
- **Skin swatches:** they wrap 4 + 1, leaving "Deep" alone on a second row (`03_avatar_done.png`).
- **Fabric rating:** the finished view shows only ★/♥/– blocks with no labels, so she cannot see which feature got which rating (`26_fabric_done.png`).
- **City input:** shows a red spellcheck squiggle (add `spellcheck="false"`).
- **Price card:** the "bra" art reads as a smiley face or handbag (`31_price.png`).
- **Bubbles:** popping a 4th only shakes the bubble; there is no message saying the limit is 3.
- **END screen:** the "Play again" ghost button is left-aligned and narrower than every other CTA (`p2/L4_end.png`).
- **Speech label:** "Living-room HIIT" overlaps the twin near the left edge on S09 (`13_vibe.png`).

---

## What works well
- There were no JS errors or crashes across all runs. Answers persist in localStorage and sync with steady 204s.
- Validation on the lead form is clear and specific (number, email, consent). The messages are visible above the footer when the keyboard is closed. Switching between WhatsApp and Email changes the keyboard type.
- Single-answer screens auto-advance, and the twin acts out answers ("Living-room HIIT"). The avatar updates live (hair, skin, palette).
- The bubble-pop and golden-block mini-games are clear and feel game-like. The 3-slot tray with an undo button works well.
- Sensitive screens say "Private — never shown on your card", and the card does leave the body answers out.
- There was no horizontal overflow at 360, 390 or 412, and text was never clipped inside elements.
- The payoff copy (persona, tagline, superpower) is warm and on-brand. The WhatsApp share text is well written and includes the ref code.
