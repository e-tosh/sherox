from functools import lru_cache
from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=Path(__file__).resolve().parents[1] / ".env", extra="ignore")

    env: str = "dev"  # dev | prod
    # Either give DATABASE_URL, or the POSTGRES_* values (the server's Docker PostgreSQL) and it is built from them.
    database_url: str = ""
    postgres_user: str = "sherox"
    postgres_password: str = ""
    postgres_db: str = "sherox_survey"
    postgres_host: str = "127.0.0.1"
    db_port: int = 5433  # the Docker PostgreSQL's port on 127.0.0.1 (compose.yaml)

    @model_validator(mode="after")
    def _db_url(self):
        if not self.database_url:
            if self.postgres_password:
                self.database_url = (f"postgresql+psycopg://{self.postgres_user}:{self.postgres_password}"
                                     f"@{self.postgres_host}:{self.db_port}/{self.postgres_db}")
            else:
                self.database_url = "postgresql+psycopg://sherox:sherox@localhost:5432/sherox_survey"
        return self

    # Secrets — MUST be overridden in prod
    jwt_secret: str = "dev-only-change-me"
    device_salt: str = "dev-only-change-me-too"

    # Public game origins allowed to call the API (comma separated)
    cors_origins: str = "http://localhost:5180,http://localhost:5174"

    # Admin auth (email one-time codes)
    # The ONLY people who can ever get a dashboard code (comma separated, exact addresses).
    # Empty = nobody. Removing someone here revokes them on the next restart, even mid-session.
    admin_emails: str = ""
    admin_session_hours: int = 12
    otp_ttl_minutes: int = 10
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "no-reply@example.com"
    # The app lives under this path on the domain: /servey-play/ = game, /servey-play/admin/ = dashboard.
    # Must match the frontend build (BASE_PATH when running `npm run build`). Use "" to serve from the domain root.
    base_path: str = "/servey-play"
    # The full public URL of the game, base path included, no trailing slash. Used for links in emails.
    public_base_url: str = "http://localhost:5180/servey-play"

    survey_file: Path = ROOT / "backend" / "survey" / "survey.v1.json"
    cities_file: Path = ROOT / "backend" / "survey" / "cities.json"
    frontend_dist: Path = ROOT / "frontend" / "dist"

    @property
    def base(self) -> str:
        """base_path normalised to "/x" or "" (root)."""
        b = "/" + self.base_path.strip().strip("/")
        return "" if b == "/" else b

    @property
    def is_prod(self) -> bool:
        return self.env == "prod"

    @property
    def admin_list(self) -> list[str]:
        return [e.strip().lower() for e in self.admin_emails.split(",") if e.strip()]

    def admin_email_allowed(self, email: str) -> bool:
        """Exact, case-insensitive match against ADMIN_EMAILS. No domains, no wildcards."""
        return email.strip().lower() in self.admin_list

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    if s.is_prod and ("dev-only" in s.jwt_secret or "dev-only" in s.device_salt):
        raise RuntimeError("Set JWT_SECRET and DEVICE_SALT before running in prod")
    return s
