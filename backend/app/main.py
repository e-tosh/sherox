import logging

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from . import auth
from .config import get_settings
from .routers import admin, public

logging.basicConfig(level=logging.INFO)
s = get_settings()

app = FastAPI(
    title="Movement Twin API",
    version="1.0.0",
    docs_url=None if s.is_prod else "/docs",
    redoc_url=None,
    openapi_url=None if s.is_prod else "/openapi.json",
)
app.add_middleware(GZipMiddleware, minimum_size=1000)
# Only the public game API is cross-origin. The dashboard is served from this same origin.
app.add_middleware(
    CORSMiddleware,
    allow_origins=s.cors_list,
    allow_methods=["GET", "POST", "PUT"],
    allow_headers=["content-type"],
    allow_credentials=False,
)


B = s.base  # "/servey-play": everything (pages, APIs, assets) lives under it, so one nginx location covers the app


@app.middleware("http")
async def security_headers(request, call_next):
    resp = await call_next(request)
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if request.url.path.startswith(f"{B}/admin"):
        resp.headers.setdefault("X-Frame-Options", "DENY")
        resp.headers.setdefault("Cache-Control", "no-store")
    return resp


app.include_router(public.router, prefix=B)
app.include_router(auth.router, prefix=B)
app.include_router(admin.router, prefix=B)


@app.get("/healthz", include_in_schema=False)
@app.get(f"{B}/healthz", include_in_schema=False)
def health():
    return {"ok": True}


if B:
    @app.get("/", include_in_schema=False)
    @app.get(B, include_in_schema=False)
    def to_game():
        return RedirectResponse(f"{B}/")


# Built frontend (npm run build in /frontend, with the same BASE_PATH):
#   {B}/        public game            (dist/index.html)
#   {B}/admin/  dashboard shell        (dist/admin/index.html); every {B}/admin/api/* call needs the admin cookie
#   {B}/assets/ hashed JS/CSS and pictures
dist = s.frontend_dist
if dist.exists():
    app.mount(f"{B}/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get(f"{B}/admin", include_in_schema=False)
    def admin_slash():
        return RedirectResponse(f"{B}/admin/")

    @app.get(f"{B}/admin/{{_path:path}}", include_in_schema=False)
    def admin_shell(_path: str = ""):
        if _path.startswith("api/"):  # unknown API route: a real 404, not the dashboard page
            raise HTTPException(404, "Not found")
        return FileResponse(dist / "admin" / "index.html", headers={"X-Robots-Tag": "noindex, nofollow"})

    @app.get(f"{B}/", include_in_schema=False)
    def game():
        # WhatsApp and Instagram only show the preview picture when its address is complete
        page = (dist / "index.html").read_text(encoding="utf-8")
        return HTMLResponse(page.replace(f'content="{B}/assets/', f'content="{s.public_base_url.rstrip("/")}/assets/'))
