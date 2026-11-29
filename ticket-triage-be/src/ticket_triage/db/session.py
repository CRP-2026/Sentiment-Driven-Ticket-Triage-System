from collections.abc import Generator
from typing import Any

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from ..settings import settings

db_url = "sqlite:///:memory:" if settings.is_testing() else settings.db_url
engine_kwargs: dict[str, Any] = {"echo": False}

if db_url.startswith("sqlite"):
    engine_kwargs["connect_args"] = {"check_same_thread": False, "timeout": 15}
else:
    # Cloud PostgreSQL readiness (Neon PgBouncer pooled traffic + scale-to-zero resilience)
    engine_kwargs["pool_pre_ping"] = True
    engine_kwargs["pool_recycle"] = 300

engine = create_engine(db_url, **engine_kwargs)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def create_migration_engine() -> Engine | None:
    """Return a direct (unpooled) engine for DDL/migrations on Neon when available."""
    if settings.is_testing() or db_url.startswith("sqlite"):
        return None
    unpooled = settings.database_url_unpooled
    if unpooled and (db_url == settings.database_url or "-pooler" in db_url):
        return create_engine(unpooled, echo=False, pool_pre_ping=True)
    return None


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
