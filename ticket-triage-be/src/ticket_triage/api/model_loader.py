"""Shared sentiment model resolution and loading across full API and lightweight model worker."""

import logging
from pathlib import Path
from typing import Any

from ..adapters.sentiment.http_model import HttpSentimentModel
from ..core.sentiment.base import BaseSentimentModel
from ..core.sentiment.baseline import DEFAULT_HF_MODELS, ZeroShotNliModel
from ..core.sentiment.mock import MockSentimentModel
from ..settings import BASE_DIR, Settings

logger = logging.getLogger("ticket_triage.model_loader")


def is_valid_local_model_dir(path: Path) -> bool:
    """Kiểm tra thư mục local có chứa model HuggingFace hợp lệ (có config.json) hay không."""
    return path.is_dir() and (path / "config.json").is_file()


def resolve_nli_model_source(
    model_name: str,
    model_path: str | None,
    model_id: str | None,
) -> tuple[str, str]:
    """Xác định nguồn nạp model NLI từ cấu hình .env:
    1. Thư mục local chứa config.json tại MODEL_PATH.
    2. Repo ID tường minh tại MODEL_ID trong .env.
    3. Repo HuggingFace mặc định ứng với MODEL_NAME (baseline / deberta).
    """
    cleaned_path = (model_path or "").strip()
    if cleaned_path:
        raw_path = Path(cleaned_path)
        candidate = (
            raw_path if (raw_path.is_absolute() or raw_path.exists()) else (BASE_DIR / raw_path)
        )
        if is_valid_local_model_dir(candidate):
            return str(candidate), "local"

    cleaned_id = (model_id or "").strip()
    if cleaned_id:
        return cleaned_id, "env_model_id"

    return DEFAULT_HF_MODELS.get(model_name, DEFAULT_HF_MODELS["baseline"]), "default_hf"


def build_sentiment_model_from_settings(
    cfg: Settings,
    hypotheses_data: dict[str, Any],
) -> tuple[str, BaseSentimentModel]:
    """Instantiate the configured sentiment model adapter (`mock`, `remote`, or NLI)."""
    model_name = cfg.model_name.strip().lower() or "mock"
    if model_name == "mock":
        return model_name, MockSentimentModel()

    if model_name == "remote":
        infer_url = cfg.infer_api_url.strip()
        if not infer_url:
            logger.warning(
                "MODEL_NAME=remote without INFER_API_URL; falling back to MockSentimentModel."
            )
            return model_name, MockSentimentModel()
        logger.info(
            "Remote sentiment model worker: %s (fallback_to_mock=%s)",
            infer_url,
            cfg.infer_fallback_to_mock,
        )
        return model_name, HttpSentimentModel(
            base_url=infer_url,
            api_key=cfg.infer_api_key,
            timeout_seconds=cfg.infer_timeout_seconds,
            fallback_to_mock=cfg.infer_fallback_to_mock,
        )

    resolved_source, source_kind = resolve_nli_model_source(
        model_name=model_name,
        model_path=cfg.model_path,
        model_id=cfg.model_id,
    )
    if model_name in DEFAULT_HF_MODELS or source_kind in ("local", "env_model_id"):
        logger.info("NLI model source: %s (kind=%s)", resolved_source, source_kind)
        return model_name, ZeroShotNliModel(
            model_name_or_path=resolved_source,
            hypotheses=hypotheses_data,
        )

    logger.warning(
        "Unknown MODEL_NAME='%s' without MODEL_ID or local config.json; falling back to MockSentimentModel.",
        model_name,
    )
    return model_name, MockSentimentModel()
