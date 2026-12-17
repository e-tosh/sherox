# Movement Twin — Security Assessment (local dev)

Scope: http://localhost:8000 (backend direct) + http://localhost:5180 (vite proxy), base `/servey-play`.
Tester: authorized, owner's app, local instance only. Admin session minted locally (no email flow used).
Date: 2026-12-12. All test rows carry `utm_source=qa_sec` / device tokens `qa_sec_*`.

Summary: auth is solid (no bypass found). Main issues are a rate-limit identity that trusts a client header, classic CSV/Excel formula injection into exports from unauthenticated free-text, and a few hardening gaps. No P0.

---

### [P1] CSV / Excel formula injection via unauthenticated free-text into admin exports
- Endpoint / component: `GET /servey-play/admin/api/export.csv`, `/export.xlsx`, `/leads.csv` — sink in `backend/app/routers/admin.py` `_csv()` and `_export_rows()`. Source: public, unauthenticated `PUT /api/v1/sessions/{id}/progress` and `/complete` free-text answers (`q28_love`, `q32_honest`, `q3_city`) and `POST /api/v1/leads` `contact_value`.
- Reproduction (exact curl):
  ```bash
  B=http://localhost:8000/servey-play
  SID=$(curl -s -H 'content-type: application/json' \
    -d '{"device_token":"qa_sec_devtoken_123456","utm":{"utm_source":"qa_sec"}}' \
    $B/api/v1/sessions | sed -n 's/.*"session_id":"\([^"]*\)".*/\1/p')
  curl -s -X PUT -H 'content-type: application/json' \
    --data '{"answers":{"q28_love":"=cmd|'"'"'/c calc'"'"'!A1","q32_honest":"+HYPERLINK(\"http://evil\",\"x\")"},"current_screen":"S19"}' \
    $B/api/v1/sessions/$SID/progress
  # admin later: curl -b "sx_admin=<token>" "$B/admin/api/export.csv"  -> opens in Excel
  ```
- Impact: An anonymous internet user plants a formula that executes in the analyst's spreadsheet when an admin opens the export (DDE/`=cmd`, `=HYPERLINK`, `=WEBSERVICE` data exfil). Four named analysts are the victims. Requires the admin to open the file and accept Excel's enable prompt — hence P1 not P0.
- Evidence (response): payload stored verbatim and surfaced via admin API:
  ```
  GET /admin/api/rows?status=started&q=HYPERLINK  ->  total 1
  answers: {"q28_love": "=cmd|'/c calc'!A1", "q32_honest": "+HYPERLINK(\"http://evil\",\"x\")"}
  ```
  `_csv()` (admin.py:372-380) writes each value through `csv.writer` with no neutralization; `_export_rows()` (admin.py:356-369) yields `r.city` and `r.answers.get(k)` directly; `leads_csv()` (admin.py:470-476) writes `r.contact_value` raw.
- Cause file:line + fix: `backend/app/routers/admin.py:372` (`_csv`) and `:356` (`_export_rows`), `:474` (leads). Fix: prefix any cell beginning with `= + - @ TAB CR` with a `'` (or wrap in `"\t"+value`) before writing, for both the CSV and the openpyxl `.append()` paths (export_xlsx builds cells from the same values).

---

### [P2] Rate limiting keyed on a client-supplied header (X-Real-IP) — bypassable against the backend directly
- Endpoint / component: `client_ip()` in `backend/app/security.py:17-19`; used by every limiter (login `request-code` 5/15m, `verify` 15/15m, `start` 20/10m, `write` 240/10m, `lead` 5/10m, `open` 30/10m).
- Reproduction (exact curl):
  ```bash
  B=http://localhost:8000/servey-play
  # fixed IP -> 429 after 15
  for i in $(seq 1 22); do curl -s -o /dev/null -w "%{http_code} " -H "X-Real-IP: 9.9.9.9" \
    -H "content-type: application/json" -d '{"email":"x@example.com","code":"000000"}' \
    $B/admin/api/auth/verify; done
  # rotating IP -> never limited
  for i in $(seq 1 22); do curl -s -o /dev/null -w "%{http_code} " -H "X-Real-IP: 10.0.0.$i" \
    -H "content-type: application/json" -d '{"email":"x@example.com","code":"000000"}' \
    $B/admin/api/auth/verify; done
  ```
- Impact: Any attacker who can reach uvicorn directly rotates `X-Real-IP` to defeat all IP rate limits — enabling OTP brute-force amplification and, via `request-code`, email-bombing the 4 admin inboxes (each request sends a real login email in prod). The per-code `attempts >= 5` cap (auth.py:108) still bounds guesses per code, so full OTP brute-force stays impractical, but the IP control is void. NOTE on prod: `backend/deploy/nginx-servey-play.conf:27` does `proxy_set_header X-Real-IP $remote_addr;`, which overwrites any client value — so the documented pm2/systemd+nginx deployment is protected. Risk is real for (a) the local/dev direct-to-8000 surface in scope, and (b) the docker variant `docker-entrypoint.sh:11` which runs `--forwarded-allow-ips '*'` (trusts X-Forwarded-For from anyone) if that container port is ever reachable without nginx.
- Evidence (response): fixed IP → `401 x15 then 429 x7`; rotating IP → `401 x22` (no 429). Verified live above.
- Cause file:line + fix: `backend/app/security.py:19` returns `request.headers.get("x-real-ip") or request.client.host`. Fix: derive the client IP from uvicorn's `request.client.host` (already correct behind `--proxy-headers` with a trusted `--forwarded-allow-ips`) rather than reading a raw header the app cannot authenticate; and tighten `docker-entrypoint.sh` off `--forwarded-allow-ips '*'`.

---

### [P3] No application-layer request body size limit — large body parsed before the 20 KB check
- Endpoint / component: `backend/app/routers/public.py:40` `_merge_progress` checks `len(str(body.answers)) > MAX_ANSWERS_BYTES` only after FastAPI has parsed the whole JSON body.
- Reproduction: `PUT /api/v1/sessions/{id}/progress` with a ~2 MB JSON body → fully parsed into memory, then `413`.
- Impact: Memory amplification / mild DoS when the backend is reached directly. Low: prod nginx sets `client_max_body_size 1m` (`nginx-servey-play.conf:30`), capping it; only the direct-to-uvicorn surface (dev scope) is affected, and I did not test extreme sizes to keep load modest (unverified beyond 2 MB).
- Evidence: `big-unknown-key(2MB) -> 413`, `known-key-25k -> 413` (both parsed first).
- Cause file:line + fix: `public.py:40`. Fix: enforce a `Content-Length` cap in middleware before parsing, or stream-limit the body.

### [P3] API docs and OpenAPI schema exposed in dev
- `GET /docs` → 200, `GET /openapi.json` → 200 on localhost:8000. Intended: `main.py:19-21` disables both when `is_prod`, so prod is fine. In dev the full admin API surface (every `/admin/api/*` route and params) is enumerable without auth. Informational; no fix needed if dev stays local.

### [P3] Missing CSP / HSTS on the admin dashboard
- `backend/app/main.py:37-45` sets `X-Content-Type-Options`, `Referrer-Policy`, and (admin only) `X-Frame-Options: DENY` + `Cache-Control: no-store`. No `Content-Security-Policy` and no `Strict-Transport-Security`. The dashboard has one `innerHTML` sink (`frontend/src/admin/charts.ts:242`) that interpolates only numeric axis values (not exploitable), so this is defense-in-depth. Fix: add a restrictive CSP on `/servey-play/admin` responses and HSTS at nginx.

### [P3] No ownership check on session-scoped writes (mitigated by UUID)
- `PUT /sessions/{id}/progress`, `POST /sessions/{id}/complete`, `POST /leads` (public.py) accept any valid `session_id` with no auth/ownership binding. An attacker who learns another player's `session_id` could overwrite their in-progress answers. Mitigated: `session_id` is a UUID4 and is not derivable from the public `share_code` (distinct 8-char code), so it is unguessable/non-enumerable. Theory only (unverified as exploitable). Note for defense-in-depth.

---

## Controls that held
- **JWT auth**: `alg:none`, wrong-secret, expired, and forged non-admin-email tokens all rejected 401 (`auth.py:134-141`, verified live). `algorithms=["HS256"]` pins the alg.
- **Role separation / role tampering**: `require_admin_role` reads `user.role` from the **DB** (`auth.py:144-147`), not the JWT claim — tampering `role` in the token does nothing. `/leads` and `/leads.csv` are admin-only; viewer could not reach them. (All 4 seeded accounts are `admin`; no viewer account exists to test positively, but the server-side DB gate is sound.)
- **Login enumeration**: `request-code` returns a constant `204` whether or not the email is an admin (`auth.py:84-93`); the UI shows the same "if it has access…" copy. No response-content oracle. (Timing oracle theoretically possible via the email-send path but unverified and not present in dev where SMTP is unset.)
- **OTP flow**: codes are SHA-256(secret+code) hashed, compared with `secrets.compare_digest`, single-use (`used=True`), 10-min expiry, prior codes invalidated on new request, and capped at 5 attempts/code (`auth.py:104-115`).
- **CORS**: evil origin receives no `Access-Control-Allow-Origin`; only `cors_list` origins allowed; `allow_credentials=False` (`main.py:25-31`). Admin API is same-origin + cookie `SameSite=strict`.
- **Cookie flags**: `httponly=True`, `secure=is_prod`, `samesite=strict`, path-scoped to `/servey-play/admin` (`auth.py:121`).
- **Path traversal**: `/servey-play/admin/..%2f..%2fetc%2fpasswd` returns the SPA `index.html` (fixed file), not disclosure; `/assets/..%2f..` → 404 (Starlette StaticFiles protection). `admin_shell` 404s unknown `api/` routes (`main.py:80-84`).
- **SQL injection**: all filters use SQLAlchemy bound params / `.in_()`; `crosstab` `row`/`col` are allowlisted against `field_index()`/`PSEUDO` (`admin.py:299-305`); `/rows` `q` uses parameterized `ilike`. No injection found.
- **Stored XSS**: admin dashboard renders answers/city/words via `textContent` and a `createTextNode` DOM helper (`frontend/src/play/ui/dom.ts:22`); the only `innerHTML` uses interpolate constants/numbers. Text answers sliced `[:400]`.
- **Mass assignment**: `_merge_progress` allowlists answer keys to `field_index() | {av_skin, av_hair}`; `path`/`screen_ms` filtered to valid screen ids; `screen_ms` clamped 0–3.6M (`public.py:39-51`). Quality/score/persona/pass_no fields are server-computed on `complete`, not client-settable.
- **device_token impersonation**: tokens are HMAC-SHA256'd with a secret `DEVICE_SALT` (strong value in `.env`); the hash only drives replay/duplicate flags, never authz.

## Notes
- `.env` sets a strong random `JWT_SECRET`/`DEVICE_SALT` (not the `dev-only-change-me` defaults), so local token forgery requires the secret — confirmed not leaked via any endpoint. `config.py:86-87` hard-fails prod startup if the dev defaults remain.
- Test data created: a few `qa_sec_*` sessions/`LinkOpen` rows with `utm_source=qa_sec`; safe to purge. No data deleted or modified.
