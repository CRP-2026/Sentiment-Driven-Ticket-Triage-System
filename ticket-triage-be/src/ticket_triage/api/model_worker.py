"""Lightweight standalone Model Worker ASGI app (no DB dependency).

Run on your local PC (and expose over Cloudflare Tunnel) so a lightweight Cloud backend
(e.g. Render Free 512 MB with MODEL_NAME=remote) can call POST /api/v1/infer:

    uvicorn ticket_triage.api.model_worker:app --host 127.0.0.1 --port 8001
"""

import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI

from ..core.sentiment.baseline import load_aspect_hypotheses
from ..settings import settings
from .error_handlers import register_error_handlers
from .model_loader import build_sentiment_model_from_settings
from .routers import health, infer

logger = logging.getLogger("ticket_triage.model_worker")
logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def worker_lifespan(app: FastAPI):
    os.environ["HF_HUB_OFFLINE"] = "1" if settings.hf_hub_offline else "0"
    hypotheses_path = Path(settings.configs_dir) / "aspect_hypotheses.yaml"
    hypotheses_data = load_aspect_hypotheses(hypotheses_path)

    if settings.model_name.strip().lower() == "remote":
        raise RuntimeError(
            "Model Worker cannot run with MODEL_NAME=remote. Set MODEL_NAME=deberta in ticket-triage-be/.env."
        )

    if not settings.infer_api_key.strip():
        logger.warning(
            "INFER_API_KEY is empty: /api/v1/infer will reject unauthenticated tunnel calls without Admin JWT."
        )

    model_name, sentiment_model = build_sentiment_model_from_settings(settings, hypotheses_data)
    if hasattr(sentiment_model, "_ensure_loaded"):
        sentiment_model._ensure_loaded()

    app.state.model_name = model_name
    app.state.model_task = settings.model_task.strip().lower() or "absa"
    app.state.enable_abte = bool(settings.enable_abte)
    app.state.sentiment_model = sentiment_model
    app.state.infer_api_key = settings.infer_api_key
    app.state.priority_queue = None
    app.state.container = None

    logger.info(
        "Model Worker ready (model=%s, is_mock=%s).",
        model_name,
        bool(getattr(sentiment_model, "is_mock", False)),
    )
    yield
    logger.info("Shutting down Model Worker.")


app = FastAPI(
    title="TriageTech AI Model Worker",
    description="Standalone ABSA DeBERTa-v3 inference worker (no database dependency).",
    version="0.1.0",
    lifespan=worker_lifespan,
    docs_url="/api/v1/docs",
    openapi_url="/api/v1/openapi.json",
)

register_error_handlers(app)
app.include_router(health.router, prefix="/api/v1")
app.include_router(infer.router, prefix="/api/v1")
