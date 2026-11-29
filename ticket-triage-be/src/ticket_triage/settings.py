import os
import sys
from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent.parent
REPO_ROOT = BASE_DIR.parent


def _normalize_postgres_scheme(url: str) -> str:
    """Normalize Heroku/Neon-style postgres(ql):// URIs to SQLAlchemy psycopg2 driver."""
    cleaned = url.strip()
    if cleaned.startswith("postgres://"):
        return "postgresql+psycopg2://" + cleaned[len("postgres://") :]
    if cleaned.startswith("postgresql://"):
        return "postgresql+psycopg2://" + cleaned[len("postgresql://") :]
    return cleaned


def _read_neon_urls_from_root() -> dict[str, str]:
    """Read only Neon DATABASE_URL* keys from repo-root .env(.local) without loading Docker/FE vars."""
    found: dict[str, str] = {}
    allowed = {"DATABASE_URL", "DATABASE_URL_UNPOOLED"}
    for candidate in (REPO_ROOT / ".env", REPO_ROOT / ".env.local"):
        if not candidate.is_file():
            continue
        for raw_line in candidate.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            if key in allowed:
                val = val.strip()
                if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
                    val = val[1:-1]
                if val:
                    found[key] = val
    return found


class Settings(BaseSettings):
    db_url: str = "sqlite:///./tickets.db"
    database_url: str = ""            # Neon pooled PostgreSQL connection string (DATABASE_URL)
    database_url_unpooled: str = ""   # Neon direct PostgreSQL string for DDL/migrations (DATABASE_URL_UNPOOLED)
    testing: bool = False
    model_name: str = "mock"          # mock | baseline | deberta | remote
    model_path: str = str(BASE_DIR / "models")
    model_id: str = ""                # Repo HuggingFace tùy chọn (vd: MoritzLaurer/deberta-v3-base-zeroshot-v1.1-all-33)
    model_task: str = "absa"          # absa | document
    enable_abte: bool = False
    cors_origins: list[str] = ["http://localhost:5173", "http://localhost:8080"]
    hf_hub_offline: bool = False

    # Remote AI Model Worker (khi BE chạy nhẹ trên Cloud, còn DeBERTa chạy ở máy/server khác)
    infer_api_url: str = ""
    infer_api_key: str = ""
    infer_timeout_seconds: float = 30.0
    infer_fallback_to_mock: bool = False

    # Authentication (stateless JWT)
    jwt_secret_key: str = "dev-insecure-jwt-secret-change-in-production"
    jwt_expire_minutes: int = 720

    # Storefront -> Triage Gateway (SOLID-D: local in-process vs remote HTTP service)
    triage_gateway_mode: str = "local"  # local | http
    triage_api_url: str = ""
    triage_api_token: str = ""
    triage_http_timeout_seconds: float = 30.0

    # Media storage (SOLID-D: Cloudinary when configured, local fallback otherwise)
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""
    cloudinary_folder: str = "ticket-triage/products"

    # Optional auto-seeding on startup for empty deploy environments
    auto_seed_demo: bool = False

    configs_dir: str = str(BASE_DIR / "configs")

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
        protected_namespaces=(),
    )

    @model_validator(mode="after")
    def _resolve_database_url(self) -> "Settings":
        # Only pull Neon DATABASE_URL* from repo-root .env(.local) when not already provided by OS/BE env.
        if not self.database_url.strip():
            root_neon = _read_neon_urls_from_root()
            if root_neon.get("DATABASE_URL"):
                self.database_url = root_neon["DATABASE_URL"]
            if not self.database_url_unpooled.strip() and root_neon.get("DATABASE_URL_UNPOOLED"):
                self.database_url_unpooled = root_neon["DATABASE_URL_UNPOOLED"]

        self.database_url = _normalize_postgres_scheme(self.database_url)
        self.database_url_unpooled = _normalize_postgres_scheme(self.database_url_unpooled)

        explicit_db_url = "db_url" in self.model_fields_set and bool(self.db_url.strip())
        if explicit_db_url:
            self.db_url = _normalize_postgres_scheme(self.db_url)
        elif self.database_url:
            self.db_url = self.database_url
        else:
            self.db_url = "sqlite:////data/tickets.db" if Path("/data").is_dir() else "sqlite:///./tickets.db"
        return self

    def is_testing(self) -> bool:
        return (
            self.testing
            or os.getenv("TESTING", "").lower() in ("true", "1")
            or "pytest" in sys.modules
        )


settings = Settings()
