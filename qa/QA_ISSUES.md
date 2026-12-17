# QA round 1: merged issue list

7 testers ran against the local build on 2026-12-12, each with a different persona:

| Tester | Persona |
|---|---|
| Priya | Mobile first-timer, women's quest |
| Arjun | Male ally quest + referrals |
| Kabir | Chaos and button-mashing |
| Security | API and auth attacks |
| Meera | Dashboard analyst |
| Sana | Accessibility and visual polish |
| Rao | Data integrity and survey method |

They logged 131 raw findings. Merged and deduplicated, that comes to about 75 issues. The full write-ups, with steps and evidence, are in `qa/reports/<tester>.md`.

Severity: **P0** = data lost or wrong, or the player is blocked. **P1** = serious. **P2** = should fix. **P3** = nit.
The "Found by" column shows how many testers hit the same bug independently.

---

## P0: fix before anyone plays

| # | Issue | Found by | Cause, then fix |
|---|---|---|---|
| 1 | **Ghost taps.** A second tap lands on the *next* screen. Seen 3/3 times: "Build my twin" ×2 picks "I'm a man" (wrong quest). The same cause fails the Mango attention check, skips S12b, and makes "No thanks" restart the game. | Kabir | Cause: `ui/app.ts` `render()` swaps screens inside the same click. Fix: block input ~350 ms after each screen change, ignore clicks during transitions, and disable the CTA on first tap. |
| 2 | **Payoff skipped.** On a slow network, the tap on "Reveal my Movement Twin" gives no feedback while `complete(1)` loads. A second tap skips the twin reveal, the share card, the pass and the bonus round. | Priya, Arjun, Kabir | Cause: `app.ts:538` `payoff()` awaits the network while the old CTA is still live. Fix: show a loading state, lock the CTA, and render the payoff from local state without waiting. |
| 3 | **Stage 1 lost after offline play.** The stage-2 completion overwrites the single `pendingComplete` slot, the server answers 409, and the client drops it. The player saw a twin but is missing from every chart. | Rao, Kabir | Cause: `state.ts:129-152`, `public.py:162`. Fix: a queue with one entry per stage, sent in order, and retry on 409. Better still, let the server accept stage 2 and back-fill stage 1. |
| 4 | **Rate limit loses the whole play silently.** `/sessions` allows 20 per IP per 10 min. On shared Wi-Fi or mobile networks (where many phones share one IP), a 429 means the player gets no answers saved, no pass, no referral credit, and a wrong "check your internet" message. | Arjun, Priya, Rao, Kabir | Cause: `public.py:19`, `state.ts:70`, `api.ts:20` (retries the 429 about 95 times). Fix: raise the limits a lot (sessions ~300/10 min/IP, keep per-device limits), back off properly on 429, and queue offline to sync later. |
| 5 | **Corrupt or stale saved state gives a permanent white screen.** Any later survey edit that renames a screen would do this to everyone mid-survey. | Kabir | Cause: `state.ts:31-59` trusts any JSON; `engine.ts:228` throws. Fix: validate the shape and screen ids, and fall back to a clean start (or the nearest valid screen). |
| 6 | **Dashboard donut centres show the wrong answer** ("100% say yes" when nobody said yes). | Meera | Cause: `charts.ts:138-140`, captions at `dashboard.ts:228,291`. Fix: the centre shows the named option's own share. |
| 7 | **Dashboard freezes.** Changing a filter, then clicking %/Count or a tab before the report loads, leaves the page stuck greyed-out showing stale data. | Meera | Cause: `admin/main.ts:170-183`. Fix: use a request token and always clear the loading state. |

## P1: serious

**Data and backend**

| # | Issue | Found by | Cause, then fix |
|---|---|---|---|
| 8 | Excel/CSV formula injection: free text starting with `= + - @` runs as a formula in the exports. | Security, Meera | Cause: `admin.py:356-380,449`. Fix: prefix such cells with `'` in CSV, XLSX and leads exports. |
| 9 | The speeder flag uses time since the server first heard from the phone, so slow or offline players get flagged and dropped from Clean. | Arjun, Rao | Cause: `public.py:149`. Fix: use the sum of `screen_ms`. |
| 10 | Duplicate empty sessions for one device, about 170 ms apart. They inflate "Started". | Arjun, Rao | Cause: `state.ts:110,193`. Fix: an in-flight guard in `ensureSession`, plus a server-side reuse of an open session per device. |
| 11 | Two tabs overwrite each other's progress, and the server's path goes backwards. | Kabir | Fix: lock the session to one tab (BroadcastChannel / storage event), and have the server ignore older `current_screen` updates. |
| 12 | Answer options are never shuffled except in the attention check, which builds in position bias. | Rao | Cause: `fields.ts:26-31`. Fix: a per-question `shuffle: true` in the survey JSON, with anchors (none/other) pinned last. |
| 13 | S12c asks only one follow-up even when several conditions are ticked, so joints/heat get n=0. | Rao | Fix: ask each ticked condition's follow-up, or rotate them. |
| 14 | Never-buyers are forced to give a spend and a channel. | Rao | Fix: branch past those questions, or add a "haven't bought" option. |
| 15 | The price question wording ("For great quality…") and ranges push the answers up. | Rao | Fix: neutral wording and balanced ranges. **Needs a decision from you.** |
| 16 | Under-18s get the full survey, including period/pregnancy questions and phone capture (DPDP concern). | Priya, Rao | Fix: screen out under-18s politely, with no contact capture. **Needs a decision from you.** |

**Game UX**

| # | Issue | Found by | Cause, then fix |
|---|---|---|---|
| 17 | The share card is broken: the persona name is 28% white, a long city runs off the card, the chips cover the footer and the superpower is cut off. | Priya, Kabir | Cause: `card.ts:44→57` (fillStyle not reset). Fix: reset it, and add text fitting and wrapping. |
| 18 | With the keyboard open, the field being typed in is hidden (city, lead, text). | Priya | Fix: use `visualViewport` to resize the sheet and scroll the input into view. *Confirm on a real phone.* |
| 19 | "Claim my code" gives no code and no confirmation, and no feedback while sending. | Priya, Arjun | Fix: a loading state, then a confirmation screen showing the code. |
| 20 | Phone/browser Back exits the game. | Arjun, Priya, Kabir | Fix: History API, so Back goes to the previous question. |
| 21 | The male ally quest shows a female twin and women-only copy, and the ally share message says "secretly". | Arjun | Fix: ally copy and a male-ally visual (already on the not-built list). |
| 22 | The CTA still says "Skip" after typing an answer. | Priya, Kabir | Fix: update the label on input. |
| 23 | Canvas art is jagged on every phone (pixel-art mode). | Sana | Cause: `main.ts:26`. Fix: `pixelArt: false, antialias: true`. |

**Accessibility (WCAG 2.2 AA)**

| # | Issue | Found by | Cause, then fix |
|---|---|---|---|
| 24 | Focus drops to `<body>` after every answer and on every new screen, and nothing is announced. | Sana | Cause: `app.ts:115,309,314`. Fix: keep focus by key, give the title `tabindex=-1`, and use one persistent live region. |
| 25 | Screens auto-advance on selection. | Sana | Fix: no auto-advance for keyboard users (or make the delay longer and announce it). |
| 26 | Contrast fails: white on the rose button (2.6–2.9:1), the WhatsApp button, the focus ring (2.1:1), and inputs have no outline. | Sana | Fix: darker rose and green, and a 3:1 focus ring everywhere. |
| 27 | The info dialog isn't keyboard accessible. | Sana, Kabir | Fix: focus in, trap focus, close on Esc, add a name, and allow only one open at a time. |
| 28 | At 200% zoom or in landscape, the answer sheet shrinks to a sliver. | Sana, Kabir | Fix: a layout that lets the sheet take the full height when cramped. |
| 29 | Reduced motion is only half honoured on the canvas. | Sana | Fix: check `prefers-reduced-motion` in `WorldScene.ts`. |
| 30 | Toggles don't expose their selected state, and there are 3 identical "Yes" buttons on the price screen. | Sana | Fix: `aria-pressed`/`checked`, and labels that include the price. |

**Dashboard**

| # | Issue | Found by | Cause, then fix |
|---|---|---|---|
| 31 | The Completion KPI ignores the tier/age/persona/quality filters, and its base is all link opens across both quests. | Meera, Rao | Cause: `admin.py:220,276`. |
| 32 | The funnel's "Started playing" counts both quests, and the "Player Card" step disagrees with "Twins built". | Meera, Rao | Cause: `admin.py:202-206`. |
| 33 | The daily chart's tooltip shows the wrong day, and the chart ignores the When filter. | Meera | |
| 34 | When the session expires, Raw data and Compare go blank instead of returning to sign-in. | Meera | |
| 35 | Print/PDF has no filter, date or timestamp context, and it prints the signed-in email. | Meera | |

## P2: should fix

**Data and backend**
- **Duplicate `/complete` calls:** 2–3 per finish.
- **Answers still editable after completion:** the progress endpoint overwrites stage-1 answers without validation.
- **422 errors swallowed:** a 422 on `/complete` is silently treated as success.
- **`/open` fires on every page load:** it should fire once per session.
- **Duplicate leads:** a second submission keeps the first person's segment; `contact_value` has no unique constraint.
- **Replays counted as first plays:** replay protection only checks finished plays, so two sessions on one device both count.
- **Cities:** unknown and foreign cities (Dubai, "Mumbai, India") count as Tier 3, and any text ("x", "Beng") is accepted. Validate city input and add an "Outside India / other" option.
- **Text themes:** false positives ("workout" is coded as "Life gets in the way").
- **Persona logic:**
  - the persona is cross-tabbed against its own inputs;
  - one contradiction rule can never fire;
  - several questions are worded badly (age bands overlap at 55, double-barrelled options, missing none/other).
- **Lead timestamps:** these can re-link a contact to their answers.
- **Rate limits and headers:**
  - rate limits trust a client `X-Real-IP` header (safe behind nginx; trust only the proxy);
  - there's no request body cap in the app;
  - the admin pages have no CSP/HSTS.

**Game**
- **Twin and backdrop:** they jump in size between screens, and the café backdrop is over-zoomed.
- **Payoff:** the card sits below the fold, the share buttons wrap, and the card is gone once the player leaves.
- **Time promise:** the game says "~2 minutes", but stage 1 alone is 24 screens.
- **Outfit cards:** nearly identical.
- **Slow first load:** shows a blank screen with only a dot; it needs a real loader.
- **Consent:** getting the code forces marketing opt-in, and there's no brand name or privacy link. **Needs a decision from you.**
- **Rating buttons:** mashing one straight-lines all six fabric ratings.
- **Missing OG image and Twitter tags:** WhatsApp shares have no preview image.
- **Accessibility gaps:**
  - groups have no names and radios don't follow the arrow-key pattern;
  - the city field isn't a combobox;
  - the root font size is fixed at 15px;
  - the lead error isn't tied to its field;
  - the disabled CTA gives no reason;
  - there's no `<h1>` or text progress;
  - the bubble game's reading order is noisy.

**Dashboard**
- **Findings and labels:**
  - key findings change with the base toggle and can name "None" as the top answer;
  - "Via referral" counts campaign codes as friends.
- **Filters ignored:** "Replays kept out", the male Waitlist KPI and the leads table ignore the quest and date filters.
- **Times:** raw/leads times are in browser time, unlabelled (should be IST).
- **Search:** persona names don't match, and `%`/`_` match everything.
- **Charts:**
  - the funnel can exceed 100%;
  - the dot plot has no scale;
  - tier colours depend on the data;
  - large numbers clip on the y-axis.
- **Exports:** code-only and ambiguous; they should add labels.
- **Compare tool:** four identical Q12c options.
- **Layout:**
  - on a phone the page scrolls sideways (the tier table);
  - in print, a wide table overflows A4 and collapsed tables vanish;
  - "Latest answers" isn't newest first.

## P3: nits

- Duplicate "Pick up to 2" text on M4/M5.
- Copy nits, and tap targets under 44 px.
- No `color-scheme`; the page title never changes.
- Viewers can list every admin email.
- Count mode leaves some numbers as %.
- Wordy dashboard labels.
- `/docs` is visible in dev (already off in prod).
- A stale `/play/` comment in admin.

---

## Suggested fix order

1. **Saving and sync:** #1–5, #9–11, plus the duplicate-complete, 422, `/open` and edit-after-complete items. This is one rework of `state.ts`/`app.ts` plus server limits, and it removes every "lost data" path.
2. **Dashboard correctness:** #6–8, #31–35.
3. **Share card, keyboard, back button, CTA labels, jagged art:** #17–23.
4. **Accessibility pass:** #24–30 and the P2 accessibility items.
5. **Survey method:** #12–16. These change the questionnaire, so they need your sign-off.
6. P2/P3 polish.

## Test data to purge (local DB only)

- `responses` with `utm_source` starting `qa_`.
- Rao's direct-API rows, whose ids start `d14e973e` and `9b2d206d`.
- `waitlist_leads` for Arjun (+919000012345) and Priya (priya.qa+test@example.com).
- `link_opens` with ref UYLHF7PN or ZZZZTEST, plus the qa_sec opens.
- Your 3 real responses stay.
