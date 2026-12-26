# Movement Twin — gamified consumer research

A 3-minute, mobile-first game that is really a structured survey. Respondents build a "Movement Twin", answer ~30
questions through game mechanics, and get a shareable persona card. Every answer lands in PostgreSQL as clean,
validated research data, analysed in a private dashboard.

> **Stealth rule:** the public game never announces the brand. It says "a new women-first activewear label"; the only hint is a faint outlined "She rox" behind the figure (see section 7).

```
compose.yaml  Docker: PostgreSQL + the app (see section 5)
frontend/   the public game (/servey-play/) + the private dashboard (/servey-play/admin/) — one Vite + TypeScript project
backend/    FastAPI + PostgreSQL: API, survey definition, validation, auth, analytics, migrations, tests
qa/         reports from the first testing round (they describe the earlier version of the game)
```

---

## 1. Routes

Everything lives under one base path, **`/servey-play`** (`BASE_PATH` in `backend/.env`; the frontend build uses the same value), so a
single nginx location serves the whole app.

| URL | Who | What |
|---|---|---|
| `/servey-play` | — | redirects to `/servey-play/` |
| `/servey-play/` | **public** | the game. `?ref=CODE` and `?utm_*` are captured automatically |
| `/servey-play/admin/` | **private** | dashboard. Sign-in by emailed 6-digit code; only the exact addresses in `ADMIN_EMAILS` (backend/.env). Not indexed |
| `/servey-play/api/v1/*` | game | link opens, sessions, autosave, completion, waitlist leads (rate-limited) |
| `/servey-play/admin/api/*` | dashboard | every call requires the admin session cookie (`401` otherwise) |
| `/servey-play/assets/*` | public | built JS/CSS/fonts and the two pictures (tab icon, share preview) |
| `/servey-play/healthz` | — | `{"ok": true}` for monitoring |

## 2. The pipeline, end to end

The full walk-through (every step, the dashboard's numbers, referrals, exports, outcomes) is in **[PIPELINE.md](PIPELINE.md)**.

```
 Respondent's phone                         Server (FastAPI)                       PostgreSQL
 ───────────────────                        ────────────────                       ──────────
 /servey-play/ loads ──────────────────────► POST /api/v1/open ───────────────────► link_opens (1 per device per day)
 first move past S00 ──────────────────────► POST /api/v1/sessions ──────────────► responses (attempt #, device hash,
   (answers saved to localStorage first)      · device token → attempt number         ref/utm, share code)
                                              · replays tagged is_sandbox_replay
 every screen ── autosave (debounced) ─────► PUT  /sessions/{id}/progress ───────► answers, path, time per screen
 "Reveal my twin" ─────────────────────────► POST /sessions/{id}/complete ───────► validated answers + persona +
                                              · recompute the route from answers     quality flags + pass number
                                              · drop answers not on that route
                                              · validate every value vs survey file
                                              · persona rules, speeder / attention /
                                                straight-line / contradiction flags
 optional contact ─────────────────────────► POST /api/v1/leads ────────────────► waitlist_leads (NOT linked to
                                                                                     the response → answers stay anonymous)
 /servey-play/admin/ (signed in) ◄────────  /admin/api/report|crosstab|rows|export.xlsx|export.csv|leads|access
```

* **One source of truth:** `backend/survey/survey.v1.json` holds every screen, question, option, branch,
  persona rule and quality rule. The game renders from it; the server validates against it; the dashboard
  labels charts from it. Change wording or options there, nowhere else.
* **Offline-tolerant:** the game never waits on the network. Answers are kept on the device and synced with
  retries, so a weak connection doesn't lose a response.
* **Server is authoritative:** the browser's persona and route are only for display; the server recomputes both.

## 3. Research-integrity guardrails (from the spec)

| Risk | What the build does |
|---|---|
| "Winning" bias | No points, XP, levels, coins or timers. Chapters are navigation only |
| Persona fishing / retakes | Only attempt #1 per device enters the dataset; replays are stored but tagged `is_sandbox_replay` |
| Dress-up fantasy bias | "Dress real-life you" prompt; Free Wardrobe Mode only after the answers are locked, never saved as answers |
| Price distortion | "Honest reality" screens: calm visuals, actual past spend (Q20) asked before willingness to pay (Q21–23) |
| Speeders / bots | Silent flags: attention check (S15b "tap Mango"), speeder (`<40 s` women, `<15 s` male allies), straight-lining, contradictions. Never kick users out |
| Sensitive data | Body-comfort answers (S12b/S12c) are optional, marked private, and never printed on the share card |
| Privacy | No name/phone needed. Contact details live in a separate table, admin-only, with marketing consent |
| Shared phones / CGNAT | Same IP+browser with a different device token is only *flagged* `possible_duplicate`, not excluded (Indian mobile IPs are shared) |

The dashboard's default **Clean** view = attempt #1, not a replay, passed the attention check, not a speeder.

## 4. Run it locally

Prereqs: Python 3.12, Node 20+, PostgreSQL 15+.

```bash
# backend
cd backend
python -m venv .venv && .venv/Scripts/activate        # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                                  # set DATABASE_URL (+ secrets)
alembic upgrade head                                  # create tables
python -m app.cli add-admin someone@company.in --role admin   # must also be listed in ADMIN_EMAILS
python -m app.cli seed-demo 300                       # optional fake data for the dashboard (dev only)
python -m app.cli purge-demo                          # remove that fake data (and ?utm_source=qa test runs) before launch
uvicorn app.main:app --reload --port 8000

# frontend (second terminal)
cd frontend
npm install
npm run dev            # http://localhost:5180/servey-play/  and  /servey-play/admin/  (API is proxied to :8000)
```

In dev, sign-in codes are printed in the backend console (no SMTP needed). Tests: `cd backend && pytest`.

## 5. Deploy (pm2 + Docker PostgreSQL, behind your nginx)

Same pattern as the other services on the server:
- **PostgreSQL** runs in Docker (`compose.yaml`, service `db`), reachable only on `127.0.0.1:5433`. Data lives in the volume `sherox-servey_pgdata`.
- **The app** (game + dashboard + API) runs under **pm2** as process `sherox-servey` (`backend/deploy/ecosystem.config.cjs`):
  uvicorn from `backend/.venv` on `127.0.0.1:8020`, serving the built frontend from `frontend/dist`.
- Your host nginx proxies `/servey-play/` to it (`backend/deploy/nginx-servey-play.conf`).

Needs on the server: `git`, `python3` + `python3-venv`, Node 20.19+ (or 22.12+), `pm2`, Docker.

**First time** (in the cloned folder, e.g. `/opt/arrakis/sherox-servey`)
1. `cp backend/.env.example backend/.env` and fill it in:
   - `ENV=prod`
   - `POSTGRES_PASSWORD` (letters and digits: `python3 -c "import secrets; print(secrets.token_hex(24))"`)
   - `JWT_SECRET`, `DEVICE_SALT` (each: `python3 -c "import secrets; print(secrets.token_urlsafe(48))"`)
   - `PUBLIC_BASE_URL=https://your-domain/servey-play`, `CORS_ORIGINS=https://your-domain`
   - `SMTP_*` (GoDaddy: `smtpout.secureserver.net`, port `465`) and `ADMIN_EMAILS`
   - leave `DATABASE_URL` commented out (built from `POSTGRES_*` + `DB_PORT`)
   - `APP_PORT` / `DB_PORT` only if 8020 / 5433 are taken (`ss -ltnp | grep 8020`); change the nginx snippet to match
2. `bash backend/deploy/deploy.sh`: pulls, starts the db container, creates the venv, installs, migrates, builds the frontend,
   starts/reloads the pm2 process and waits for `/servey-play/healthz`
3. `pm2 save` is done by the script; make sure pm2 itself starts on boot (you already have this if your other pm2 apps survive a reboot)
4. Add each admin once (each must be in `ADMIN_EMAILS`):
   `cd backend && .venv/bin/python -m app.cli add-admin name@company.in --role admin`
5. Include `backend/deploy/nginx-servey-play.conf` in your HTTPS `server {}` block, then `sudo nginx -t && sudo systemctl reload nginx`
6. Open `https://your-domain/servey-play/` and `https://your-domain/servey-play/admin/`

**Every update:** `git push` from your machine, then on the server `bash backend/deploy/deploy.sh`.

**Day to day** (your user is not in the `docker` group on purpose: that group is root-equivalent, so docker commands use `sudo`)

| Task | Command |
|---|---|
| Status | `pm2 status sherox-servey` |
| Logs (sign-in emails are logged here) | `pm2 logs sherox-servey` |
| Restart | `pm2 restart sherox-servey` |
| Database container | `sudo docker compose ps` |
| Back up the database | `sudo docker compose exec -T db pg_dump -U sherox sherox_survey > backup-$(date +%F).sql` |
| Restore a backup | `sudo docker compose exec -T db psql -U sherox sherox_survey < backup.sql` |
| SQL shell | `sudo docker compose exec db psql -U sherox sherox_survey` |

`docker compose down` keeps the data; **`docker compose down -v` deletes it**.
The session cookie is `Secure` in prod, so the dashboard needs HTTPS. Never run `seed-demo` on the server (it refuses in prod).
Back up daily (a cron line with the backup command above is enough). API docs (`/docs`) are off in prod.

> Rate limits are in-process (per worker). If you run more than one server, move them to nginx or Redis.
> Alternatives kept in the repo but not used: the all-Docker app (`backend/deploy/Dockerfile`, `compose.yaml` profile `docker-app`)
> and a systemd unit (`backend/deploy/movement-twin.service`).

## 6. Changing the survey

Edit `backend/survey/survey.v1.json`. Then run `pytest` (it checks every branch points to a real screen and that
300 random play-throughs validate). **After launch, don't change the meaning of existing options:** copy to
`survey.v2.json`, bump `version`, and point `SURVEY_FILE` at it. Every response stores the version it was answered on.

A new screen also needs its pages: add its id to `STEPS` in `frontend/src/play/twin/story.ts` (what it asks in English and
Hinglish, and how it is answered) and to `AT` in the same file (which chapter colour it wears). Option labels come from the survey
file; their Hinglish is in `frontend/src/play/i18n/hinglish.json`. Never give two options of one question the same Hinglish text.

## 7. The game (`frontend/src/play/twin/`)

The game is one dark studio. Every question is a page: the question in tight condensed capitals, the twin as a 3D figure on a
turntable, and the answers on a glass tray at the bottom (beside her on a wide screen). One accent colour, blush pink `#F2A6BC`,
marks the next step and nothing else. There is no typing-out of sentences and nothing to wait for.

**Short or detailed.** Right after "Choose your player", every woman picks **Quick** (about 1 minute) or **Detailed** (about
3 minutes); the answer is saved as `q0_length`. The choice lives in `survey.v1.json` (screen `S01b` and the `next` rules that
test `q0_length`), so the game and the server skip exactly the same screens. Quick asks: twin (skin, hair), age and city, how
often she moves, outfit, coverage, colours, pet peeves, must-haves, the attention check, the four prices and meet-ups. It skips
city type, activities and venue (or barriers), what shapes coverage, the body-comfort pages, wearing it outside and sizing, who
pays, where she shops, trust and brands. Quick plays have their own "too fast" limit (`quality.speederStage1Seconds.women_short`).
The male ally quest is already one minute and has no choice.

**Shopping, not a form.** On every question page she walks down a shop aisle pushing a wire trolley, both hands on the
handle, while shelves of boxes and rails of clothes drift past behind her. Each answer picked comes off the shelf she is passing
and lands in the trolley as a small parcel, with a coin sound and a pill that grows under the phone's notch ("Added · 4"). The
cart button opens the list of everything picked so far (body-comfort answers show only as "Private"); the other button turns
her round for a look from behind, and the shop waits while she does. With reduced motion she stands still at the trolley.
She looks about as she walks, glances at the shelf and then down at the trolley when something is picked, and the camera
eases in a touch for each pick. On the three pages that change her looks (skin, hair, clothes) she stops and turns to you.
Pages with more than one figure (the title, the friends) keep the plain studio turntable.

**Missions.** Each part of the shop is a mission with a goal, and every question is a stop on it: *Build your twin*, *Find her move*,
*Style the fit*, *Price check*, *Find your crew* (the ally quest has four of its own, and the bonus round is a bonus mission). A mission
opens with a short card that shows the route and moves on by itself, a tracker over the scene names the goal of the current stop
("Pack her routine"), a paper swing tag comes down the aisle to mark where the pick will come from, and finishing the last stop brings a
"Mission complete" stamp. Tapping the tracker lists all missions. Missions only group the screens: the order is still the survey
file's, a goal names the task and never an answer, price and private pages get no marker, and there is still no score, level or
clock. The time spent on mission cards and stamps is not counted as time on a question. The table is `QUESTS` / `STOP` in `story.ts`.

**Two characters.** She is "Sports_Female_02"; the men's side quest has a man of its own, "Sports_Male_01" from the same library
(`he.glb`, fetched only when he is needed). He arrives with nothing on but trunks, so `model3d.ts` paints his tee, joggers and
trainers by where each part of his body is. Loose clothes (her oversized tee on the athleisure look, his joggers) are cut from the
body's own shape and pushed off the skin, so they move with the figure.

**Moves and feelings.** `MOVES` in `model3d.ts` holds what she can do: dance, yoga tree, run, squat, press, star jumps, stretch,
forehand, cheer, shrug, think, hand on heart, phone, namaste. Ticking an activity plays its move; `FEEL` in `cheer.ts` gives every
answer of a question a move and a floating emoji, all equally glad, so none reads as the right answer. Price and private pages get none.
Her face smiles and blinks.

**How she gets there.** After Start, `intro.ts` plays a short film: her phone buzzes, she drives across a map, she arrives. It can be
skipped, is skipped for reduced motion, and no time in it counts as time on a question.

**The opening film** is `film.ts`, shown by `intro.ts`: an Indian bazaar in the morning, her on a bench reading a message, the walk to her
car, her at the wheel, the drive with a small map in the corner, and in at the shop's doors. `bazaar.ts` builds the street (painted concrete
fronts, open shops with made-up Hindi and English names, balconies, wires, black and yellow kerbs). `traffic.ts` builds the vehicles: her pink
Thar-style 4x4, right-hand drive, and Scorpio, Harrier and Safari style SUVs, a hatchback, auto rickshaws and red city buses. Traffic keeps left.
Paving, bench, shutters, chairs and daylight are Poly Haven (CC0), in `street/`. It has its own renderer, freed when the film ends. The look is
natural: no neon, no sunset palette, no game-style markers. **Vehicles are drawn in code, carry no maker's badge, and must not be swapped for
models ripped from games.**

**Movement is recorded, not invented.** Standing, walking, running, waving, talking, sitting, getting up, reading a phone, dancing,
cheering, clapping, stretching, shrugging and thinking are motion-capture recordings of real people from the same Rocketbox library
(`model/moves.bin`, played by `motion.ts`), with separate recordings for him and her. He has a broader frame, a shoulder-led walk, a wider stance and elbows carried out (`manly()`), and often pushes the trolley one-handed. `settle()` in `model3d.ts` blends them, keeps the
lower foot on the floor and puts the hands on the trolley or the wheel; `step()` turns the legs by distance covered, so feet do not
slide. Moves nobody recorded (yoga tree, squat, press, star jumps, forehand, namaste, hand on heart, his flex, tap and salute) are still
worked out in `MOVES`. When a page turns she says the line (`speak` in `ui.ts`, `talk` on the stage). Another shopper passes now and then.

**Rounds.** Each question's tray is headed with the kind of round it is (This or that, Mix and match, Top picks, Try it on, One tap),
options are dealt in, and a pick-several round counts what is in. Price and private pages keep the plain tray. The questions, their
order and their answers are untouched.

**City postcards.** After the city question a postcard of that city comes up (`postcard` in `ui.ts`; eight cities have their own
skyline and line in `TOWNS`, any other town gets a plain one). Its time is not counted either.

**Her one-liners.** After many answers she says a short, funny line in a speech bubble and acts it out (a wave, a rattle of the
trolley, a puff of lights, a look): "Bargaining is cardio.", "Gym or brunch? Yes." Every answer of such a question has a line in the
same friendly tone, so none reads as the right one, and the line only appears once the answer is in. There are none on price,
private or tender questions, or on brands. With several picks she answers the last. The lines are `QUIPS` in `cheer.ts`.

**It plays like a game, without scores.** Her arms are worked out each frame so both hands close round the trolley's handle.
What she picks is a real thing (a carrier bag, a shoe box, a bottle, a folded top) that tumbles off the shelf into the basket
with a ring of light and a few sparks. Pointing at an answer hangs a preview of it over the trolley. Each new part of the shop
arrives as a lit gateway with its name on a tall banner, and she picks up her pace to it. The scene answers a tap: she waves
(one hand stays on the trolley), a shelf jumps, the trolley rattles and opens its list. A one-time hint says so. Still no
points, levels or timers.

**A real shop.** `shop.ts`: oak floor, plaster walls, brass rails, warm lamps, and six bays that drift past: trainers on oak shelves, rails
of tees and trousers, dressed forms beside folded tops and bags. The garments, trainers and forms are cut from the figures themselves
(`stock()` in `model3d.ts`), so they have real folds, laces and seams. The colour comes from the clothes (`RANGE`), and page controls carry
one rose-to-peach sweep. Price pages stay calm and plain, and WhatsApp / email / cash hover themes still take over when they apply.

**Kept light.** The aisle is a handful of merged meshes, nothing blurs behind the 3D picture, colour themes switch without
repainting the page each frame, and a phone that cannot keep up is given fewer pixels rather than dropped frames. Nothing here is a score.

**Everything answers the pointer.** Pages do not slide: the headline, the tray and each answer morph into the next page's (the
browser's view transitions; older browsers simply swap). Pointing at an answer makes a quiet tick and she leans towards it.
Things with a colour of their own light the room in it: WhatsApp green, mail red, Instagram pink, and the same cash green on
every price tag (all tags get the identical treatment, so nothing nudges one price). Sounds are made in the browser (no audio
files) and stay off until the player taps the speaker, as before. On a keyboard: 1 to 9 pick an answer, Enter moves on, the
arrow keys turn her, C opens the cart, R turns her round.

**Devices.** The page keeps clear of the notch, the Dynamic Island and the home bar, and the phone's own bars take the room's
colour. A tablet held upright gets larger type and a centred tray; sideways and on a Mac she stands on the left with the page
beside her. A folding or two-screen device opened like a book puts her on one screen and the page on the other, with nothing
under the hinge (written to the standard, not yet tried on a real foldable).

**The brand.** The label is She Rox and it is for women only, so every figure in the game is a woman (on the ally quest the
figure is the woman he shops for). By the owner's decision (17 Dec 2026) the name is hinted, not announced: "She rox" is the
faint outlined word behind the figure on the title page, the reveal, the story card and the link preview. Nowhere else names it.

The twin is a lifelike 3D woman, not a drawing: the avatar "Sports_Female_02" from Microsoft's Rocketbox library (MIT licence,
free for commercial use; the notice is in `src/play/twin/model/LICENSE.txt`, keep it with the files). `model3d.ts` repaints her
own textures from the answers: skin tone, top and trouser colours, and sleeves painted down the arm. It adds a long tunic and a
hijab where the outfit needs them, and swaps her ponytail for a bun, low knot, braid, bob or loose hair. The model and its four
pictures are about 1 MB, fetched once after the page is up; a phone that cannot draw 3D gets the flat drawing in `figure.ts`.
Limits to know: she has one face and one body shape, her clothes are always a fitted top and cargo-style trousers (recoloured,
not reshaped), and the added hair and hijab are simple shapes.

Chapters (You, Move, Wear, Spend, Crew) change only the light in the room and the big outlined word behind her; the strip at the
top has one piece per chapter and is never a score. Price pages and private pages are the same room with the lights on: pale,
calm, no accent colour. Price answers are equal-sized buttons in the survey file's order.

| File | What it does |
|---|---|
| `story.ts` | the whole game: the pages of every survey screen, the reveal, the pass, the launch-code form, back and resume |
| `ui.ts`, `game.css` | the page (light, words, who is on it), every kind of answer, and the layout for phone, tablet and desktop |
| `model3d.ts` | the 3D twin, the male ally and the women he shops for: bodies, outfits, hair, poses, the studio lighting and turntable |
| `motion.ts`, `model/moves.*` | the recorded movements and how they are blended |
| `shop.ts` | the shop she walks through |
| `film.ts`, `bazaar.ts`, `traffic.ts`, `street/` | the opening film, its Indian street and its vehicles |
| `stage.ts` | loads the 3D twin when needed, takes still pictures of her (outfit picker, story card), falls back to the flat drawing |
| `figure.ts` | the flat drawing used only where 3D is not available |
| `cheer.ts` | praise, "Did you know?" facts (each one checked against a source) and the halfway cheer. Praise is the same whatever the answer, and a fact comes only after the question it could influence |
| `card.ts` | the 1080×1920 story card, lit in the colour of the player's twin |

Font: Archivo (variable width; the condensed cut for headlines), bundled with the build. The dashboard keeps its own two fonts.

Under-18s are not asked the body questions (S12b/S12c) and are not offered the contact form.

To try it without saving anything: `cd frontend && VITE_OFFLINE=1 npm run dev` (a "TEST MODE" label is shown).

## 8. Launch checklist

- [ ] Production `.env`, SMTP working, at least two admins added
- [ ] Soft launch to 50–100 people; compare Q12–13 coverage split, Q21–23 price acceptance and Q15 top pain points
      against a 30–50 person plain-form control group before paid distribution (spec §3)
- [ ] Check dashboard drop-off by screen after the soft launch; fix any screen that loses more than ~5%
- [ ] Privacy notice / terms link added to the info sheet

## 9. Not built yet

- **Nightly PDF email** of the dashboard (the design shows one); today it's the PDF button
