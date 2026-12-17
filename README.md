# Movement Twin — gamified consumer research

A 3-minute, mobile-first game that is really a structured survey. Respondents build a "Movement Twin", answer ~30
questions through game mechanics, and get a shareable persona card. Every answer lands in PostgreSQL as clean,
validated research data, analysed in a private dashboard.

> **Stealth rule:** the public game never names the brand. It says "a new women-first activewear label".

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

A new screen also needs a scene: add its id to `STEPS` in `frontend/src/play/twin/story.ts` (where the camera is, what she says in
English and Hinglish, how it is answered). Option labels come from the survey file; their Hinglish is in `frontend/src/play/i18n/hinglish.json`.
Never give two options of one question the same Hinglish text.

## 7. The game (`frontend/src/play/twin/`)

Every person and place is drawn in code, so there is nothing to license and nothing to download. The only picture files are the
link preview and the icon in `frontend/src/play/share/`; redraw them if the characters change.

Two canvases sit on top of each other: the place (big pixels) and the people (sharper). Slow painting is done in small pieces while she
talks (`soon`, `prepare`), and a moving floor repaints only its new edge (`groundOf`), so keep new art on those paths. The loading
screen is an outline of the game in `frontend/index.html`, so it shows before the code has downloaded.

| File | What it does |
|---|---|
| `story.ts` | the whole game, one short scene per survey screen |
| `talk.ts`, `game.css` | her speech bubble, every kind of answer, and the layout for phone, tablet and desktop |
| `stage.ts` | the camera (close-up, side-on run, behind her) and everything that moves |
| `girl.ts`, `front.ts`, `back.ts`, `face.ts` | the people: outfits, hair, poses and faces. `raster.ts` and `sprites.ts` turn them into pixel art, re-tone them for skin and colours, and sharpen them |
| `cheer.ts` | what she says between questions: praise, "Did you know?" facts (each one checked against a source) and the halfway cheer. Praise is the same whatever the answer, and a fact comes only after the question it could influence |
| `park.ts`, `places.ts`, `chase.ts` | park, trial room, gym, street, sunset track, and the view down the path |
| `card.ts` | the 1080×1920 story card |

Under-18s are not asked the body questions (S12b/S12c) and are not offered the contact form.

To try it without saving anything: `VITE_OFFLINE=1 npm run dev` (a "TEST MODE" label is shown).

## 8. Launch checklist

- [ ] Production `.env`, SMTP working, at least two admins added
- [ ] Soft launch to 50–100 people; compare Q12–13 coverage split, Q21–23 price acceptance and Q15 top pain points
      against a 30–50 person plain-form control group before paid distribution (spec §3)
- [ ] Check dashboard drop-off by screen after the soft launch; fix any screen that loses more than ~5%
- [ ] Privacy notice / terms link added to the info sheet

## 9. Not built yet

- **Nightly PDF email** of the dashboard (the design shows one); today it's the PDF button
