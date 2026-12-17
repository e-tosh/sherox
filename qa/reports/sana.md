# Movement Twin: accessibility and visual polish QA ("Sana")

**Tester persona:** Sana uses only the keyboard and a screen reader, sets text to 200% and turns on reduced motion.
**Build:** local dev, `http://localhost:5180/servey-play/?utm_source=qa_sana` (Chrome headless, puppeteer-core)
**Standard:** WCAG 2.2 AA, plus the polish expected of a premium game
**Date:** 2026-12-12

## How I tested

- **Keyboard-only run.** Script: `scratchpad/tools/sana_kb.js`. It completes the whole survey with Tab, Enter and Space only, and logs focus after every action. On every screen it saves a screenshot and an accessibility-tree snapshot (`qa_reports/sana/kb/NN.png`, `NN.ax.json`, `log.txt`).
- **Viewport sweep.** Script: `sana_vp.js`, output in `qa_reports/sana/vp/`. Sizes: 360x640, 390x844, 768x1024, 1440x900, 844x390 landscape and 320x568, each on 11 screens.
- **Other checks.** Script: `sana_misc.js`, output in `qa_reports/sana/misc/`. Covers the info dialog, reduced motion, dark mode, the browser font-size preference, 200% zoom (a 195x422 CSS viewport), WCAG 1.4.12 text spacing, CLS and font loading.
- **Focus and tab order.** Scripts: `sana_focus.js`, `sana_tabseq.js` and `sana_crop.js`.
- **Contrast.** Ratios use the WCAG relative-luminance formula on the CSS token values.
- **Screen reader.** I could not run a real screen reader such as NVDA or VoiceOver. The screen-reader findings come from the accessibility tree plus standard ARIA behaviour.

All paths below are under `C:/Users/Arrakis/AppData/Local/Temp/claude/s/725613606749/scratchpad/`.

**Overall result:** someone using only a keyboard *can* finish the survey. No question type is impossible to answer. But every answer throws focus back to the top of the page. Screen-reader users get no announcement when the screen changes, and several screens auto-advance on their own. Together these make the experience well below an enterprise AA bar.

---

### [P1] Focus is lost to `<body>` after every answer, so keyboard users restart from the top each time
- **Where:** every question screen; all field types (cards, chips, tiles, swatches, bubbles, rating, price, city suggestion, Back). WCAG 2.4.3 Focus Order, 2.1.1 Keyboard (efficiency), 3.2.2.
- **Steps:** Tab to any option and press Space or Enter.
- **Expected vs actual:** Focus should stay on the option just chosen. Instead it goes to `<body>`. The next Tab starts again at "Back", then "About", then the first option. On "How you shop" the third group took **16 Tabs**. Rating took 9 to 11 Tabs *per block* (6 blocks). Bubbles needed 3, then 5.
- **Evidence:** `qa_reports/sana/kb/log.txt`. Every line reads `focus after: BODY`, for example:
  - `[q24_channels/chips] tabs=4 Space; focus after: BODY`
  - `[q25_recency/chips] tabs=10`
  - `[q26_trust/chips] tabs=16`
  - `[rating 0] tabs=9; focus after: BODY`
- **Cause:** `frontend/src/play/ui/app.ts:115`. `set()` calls `render('none')` for every field type except city and text. `render()` then replaces the whole sheet: `root.replaceChildren(topBar(s), el)` at `app.ts:309`. That destroys the focused button. `LIVE_INPUT` at `ui/fields.ts:218` only protects city and text.
- **Fix:** Before re-rendering, remember a focus key: field key plus option value (for example `data-focus-key`). After `replaceChildren`, restore focus to the matching element in the new DOM when `dir === 'none'`. A better fix is to update the state classes and `aria-checked` in place instead of rebuilding the sheet.

### [P1] On a new screen focus lands on `<body>` and nothing is announced; the "focus the title" code does nothing
- **Where:** every screen change. WCAG 2.4.3, 4.1.3 Status Messages, 1.3.1.
- **Steps:** Go forward or back between screens with a screen reader running.
- **Expected vs actual:** Focus should move to the new heading, or the change should be announced. Instead, focus on arrival is `BODY` on all 28 screens (kb log: `focus on arrival: BODY`). `#title` has `tabIndex -1` but no `tabindex` attribute (`misc/misc.json` → `"title":{"tabIndex":-1,"hasAttr":false}`), so `.focus()` on an `<h2>` is ignored. The sheet's `aria-live="polite"` sits on a `<section>` that is *newly inserted* on every render. Live regions inserted together with their content are generally not announced, so no fallback exists either.
- **Cause:**
  - `app.ts:314`: `(el.querySelector('#title, .hero'))?.focus?.()` targets elements that cannot take focus (`app.ts:98`, `149`, `200`).
  - `app.ts:88`: `aria-live` sits on an element that gets replaced.
- **Fix:**
  - Add `tabindex="-1"` to `#title` and `.hero`. The CSS already sets `outline:none` on them at `styles.css:73-74`.
  - Keep one persistent visually-hidden live region outside `#ui`. On each screen change, write "Chapter 2 · Trial Room. Question 9: Tap the outfit…" into it.
  - Remove `aria-live` from `.sheet`. Re-announcing the entire sheet would be far too verbose anyway.

### [P1] Screens auto-advance on selection, which is a change of context on input for keyboard and screen-reader users
- **Where:** single-select cards and chips screens: S01, S04, S05, S06A/B, S07B, S08A, S09, S15b, S16a, M-flow. WCAG 3.2.2 On Input, 2.2.1.
- **Steps:** Tab to "Not at the moment" (S05) and press Enter.
- **Expected vs actual:** The user should be able to review the choice and confirm it. Instead the screen moves on 380 ms to 1100 ms later, focus is dropped to `<body>`, and nothing is announced. The user cannot hear what they picked, and cannot change their mind without finding "Back". The kb log shows `auto-advanced to …` on 9 screens.
- **Cause:** `app.ts:52-55` (`autoAdvanceFor`), `app.ts:117`, and `fields.ts:54` (`ctx.autoAdvance(acted ? 1100 : 380)`).
- **Fix:** Turn off auto-advance when the choice was made with the keyboard (`event.detail === 0` on click) or when `prefers-reduced-motion` is set. Better still, always show a Continue button and keep auto-advance only for pointer taps.

### [P1] Primary, WhatsApp and selected-state colours fail contrast
- **Where:** global buttons and selection states. WCAG 1.4.3 Contrast (Minimum), 1.4.11 Non-text Contrast.
- **Evidence** (all failures are below 4.5:1 for 16-17px text):

| Element | Colours | Ratio |
|---|---|---|
| `.btn.primary` text: Continue, Build my twin, Claim my code, Bonus round | white on `#ff5c8a` → `#ff7a6b` | **2.94 → 2.55 : 1** |
| `.btn.wa`: Share / Invite on WhatsApp | white on `#1fae5b` | **2.89 : 1** |
| `.eyebrow`: "2-MINUTE GAME · 100% ANONYMOUS", 12px | `#ff5c8a` on white | **2.94 : 1** |
| `.seg-b.on`: selected "Must have" or "Only if reviews are great" | `#ff5c8a` on white | **2.94 : 1** |
| `.bubble.popped` | white on `#ff5c8a` | **2.94 : 1** |
| `.slot` placeholder numbers "1 2 3" | `#c9bcd6` on white | **1.80 : 1** |
| `.hero.reveal` persona name, 32px (large-text threshold is 3:1) | rose end | 2.94 (fails), violet end 3.52 |

  - Screenshots: `kb/00.png` (CTA, eyebrow), `kb/19_focus.png` (selected seg), `misc/rm_cheer.png` (popped bubble, slots).
- **Cause:**
  - Tokens: `styles.css:7` (`--rose`), `:13` (`--wa`).
  - Rules: `:72` (eyebrow), `:91` (btn.primary), `:94` (btn.wa), `:146` (slot), `:150` (bubble.popped), `:165` (seg-b.on), `:75` (hero.reveal).
- **Fix:**
  - Add a darker "rose-ink" around `#d81b60` (about 4.9:1 on white) for rose text, and for white-on-rose surfaces, or darken the gradient to `#e0336b` → `#d9443a`.
  - Use `#128a47` or darker for the WhatsApp green (about 4.6:1).
  - Give the slot numbers `--ink-2`.

### [P1] The focus indicator itself fails 3:1, and on text inputs the outline is removed entirely
- **Where:** all controls; city, text, contact inputs; current rating block. WCAG 1.4.11, 2.4.7 Focus Visible.
- **Evidence:**
  - The `:focus-visible` outline is lilac `#b9a6ff`: **2.11:1** against white and **1.39:1** against the rose CTA (`kb/02_focus.png`, `misc/focus_chip.png`).
  - On `.input` the computed style is `outline=none/3px` (kb log, S03 city). Focus is shown only by the border turning lilac (2.11:1), which is the same colour step as hover (`misc/focus_cityinput.png`).
  - The current rating block shows the rose "current" outline instead of the focus ring, so focus and "current" look identical (`misc/focus_block.png`).
- **Cause:**
  - `styles.css:26`: outline colour.
  - `styles.css:178`: `.input { outline: none }` has the same specificity as `:focus-visible` but comes later, so it wins.
  - `styles.css:157`: `.block.cur { outline: 3px solid var(--rose) }` overrides the focus ring.
- **Fix:**
  - Use a two-tone ring: `outline: 3px solid #5b2ea6; box-shadow: 0 0 0 5px #fff`.
  - Delete `outline:none` from `.input`.
  - Show `.block.cur` with `box-shadow` or a border, so `outline` stays free for focus.

### [P1] The info dialog is not keyboard accessible: focus doesn't move in, isn't trapped, Escape does nothing, and it has no name
- **Where:** "About this survey" modal. WCAG 2.1.2, 2.4.3, 4.1.2.
- **Steps:** Tab to (i), press Enter, press Tab several times, press Escape.
- **Expected vs actual:**
  - Focus should move into the dialog. It stays on the (i) button behind the overlay.
  - Tab should cycle inside the dialog. Instead the next 8 Tabs go to the age chips and city input *behind* the scrim (`misc.json → modalTabSeq`).
  - Escape should close it. Escape leaves it open (`modalAfterEsc: true`).
  - The dialog should have an accessible name. `aria-labelledby` and `aria-label` are both null.
  - When closed, focus should return to the (i) button. It lands on whatever was focused behind the dialog.
- **Evidence:** `misc/modal.png`, `misc/misc.json`.
- **Cause:** `app.ts:72-85`.
- **Fix:**
  - Use a native `<dialog>` with `showModal()`. That gives a focus trap, Escape, and inert background.
  - Add `aria-labelledby` pointing at the `<h3>`.
  - Focus "Got it" or the heading on open, and return focus to the (i) button on close.

### [P1] At 200% zoom or in landscape the answer sheet becomes a 1 to 4 line window with a hidden scrollbar; the top bar clips
- **Where:** all screens, especially LEAD, S16b and S17. WCAG 1.4.4 Resize Text, 1.4.10 Reflow.
- **Evidence:**
  - **200% zoom (195x422 CSS px):**
    - The sheet's visible body is **173px**; on LEAD it is **125px**, showing only "Optional. Saved". The phone input and consent checkbox sit entirely below the fold, and nothing shows that the area scrolls.
    - "Claim my code" wraps onto 2 lines.
    - The chapter pill wraps onto 2 lines and pushes the (i) button half off-screen.
    - Screenshots: `misc/zoom200_LEAD.png`, `misc/zoom200_S16b.png`.
  - **Landscape 844x390:**
    - The desktop "framed phone" style (`min-width:600px`) adds 20px margins top and bottom, so the app is 350px tall.
    - The sheet body is 128px; on LEAD it is **80px**. The subtitle is cut mid-line ("stays anonymous" is sliced).
    - Screenshot: `vp/land844x390_LEAD.png`; metrics in `vp/metrics.json`.
- **Cause:**
  - `styles.css:55` (`max-height: 62%`), with the canvas always taking the rest.
  - `styles.css:60-61`: the scrollbar is hidden.
  - `styles.css:29-32`: the frame triggers on width only.
  - `styles.css:44-48`: the top bar doesn't wrap.
- **Fix:**
  - When `(max-height: 500px)` matches or text is large, let the sheet take over: hide or shrink the stage and set the sheet's `max-height: 100%`.
  - Use `(min-width:600px) and (min-height:700px)` for the frame.
  - Show a scroll shadow or fade on `.sheet-body`.
  - Truncate or hide the chapter label below 260px of width.

### [P1] Reduced motion is only half honoured: the canvas still hops, spins, throws confetti, slides backdrops and breathes
- **Where:** Phaser stage. WCAG 2.3.3 (AAA, but promised by the design) and 2.2.2 Pause, Stop, Hide (the motes animate forever and cannot be paused).
- **Steps:** Emulate `prefers-reduced-motion: reduce` and pop a bubble on S12.
- **Expected vs actual:** CSS animations are off (`rm_bubbleAnim: none`, correct) and Performer actions use `calmVersion`. But the 36-particle confetti burst, the 60px hop, the arm wave and the endless floating motes still run. Screenshots differ 700 ms apart with no input (`rm_canvasStillAnimating: true`).
- **Evidence:** `misc/rm_cheer.png` shows confetti and a raised twin with a shrunken shadow under reduced motion.
- **Cause:** `frontend/src/play/game/WorldScene.ts`:
  - `:66-70`: mote emitter
  - `:71-74`: burst
  - `:83`: pointer parallax
  - `:90`: infinite breathing tween
  - `:172-182`: 900 ms backdrop pan plus a double hop
  - `:270-290`: `react()`
  - None of these check `reducedMotion` (which is imported only in `Performer.ts:55`).
  - Also `fields.ts:196`: `scrollIntoView({behavior:'smooth'})`.
- **Fix:** Import `reducedMotion` (better, listen to the `matchMedia` change event) and:
  - skip the motes, burst, breathing and parallax;
  - make `swapBg` instant;
  - make `react()` a no-op or a fade;
  - use `behavior:'auto'` for the scroll.

### [P1] The canvas renders in nearest-neighbour "pixel-art" mode, so the backdrop and twin are visibly jagged on phones
- **Where:** stage at DPR > 1 (every phone). Premium polish.
- **Evidence:**
  - The canvas has inline `image-rendering: pixelated`.
  - Canvas is 975x2110 for 390x844 at DPR 3, because DPR is capped at 2.5, so it is upscaled 1.2x with nearest-neighbour.
  - The mirror arc and track lines show stair-stepping, and the twin's outline aliases. The 200% zoom shots show strongly pixelated faces.
  - Screenshots: `misc/crop_S09_canvas.png` (best example), `misc/zoom200_LEAD.png`.
- **Cause:**
  - `frontend/src/play/main.ts:26`: `scale.zoom: 1/DPR`. Phaser's `Config.js:401` defaults `pixelArt` to `zoom !== 1`, which forces `antialias=false` and `setCrisp(canvas)`. The `render.antialias: true` on `main.ts:27` is then overridden.
  - Backdrop textures are also painted at `BG_RES = min(1, 0.6*DPR)` (`WorldScene.ts:15`).
- **Fix:** Set `render: { pixelArt: false, antialias: true, antialiasGL: true }` explicitly, and consider `roundPixels:false`.

### [P1] Rating, price, contact-type and "None of these" toggles expose no selected state, and the price buttons are ambiguous
- **Where:** S13 rating, S16b price, LEAD WhatsApp/Email toggle, S12 "None of these". WCAG 4.1.2 Name, Role, Value; 1.3.1; 2.4.6.
- **Evidence:** accessibility tree, `kb/14.ax.json` and `kb/19.ax.json`:
  ```
  button "Not see-through"          (block: no rated/not-rated state; the ★/♥/– mark is hidden by aria-label)
  button "Must have" / "Nice to have" / "Don’t care"   (no pressed/checked)
  button "Yes" / "Only if reviews are great" / "No"  x3 (no pressed; no link to "Squat-proof leggings ₹1,500–2,500")
  button "WhatsApp" / "Email"        (no pressed)
  button "None of these"             (no pressed)
  ```
  A screen-reader user hears "Yes, button" three times and cannot tell which product it belongs to, or what is already chosen.
- **Cause:**
  - `fields.ts:155`: block `aria-label` only.
  - `fields.ts:162-163`: rating seg-b.
  - `fields.ts:183`: price seg-b.
  - `fields.ts:142`: none chip.
  - `app.ts:245-247`: lead seg.
- **Fix:**
  - Make each seg a `role="radiogroup"` with an `aria-labelledby` pointing at the item or product name, and give the buttons `role="radio"` plus `aria-checked`.
  - Name each block like `aria-label="Not see-through: Must have"`, or `"…: not rated"`.
  - Add `aria-pressed` to "None of these" and to the WhatsApp/Email toggle.

### [P2] Radio and checkbox groups have no accessible name, and radios don't follow the arrow-key pattern
- **Where:** all cards, chips and swatch groups. WCAG 1.3.1, 4.1.2.
- **Evidence:**
  - `misc.json → radiogroups: [{role:"radiogroup", label:null}]`.
  - On S02 the tree is a flat list of 10 radios (5 skin tones plus 5 hairstyles) with no "Skin tone" or "Hair" grouping (`kb/02.ax.json`).
  - ArrowRight on a radio does nothing (`arrowInRadiogroup` stayed on "Under 18"). Every radio is a separate Tab stop, which is why S17 takes 16+ Tabs.
- **Cause:** `fields.ts:67`, `:86`, `:96`, `:106`: groups are created without `aria-labelledby`. The `.f-label` div has no id (`fields.ts:62`).
- **Fix:**
  - Give `.f-label` an id and reference it with `aria-labelledby`. Where there is no visible label (S02 skin), add a visible or hidden label.
  - Use roving tabindex with arrow keys for `role=radiogroup`.

### [P2] City autocomplete is not a combobox: arrow keys don't reach suggestions and no result count is announced
- **Where:** S03 / M1 city. WCAG 4.1.2, 4.1.3.
- **Steps:** Type "Pun", then press ArrowDown.
- **Expected vs actual:** ArrowDown should move into the list. Focus stays in the input (kb log). The user must Tab blindly. After choosing "Pune", focus goes to `<body>`.
  - The `role="listbox"` contains `<button role="option">` elements, and the input has no `aria-controls`, `aria-expanded` or `aria-activedescendant`.
  - Nothing announces "5 suggestions".
- **Evidence:** `kb/log.txt` (S03), `misc/city_suggest.png`.
- **Cause:** `fields.ts:186-197`.
- **Fix:** Implement the ARIA 1.2 combobox pattern:
  - `role=combobox` with `aria-expanded`, `aria-controls` and `aria-autocomplete=list`;
  - ArrowUp and ArrowDown move `aria-activedescendant`; Enter selects; Escape closes;
  - a polite "N cities found" status;
  - after selection, keep focus in the input.

### [P2] Ignores the user's browser font-size preference (root is fixed at 15px)
- **Where:** global. WCAG 1.4.4 (zoom still works; text-only scaling doesn't).
- **Evidence:** With Chrome's default font size set to 32px, html stays 15px, titles 24px and chips 14px (`misc.json → fontPref32`, `misc/fontpref32_S03.png` looks unchanged).
- **Cause:** `styles.css:22` (`font-size: 15px`) plus px sizes everywhere.
- **Fix:** Use `html { font-size: 93.75% }` and rem units. This also requires the layout work in the 200% zoom/landscape issue above.

### [P2] Lead form: generic input name, error not tied to the field, consent error doesn't move focus
- **Where:** LEAD. WCAG 3.3.1, 3.3.2, 1.3.1.
- **Evidence:**
  - The tree shows `textbox "Contact"` whether WhatsApp or Email is selected (`kb/26.ax.json`). The placeholder is the only hint of the format.
  - On error the input gets no `aria-invalid` or `aria-describedby`. The `role=alert` paragraph is good.
  - For the missing-consent error, focus stays on "Claim my code" instead of moving to the checkbox.
- **Cause:** `app.ts:237`, `243`, `252-254`.
- **Fix:**
  - Use a visible `<label>` that switches between "WhatsApp number" and "Email".
  - Set `aria-invalid="true"` and `aria-describedby="lead-err"` on error.
  - Call `consent.focus()` on the consent error.

### [P2] Disabled Continue gives no reason and drops out of the Tab order
- **Where:** all required screens. WCAG 3.3.2, 4.1.2.
- **Evidence:**
  - Tab order on S03 runs Back → About → 7 chips → city → **BODY**. Continue is skipped (`sana_tabseq.js` output).
  - It renders at 40% opacity with no message such as "Pick your age to continue" (`misc/city_suggest.png`).
- **Cause:** `app.ts:139-142` and `styles.css:90`.
- **Fix:** Use `aria-disabled="true"` so the button stays focusable. Point it at an `aria-describedby` hint listing what is missing, or validate on click and announce.

### [P2] No `<h1>` on question screens, and the progress dots are hidden from assistive tech without a text equivalent
- **Where:** all question screens. WCAG 1.3.1, 2.4.6.
- **Evidence:**
  - Question titles are `heading L2` and the page has no L1 (`kb/01.ax.json`). Only intro and payoff use `<h1>`.
  - The dots are `aria-hidden`. "Chapter 2 · Trial Room" is a bare `StaticText`, with no "question 9 of 22" or "chapter 2 of 4".
- **Cause:** `app.ts:98`, `66-67`.
- **Fix:**
  - Make the screen title the `<h1>`, or add a visually hidden h1 "Movement Twin".
  - Render progress as `<p class="sr-only">Chapter 2 of 4: Trial Room</p>` or `role="progressbar"` with `aria-valuetext`.

### [P2] Bubble mini-game: noisy and duplicated reading order; tilted text stays tilted in reduced motion
- **Where:** S12.
- **Evidence:**
  - The tree reads `StaticText "1" "2" "3"` before the options (`kb/11.ax.json`).
  - A popped option appears twice: as "Undo Hard to find size/fit" in the tray, and as the pressed bubble.
  - Bubbles keep their `rotate(var(--r))` skew under reduced motion (`misc/rm_cheer.png`).
  - The tray `aria-live` is recreated on each render, so it never announces anything.
- **Cause:** `fields.ts:123-130` and `:133`; `styles.css:149`.
- **Fix:**
  - Give the empty slots `aria-hidden`.
  - Announce "2 of 3 picked" through the global live region.
  - Remove the rotation under reduced motion.

### [P2] Open Graph / Twitter tags are incomplete, so the WhatsApp share preview has no image
- **Where:** `frontend/index.html:6-10` (share link).
- **Evidence:**
  - The head has only `og:title`, `og:description`, a data-URI SVG favicon and `theme-color #2a1b3d`.
  - Missing: `og:image` (1200x630), `og:url`, `og:type`, `og:site_name`, `twitter:card`, `apple-touch-icon`, and a web manifest.
  - WhatsApp, Instagram and X will show a text-only card, and iOS home-screen and WhatsApp ignore SVG data-URI icons.
  - `theme-color` is the dark ink colour, while the page top is pastel lilac or pink, so the mobile browser chrome clashes.
  - `og:title` contains an emoji, which some crawlers render as tofu.
  - No `<link rel=canonical>`, so `?ref=` share URLs may be indexed separately.
- **Fix:**
  - Add a branded `og:image` and `twitter:card=summary_large_image`.
  - Add PNG icons at 180 and 512 plus a manifest.
  - Set `theme-color` to `#f6e9f2`.
  - Add a canonical pointing at `/servey-play/`.
  - The game is correctly *not* `noindex`. The admin page already has `noindex,nofollow`, which is correct.

### [P3] No `color-scheme` declared
- **Where:** global.
- **Evidence:** In dark mode the page stays light (`misc/dark_S03.png`), which is fine as a design choice. But `getComputedStyle(html).colorScheme` is `normal`, so Android Chrome or Samsung "auto dark" may invert it.
- **Fix:** Add `<meta name="color-scheme" content="light">` and `:root{color-scheme:light}`.

### [P3] Scrolled content slides under the grab handle with no fade
- **Where:** sheet on long screens.
- **Evidence:** `kb/19_focus.png`: the "Wire-free supportive sports bra" title is cut right at the handle.
- **Cause:** `styles.css:59-60`.
- **Fix:** Add a top mask or gradient on `.sheet-body`, or a sticky header.

### [P3] Static page title and a weak share-card alt text
- **Where:** `<title>` and the payoff card. WCAG 2.4.2 (passes), 1.1.1.
- **Evidence:**
  - The title is always "Movement Twin".
  - The card's `alt` is "The Everyday Athleisure Pro share card". It doesn't describe the tagline, city, colour or "Defeated" chips printed on the image.
  - The avatar is `aria-hidden` and "She changes as you tap" has no text equivalent. Selections are textual, so this is acceptable, but a short "Your twin now has: messy bun, wheatish skin" status would add delight.
- **Cause:** `app.ts:174`, `index.html:11`.
- **Fix:** Set `document.title = \`${s.title} · Movement Twin\`` per screen, and write a descriptive alt for the card.

---

## What works well
- **Whole survey completable by keyboard:** all 28 screens, every field type, no keyboard trap (`kb/log.txt`). Native `<button>` elements are used throughout, so Enter and Space work everywhere.
- **Choice controls:** cards, chips, tiles and swatches correctly use `role=radio`/`checkbox` with `aria-checked`. Swatches have proper `aria-label`s, and bubbles use `aria-pressed`. Decorative SVG icons are `aria-hidden`, and the Phaser stage is correctly `aria-hidden`.
- **Lead form basics:** `role=alert` error region (pre-rendered, empty), a real `<label for>` on the consent checkbox, correct `autocomplete`/`inputmode`, and specific, friendly error messages.
- **CSS reduced motion:** the `prefers-reduced-motion` rule kills every CSS animation and transition, and Performer actions switch to `calmVersion`.
- **Layout stability and fonts:** cold-load CLS is **0.008**. Fonts are self-hosted with `font-display: swap` and there's no visible flash (`misc/load_*.png`). No horizontal overflow at any tested viewport, including 320px. Text-spacing override (1.4.12) causes no clipping.
- **Mobile basics:** `lang="en"`, a correct viewport with `viewport-fit=cover`, and safe-area insets on the top bar, sheet footer and modal. Touch targets are at least 40px, and Back uses `visibility:hidden` plus `tabindex=-1` when unavailable.
- **Visual design:** cohesive and appealing at 360 to 1440px. The framed-phone presentation on desktop and tablet looks premium.
