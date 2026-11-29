"""Remote HTTP SentimentAnalyzerPort adapter for split Cloud-BE + Local/GPU-Worker setups."""

import logging
from typing import Any, Literal, cast

import httpx

from ...core.sentiment.base import (
    AbsaResult,
    AspectSentiment,
    BaseSentimentModel,
    Sentiment,
    SentimentResult,
)
from ...core.sentiment.mock import MockSentimentModel
from ...domain.exceptions import DomainError

logger = logging.getLogger("ticket_triage.remote_model")

_VALID_SENTIMENTS: frozenset[str] = frozenset({"negative", "neutral", "positive"})
_VALID_URGENCY: frozenset[str] = frozenset({"critical", "high", "normal"})


def _normalize_infer_endpoint(base_url: str) -> str:
    cleaned = base_url.strip().rstrip("/")
    if cleaned.endswith("/api/v1/infer"):
        return cleaned
    return f"{cleaned}/api/v1/infer"


def _parse_sentiment(value: Any, default: Sentiment = "neutral") -> Sentiment:
    raw = str(value).strip().lower()
    if raw in _VALID_SENTIMENTS:
        return cast(Sentiment, raw)
    return default


class HttpSentimentModel(BaseSentimentModel):
    """Calls an external `/api/v1/infer` model worker over HTTP (e.g. local PC via Cloudflare Tunnel).

    Allows the Cloud API backend (Render Free 512 MB) to stay ~81 MB without PyTorch/Transformers,
    while delegating real DeBERTa ABSA inference to a dedicated worker.
    """

    def __init__(
        self,
        base_url: str,
        api_key: str = "",
        timeout_seconds: float = 30.0,
        fallback_to_mock: bool = False,
        http_client: httpx.Client | None = None,
    ) -> None:
        self._endpoint = _normalize_infer_endpoint(base_url)
        self._api_key = api_key.strip()
        self._timeout = timeout_seconds
        self._fallback_to_mock = fallback_to_mock
        self._http_client = http_client
        self._last_worker_is_mock = False

    @property
    def is_mock(self) -> bool:
        return self._last_worker_is_mock

    def predict(self, text: str, candidates: list[str] | None = None) -> AbsaResult:
        headers: dict[str, str] = {"Content-Type": "application/json"}
        if self._api_key:
            headers["X-Infer-Key"] = self._api_key

        payload: dict[str, Any] = {"text": text, "candidates": candidates}
        try:
            if self._http_client is not None:
                response = self._http_client.post(self._endpoint, json=payload, headers=headers)
            else:
                with httpx.Client(timeout=self._timeout) as client:
                    response = client.post(self._endpoint, json=payload, headers=headers)
        except httpx.HTTPError as exc:
            return self._handle_failure(f"Không thể kết nối tới Model Worker: {exc}", text, candidates, exc)

        if response.status_code >= 400:
            return self._handle_failure(
                f"Model Worker trả lỗi (HTTP {response.status_code}): {response.text}",
                text,
                candidates,
            )

        try:
            data: dict[str, Any] = response.json()
        except ValueError as exc:
            return self._handle_failure(f"Phản hồi JSON không hợp lệ từ Model Worker: {exc}", text, candidates, exc)

        self._last_worker_is_mock = bool(data.get("is_mock", False))
        overall_raw = data.get("overall") or {}
        overall = SentimentResult(
            label=_parse_sentiment(overall_raw.get("label")),
            confidence=float(overall_raw.get("confidence", 0.5)),
        )

        aspects: list[AspectSentiment] = []
        for item in data.get("aspects") or []:
            aspects.append(
                AspectSentiment(
                    aspect=str(item["aspect"]),
                    sentiment=_parse_sentiment(item.get("sentiment")),
                    confidence=float(item.get("confidence", 0.5)),
                    terms=tuple(str(t) for t in (item.get("terms") or ())),
                )
            )

        raw_urgency = data.get("semantic_urgency_level")
        urgency_level: Literal["critical", "high", "normal"] | None = (
            cast(Literal["critical", "high", "normal"], raw_urgency)
            if isinstance(raw_urgency, str) and raw_urgency in _VALID_URGENCY
            else None
        )
        return AbsaResult(
            overall=overall,
            aspects=aspects,
            semantic_urgency_level=urgency_level,
            semantic_urgency_confidence=float(data.get("semantic_urgency_confidence", 0.0)),
        )

    def _handle_failure(
        self,
        reason: str,
        text: str,
        candidates: list[str] | None,
        exc: Exception | None = None,
    ) -> AbsaResult:
        if self._fallback_to_mock:
            logger.warning("%s — falling back to MockSentimentModel.", reason)
            self._last_worker_is_mock = True
            return MockSentimentModel().predict(text, candidates)
        if exc is not None:
            raise DomainError(reason) from exc
        raise DomainError(reason)
