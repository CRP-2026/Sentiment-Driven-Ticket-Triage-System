"""Tests for Cách 2 split deployment: Cloud BE (MODEL_NAME=remote) + Local Model Worker (/api/v1/infer)."""

from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient

from ticket_triage.adapters.persistence.sqlalchemy_repos import SqlAlchemyTicketRepository
from ticket_triage.adapters.security.jwt_provider import PyJwtTokenProvider
from ticket_triage.adapters.sentiment.http_model import HttpSentimentModel
from ticket_triage.api.model_loader import build_sentiment_model_from_settings
from ticket_triage.api.model_worker import app as worker_app
from ticket_triage.application.triage_service import TriageService
from ticket_triage.core.sentiment.mock import MockSentimentModel
from ticket_triage.core.taxonomy import Taxonomy
from ticket_triage.domain.exceptions import DomainError
from ticket_triage.domain.ports import SentimentAnalyzerPort
from ticket_triage.settings import settings


def test_http_sentiment_model_parses_remote_absa_response_and_tracks_is_mock():
    captured: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["api_key"] = request.headers.get("X-Infer-Key")
        return httpx.Response(
            200,
            json={
                "overall": {"label": "negative", "confidence": 0.94},
                "aspects": [
                    {
                        "aspect": "refund_payment",
                        "sentiment": "negative",
                        "confidence": 0.92,
                        "terms": ["charged twice"],
                    }
                ],
                "semantic_urgency_level": "critical",
                "semantic_urgency_confidence": 0.89,
                "is_mock": False,
            },
        )

    client = httpx.Client(transport=httpx.MockTransport(handler))
    model = HttpSentimentModel(
        base_url="https://worker.trycloudflare.com",
        api_key="secret-infer-key",
        http_client=client,
    )
    assert isinstance(model, SentimentAnalyzerPort)

    result = model.predict("I was charged twice!", candidates=["refund_payment"])
    assert captured["url"] == "https://worker.trycloudflare.com/api/v1/infer"
    assert captured["api_key"] == "secret-infer-key"
    assert model.is_mock is False
    assert result.overall.label == "negative"
    assert result.overall.confidence == pytest.approx(0.94)
    assert len(result.aspects) == 1
    assert result.aspects[0].aspect == "refund_payment"
    assert result.aspects[0].terms == ("charged twice",)
    assert result.semantic_urgency_level == "critical"


def test_http_sentiment_model_failure_raises_or_falls_back_to_mock():
    def failing_handler(_request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("tunnel offline")

    strict_client = httpx.Client(transport=httpx.MockTransport(failing_handler))
    strict_model = HttpSentimentModel(
        base_url="https://offline.trycloudflare.com",
        fallback_to_mock=False,
        http_client=strict_client,
    )
    with pytest.raises(DomainError, match="Model Worker"):
        strict_model.predict("Battery drains quickly", candidates=["product_quality"])

    fallback_client = httpx.Client(transport=httpx.MockTransport(failing_handler))
    fallback_model = HttpSentimentModel(
        base_url="https://offline.trycloudflare.com",
        fallback_to_mock=True,
        http_client=fallback_client,
    )
    res = fallback_model.predict("Thanks for the fast delivery!", candidates=["shipping"])
    assert fallback_model.is_mock is True
    assert res.overall.label == "positive"


def test_infer_endpoint_auth_and_worker_roundtrip(monkeypatch):
    monkeypatch.setattr(settings, "infer_api_key", "worker-secret-123")
    worker_app.state.model_name = "mock"
    worker_app.state.sentiment_model = MockSentimentModel()
    worker_app.state.infer_api_key = "worker-secret-123"
    worker_app.state.priority_queue = None
    worker_app.state.container = None

    test_client = TestClient(worker_app)

    # 1. Missing credentials -> 401
    unauth = test_client.post("/api/v1/infer", json={"text": "Great product", "candidates": ["product_quality"]})
    assert unauth.status_code == 401

    # 2. Customer JWT -> 403
    provider = PyJwtTokenProvider(settings.jwt_secret_key, settings.jwt_expire_minutes)
    cust_token = provider.create_access_token(user_id=2, email="cust@triage.shop", role="customer")
    forbidden = test_client.post(
        "/api/v1/infer",
        headers={"Authorization": f"Bearer {cust_token}"},
        json={"text": "Great product", "candidates": ["product_quality"]},
    )
    assert forbidden.status_code == 403

    # 3. Valid X-Infer-Key -> 200
    ok_res = test_client.post(
        "/api/v1/infer",
        headers={"X-Infer-Key": "worker-secret-123"},
        json={"text": "Urgent broken item and refund!", "candidates": ["product_quality", "refund_payment"]},
    )
    assert ok_res.status_code == 200
    body = ok_res.json()
    assert body["overall"]["label"] == "negative"
    assert body["is_mock"] is True
    assert len(body["aspects"]) == 2


def test_triage_service_end_to_end_via_http_sentiment_model(in_memory_db, sample_taxonomy: Taxonomy, monkeypatch):
    monkeypatch.setattr(settings, "infer_api_key", "e2e-infer-key")
    worker_app.state.model_name = "mock"
    worker_app.state.sentiment_model = MockSentimentModel()
    worker_app.state.infer_api_key = "e2e-infer-key"

    worker_client = TestClient(worker_app)
    remote_model = HttpSentimentModel(
        base_url="http://testserver",
        api_key="e2e-infer-key",
        http_client=worker_client,  # type: ignore[arg-type]
    )

    triage_svc = TriageService(
        ticket_repo=SqlAlchemyTicketRepository(in_memory_db),
        sentiment_model=remote_model,
        taxonomy=sample_taxonomy,
    )
    ticket = triage_svc.process_ticket(
        "I was charged twice for order #9921! Please refund immediately!",
        source="storefront_review",
    )
    assert ticket.sentiment_label == "negative"
    assert ticket.priority_level in ("HIGH", "CRITICAL")
    assert len(ticket.aspects) >= 1


def test_build_sentiment_model_from_settings_remote():
    cfg = SimpleNamespace(
        model_name="remote",
        infer_api_url="https://demo-worker.trycloudflare.com",
        infer_api_key="k123",
        infer_timeout_seconds=15.0,
        infer_fallback_to_mock=True,
        model_path="",
        model_id="",
    )
    name, model = build_sentiment_model_from_settings(cfg, {})  # type: ignore[arg-type]
    assert name == "remote"
    assert isinstance(model, HttpSentimentModel)
